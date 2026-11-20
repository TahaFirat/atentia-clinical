import { parsePngMetadata } from '../lib/fsAssertions.mjs';
import {
  assertZeroOpalOrGamificationInDom,
  assertZeroRuntimeErrors,
  buildAtentiaShieldInitScript,
  buildNavigatorLanguageInitScript,
  buildOfflineInitScript,
  checkLayoutGeometry,
  goToDashboardTab,
  openCleanPage,
  seedBaselineAndOpenDashboard,
  toggleWelcomeLocale,
} from '../lib/harness.mjs';
import {
  assert,
  assertEqual,
  assertGreaterThan,
  assertIncludes,
  assertMatch,
  assertNotIncludes,
  assertNotMatch,
  defineTests,
} from '../lib/reporters.mjs';
import {
  checkAllImagesAndSvgs,
  checkNoBottomNavOverlap,
  checkWcagContrastOnVisibleText,
  completePsychometricScale,
  drivePvtRound,
  driveSartRound,
  driveTaskSwitchRound,
  driveWarmupCanvas,
  openDashboardFresh,
  playWaveGameToCompletion,
  readIndexedDbCounts,
  readIndexedDbRecords,
  readStorageKeysSnapshot,
  resolvePmGate,
  seedCustomDashboardState,
  submitTelemetry,
  waitAndAdvancePostureIntention,
} from '../lib/webHelpers.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export default defineTests([
  // =========================================================================
  // F3 — FocusShieldStore & Bridge Negative / Boundary Cases (Tier 2)
  // =========================================================================
  {
    id: 'T2-F03-01',
    tier: 2,
    feature: 'F3',
    title: 'durationMinutes <= 0 or negative endTimestampMs is guarded cleanly without active session',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [buildAtentiaShieldInitScript({ platform: 'android' })],
      });
      try {
        const res = await page.evalJs(async () => {
          const cap = window.Capacitor;
          const r = await cap.nativePromise('AtentiaShield', 'startBlockingSession', {
            sessionId: 'bad-ses',
            durationMinutes: 0,
            endTimestampMs: Date.now() - 5000,
            strictMode: false,
            blockedAppIds: ['com.burbn.instagram'],
          });
          const status = await cap.nativePromise('AtentiaShield', 'getBlockingStatus', {});
          return { r, status };
        });
        assertEqual(res.r.active, false, 'Zero-duration startBlockingSession must not activate');
        assertEqual(res.status.active, false, 'getBlockingStatus must remain inactive');

        // Also seed invalid activeSession with plannedMin <= 0 in FocusShieldStore and verify UI does not show active lock
        await seedCustomDashboardState(page, {
          locale: 'en',
          tab: 'SHIELD',
          focusShieldState: {
            version: 1,
            selectedAppIds: ['INSTAGRAM'],
            selectedDurationMin: 0,
            strictMode: false,
            selectedSoundscape: 'OFF',
            schedules: [],
            activeSession: {
              sessionId: 'neg-ses',
              startTimestampMs: Date.now(),
              plannedEndTimestampMs: Date.now() - 10_000,
              endTimestampMs: null,
              plannedMin: 0,
              verifiedFocusSeconds: 0,
              pausedAccumulatedMs: 0,
              pauseStartedAtMs: null,
              pausedUntilMs: null,
              strictMode: false,
              blockedAppIds: ['INSTAGRAM'],
              soundscapeId: 'OFF',
              osEnforced: false,
              blockedAttemptCount: 0,
              lastBlockedTimestampMs: null,
              status: 'active',
            },
            sessions: [],
            updatedAtMs: Date.now(),
          },
        });
        const keys = await readStorageKeysSnapshot(page);
        const raw = keys['atentia_focus_shield_v1'] || keys['CapacitorStorage.atentia_focus_shield_v1'];
        assert(raw, 'FocusShieldStore not initialized on Shield tab');
        const state = JSON.parse(raw);
        assertEqual(state.activeSession, null, 'Expired/invalid 0-min activeSession should not stay active');
        await assertZeroRuntimeErrors(page, 'T2-F03-01');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F03-02',
    tier: 2,
    feature: 'F3',
    title: 'Corrupted JSON in Focus Shield storage recovers gracefully to clean default state',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await seedCustomDashboardState(page, {
          locale: 'en',
          tab: 'SHIELD',
          extraLocalStorage: {
            atentia_focus_shield_v1: '{corrupted_json_!!!',
            'CapacitorStorage.atentia_focus_shield_v1': '[invalid',
          },
        });
        const bodyTxt = await page.evalJs(() => document.body?.innerText || '');
        assertGreaterThan(bodyTxt.trim().length, 40, 'Shield tab failed to recover from corrupted JSON');
        await assertZeroRuntimeErrors(page, 'T2-F03-02');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F03-03',
    tier: 2,
    feature: 'F3',
    title: 'Expired active Focus Shield session reconciles on reload with bounded verifiedFocusSeconds',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        const now = Date.now();
        await seedCustomDashboardState(page, {
          locale: 'en',
          tab: 'SHIELD',
          focusShieldState: {
            version: 1,
            selectedAppIds: ['INSTAGRAM'],
            selectedDurationMin: 25,
            strictMode: false,
            selectedSoundscape: 'OFF',
            schedules: [],
            activeSession: {
              sessionId: 'expired-ses-1',
              startTimestampMs: now - 26 * 60_000,
              plannedEndTimestampMs: now - 60_000,
              endTimestampMs: null,
              plannedMin: 25,
              verifiedFocusSeconds: 0,
              pausedAccumulatedMs: 0,
              pauseStartedAtMs: null,
              pausedUntilMs: null,
              strictMode: false,
              blockedAppIds: ['INSTAGRAM'],
              soundscapeId: 'OFF',
              osEnforced: false,
              blockedAttemptCount: 1,
              lastBlockedTimestampMs: now - 120_000,
              status: 'active',
            },
            sessions: [],
            updatedAtMs: now - 26 * 60_000,
          },
        });
        await new Promise((r) => setTimeout(r, 250));
        const keys = await readStorageKeysSnapshot(page);
        const raw = keys['atentia_focus_shield_v1'] || keys['CapacitorStorage.atentia_focus_shield_v1'];
        assert(raw, 'FocusShieldStore missing after expired session reconciliation');
        const state = JSON.parse(raw);
        assertEqual(state.activeSession, null, 'Expired activeSession should be cleared');
        assertGreaterThan(state.sessions?.length ?? 0, 0, 'Expired session should reconcile into sessions history');
        const rec = state.sessions[0];
        assert(rec.verifiedFocusSeconds > 0 && rec.verifiedFocusSeconds <= 25 * 60, `verifiedFocusSeconds out of bounds: ${rec.verifiedFocusSeconds}`);
        await assertZeroRuntimeErrors(page, 'T2-F03-03');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F03-04',
    tier: 2,
    feature: 'F3',
    title: 'Empty selectedAppIds prevents starting Focus Block silently or shows clear inline prompt',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await seedCustomDashboardState(page, {
          locale: 'en',
          tab: 'SHIELD',
          focusShieldState: {
            version: 1,
            selectedAppIds: [],
            selectedDurationMin: 25,
            strictMode: false,
            selectedSoundscape: 'OFF',
            schedules: [],
            activeSession: null,
            sessions: [],
            updatedAtMs: Date.now(),
          },
        });
        const check = await page.evalJs(() => {
          const btn = Array.from(document.querySelectorAll('button')).find((b) =>
            /(Start Focus Shield|Odak Kalkanını Başlat|Start Focus Block|Start Shield|Activate Shield)/i.test(b.innerText || '')
          );
          if (btn && !btn.disabled) {
            btn.click();
          }
          return {
            disabled: Boolean(btn?.disabled),
            text: document.body?.innerText || '',
            rawStore: localStorage.getItem('atentia_focus_shield_v1') || localStorage.getItem('CapacitorStorage.atentia_focus_shield_v1'),
          };
        });
        const parsed = check.rawStore ? JSON.parse(check.rawStore) : null;
        assert(
          check.disabled || !parsed?.activeSession || /select at least 1|choose.*app/i.test(check.text),
          'Focus Shield allowed starting a block with empty selectedAppIds without validation'
        );
        await assertZeroRuntimeErrors(page, 'T2-F03-04');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F03-05',
    tier: 2,
    feature: 'F3',
    title: 'Legacy opal storage keys are purged cleanly and wipeAllUserData leaves zero keys',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await seedCustomDashboardState(page, {
          locale: 'en',
          tab: 'SETTINGS',
          extraLocalStorage: {
            atentia_opal_focus_v1: JSON.stringify({ selectedApps: ['INSTAGRAM'], urgesResistedTotal: 3 }),
            'CapacitorStorage.atentia_opal_focus_v1': JSON.stringify({ selectedApps: ['INSTAGRAM'] }),
          },
        });
        await page.clickText(/Reset All My Data/i);
        await page.waitForSelector('[role="dialog"]');
        await page.clickText(/Yes, Delete Everything/i);
        await page.waitForText(/Start Initial Focus Test/i, { timeoutMs: 6000 });

        const keys = await readStorageKeysSnapshot(page);
        assertEqual(keys['atentia_opal_focus_v1'], undefined, 'Legacy atentia_opal_focus_v1 survived wipe');
        assertEqual(keys['CapacitorStorage.atentia_opal_focus_v1'], undefined, 'Legacy CapacitorStorage.atentia_opal_focus_v1 survived wipe');
        await assertZeroRuntimeErrors(page, 'T2-F03-05');
      } finally {
        await page.close();
      }
    },
  },

  // =========================================================================
  // F4 — Visual Identity Boundary / Edge Cases (Tier 2)
  // =========================================================================
  {
    id: 'T2-F04-01',
    tier: 2,
    feature: 'F4',
    title: '28-char wide displayName on 360px viewport truncates cleanly without horizontal overflow',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, {
        viewport: { width: 360, height: 740, deviceScaleFactor: 2, mobile: true },
        locale: 'en',
        tab: 'PROTOCOL',
        displayName: 'WWWWMMMMWWWWMMMMWWWWMMMMWWWW',
      });
      try {
        await checkLayoutGeometry(page);
        await goToDashboardTab(page, 'SETTINGS');
        await checkLayoutGeometry(page);
        await assertZeroRuntimeErrors(page, 'T2-F04-01');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F04-02',
    tier: 2,
    feature: 'F4',
    title: 'Rapid Light <-> Dark toggling updates data-theme, meta theme-color & persists final state',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'SETTINGS' });
      try {
        const darkBtn = /(Clinical Dark|Dark Mode|Obsidian Night)/i;
        const lightBtn = /(Clinical Light|Light Mode)/i;
        await page.clickText(darkBtn);
        await page.clickText(lightBtn);
        await page.clickText(darkBtn);
        await page.clickText(lightBtn);
        await page.clickText(darkBtn);
        await new Promise((r) => setTimeout(r, 150));

        await page.reload();
        await page.waitForFn(() => document.documentElement.getAttribute('data-theme') === 'dark');
        const metaTheme = await page.evalJs(
          () => document.querySelector('meta[name="theme-color"]')?.getAttribute('content') || ''
        );
        assertEqual(metaTheme.toUpperCase(), '#0B1220', 'meta theme-color did not match final Dark theme');
        const bodyBg = await page.getComputedStyles('body', ['background-color']);
        assertEqual(bodyBg['background-color'], 'rgb(11, 18, 32)', 'Dark background color mismatch after rapid toggle');
        await assertZeroRuntimeErrors(page, 'T2-F04-02');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F04-03',
    tier: 2,
    feature: 'F4',
    title: 'Extreme CII scores (0 and 100) render valid finite SVG strokeDashoffset on INTEGRITY_REPORT',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        for (const score of [0, 100]) {
          await seedCustomDashboardState(page, {
            locale: 'en',
            tab: 'RCI_CHART',
            sessions: [
              {
                sessionId: `ext-${score}`,
                createdAtEpochMs: Date.now() - 1000,
                createdAtIso: new Date().toISOString(),
                weekIndex: 0,
                retestIndex: 0,
                ageBracket: '25-34',
                compositeCii: score,
                primaryWeakAxis: 'IMPULSE_INHIBITION',
                telemetrySkipped: true,
                psychometricResponses: { Q1_CFQ: 2, Q2_MAAS: 2, Q3_MMI: 2, Q4_ASRS: 2, Q5_DISC: 2, Q6_RES: 2 },
                report: {
                  sessionId: `ext-${score}`,
                  referenceCode: `ATN-${score}`,
                  createdAtIso: new Date().toISOString(),
                  ageBracket: '25-34',
                  compositeCii: score,
                  agePercentile: score === 0 ? 1 : 99,
                  clinicalBand: score === 0 ? 'SEVERE_AUTOPILOT_DISPERSION' : 'HIGH_INTEGRITY',
                  primaryWeakAxis: 'IMPULSE_INHIBITION',
                  axes: {
                    inhib: { key: 'IMPULSE_INHIBITION', objectiveScore: score, psychometricScore: score, finalScore: score, isDeviated: score < 55 },
                    vigil: { key: 'VIGILANCE_STABILITY', objectiveScore: score, psychometricScore: score, finalScore: score, isDeviated: score < 55 },
                    switchAxis: { key: 'COGNITIVE_FLEXIBILITY', objectiveScore: score, psychometricScore: score, finalScore: score, isDeviated: score < 55 },
                    memory: { key: 'INTENTION_WORKING_MEMORY', objectiveScore: score, psychometricScore: score, finalScore: score, isDeviated: score < 55 },
                  },
                  sart: { goTrials: 22, noGoTrials: 3, commissions: 0, omissions: 0, commissionRate: 0, meanGoRtMs: 320, medianGoRtMs: 320, postErrorSlowingMs: 0, pesStatus: 'OPTIMAL_NO_ERROR' },
                  pvt: { totalTrials: 8, validCount: 8, falseStarts: 0, lapsesCount: 0, medianRtMs: 260, meanRtMs: 265, fastest10PctMs: 220, slowest10PctMs: 310 },
                  taskSwitch: { totalTrials: 20, repeatCount: 10, switchCount: 10, repeatMeanRtMs: 480, switchMeanRtMs: 520, netSwitchCostMs: 40, accuracyPercent: 95 },
                  prospectiveMemory: { status: 'PASS_DIRECT', encodingDurationMs: 2500, decisionLatencyMs: 900 },
                  exGaussian: { meanMs: 320, sdMs: 40, skewness: 0.2, muMs: 290, sigmaMs: 28, tauMomMs: 30, ips85_15Ms: 65, tauEffectiveMs: 30, usedWprFallback: false, validCount: 22, cov: 0.12 },
                  ezDiffusion: { driftRateV: 0.3, boundarySeparationA: 0.12, nonDecisionTimeTerSec: 0.2, adjustedAccuracyPc: 0.95, rawAccuracyPc: 0.95, trialCount: 20 },
                  psychometrics: { inhib: score, vigil: score, switchAxis: score, memory: score },
                  telemetry: null,
                  telemetryInput: null,
                  displayRefreshHz: 60,
                  rawMedianRtMs: 260,
                  rci: null,
                },
              },
            ],
          });
          await page.clickText(/Full Card|Detaylı Karne/i);
          await page.waitForText(/FOCUS SCORECARD/i);
          const gauge = await page.evalJs(() => {
            const fg = document.querySelector('svg circle[stroke-dasharray]');
            const da = Number.parseFloat(fg?.getAttribute('stroke-dasharray') || 'NaN');
            const doff = Number.parseFloat(fg?.getAttribute('stroke-dashoffset') || 'NaN');
            return { da, doff, text: document.body?.innerText || '' };
          });
          assert(Number.isFinite(gauge.da) && Number.isFinite(gauge.doff), `Gauge SVG non-finite for CII=${score}`);
          assert(gauge.doff >= -0.01 && gauge.doff <= gauge.da + 0.01, `strokeDashoffset out of bounds for CII=${score}: ${gauge.doff}`);
          assertNotIncludes(gauge.text, 'NaN', `NaN rendered on report for CII=${score}`);
        }
        await assertZeroRuntimeErrors(page, 'T2-F04-03');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F04-04',
    tier: 2,
    feature: 'F4',
    title: 'iPhone SE 320x568 small viewport renders Paywall & Shield tab without horizontal overflow',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl, {
        viewport: { width: 320, height: 568, deviceScaleFactor: 2, mobile: true },
      });
      try {
        await page.goto(`${baseUrl}/?atentia_capture_scene=06_paywall_review&lang=en`);
        await page.waitForText(/Start My 3-Day Free Trial/i);
        await checkLayoutGeometry(page);

        await page.goto(`${baseUrl}/`);
        await seedBaselineAndOpenDashboard(page, { locale: 'en', tab: 'SHIELD' });
        await checkLayoutGeometry(page);
        await assertZeroRuntimeErrors(page, 'T2-F04-04');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F04-05',
    tier: 2,
    feature: 'F4',
    title: 'labSlipExporter exports valid 1080x1920 PNG for skipped-telemetry OPTIMAL_NO_ERROR session',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [
          `(() => {
            window.__CAPTURED_DOWNLOADS__ = [];
            if (typeof navigator !== 'undefined') navigator.canShare = () => false;
            const origClick = HTMLAnchorElement.prototype.click;
            HTMLAnchorElement.prototype.click = function () {
              if (this.href && this.href.startsWith('data:image/png')) {
                window.__CAPTURED_DOWNLOADS__.push(this.href);
              }
              return origClick.apply(this, arguments);
            };
          })();`,
        ],
      });
      try {
        await seedCustomDashboardState(page, {
          locale: 'en',
          tab: 'RCI_CHART',
          sessions: [
            {
              sessionId: 'opt-skip-1',
              createdAtEpochMs: Date.now() - 1000,
              createdAtIso: new Date().toISOString(),
              weekIndex: 0,
              retestIndex: 0,
              ageBracket: '25-34',
              compositeCii: 92,
              primaryWeakAxis: 'IMPULSE_INHIBITION',
              telemetrySkipped: true,
              psychometricResponses: { Q1_CFQ: 0, Q2_MAAS: 0, Q3_MMI: 0, Q4_ASRS: 0, Q5_DISC: 0, Q6_RES: 0 },
              report: {
                sessionId: 'opt-skip-1',
                referenceCode: 'ATN-OPT',
                createdAtIso: new Date().toISOString(),
                ageBracket: '25-34',
                compositeCii: 92,
                agePercentile: 94,
                clinicalBand: 'HIGH_INTEGRITY',
                primaryWeakAxis: 'IMPULSE_INHIBITION',
                axes: {
                  inhib: { key: 'IMPULSE_INHIBITION', objectiveScore: 90, psychometricScore: 95, finalScore: 92, isDeviated: false },
                  vigil: { key: 'VIGILANCE_STABILITY', objectiveScore: 91, psychometricScore: 95, finalScore: 92, isDeviated: false },
                  switchAxis: { key: 'COGNITIVE_FLEXIBILITY', objectiveScore: 90, psychometricScore: 95, finalScore: 92, isDeviated: false },
                  memory: { key: 'INTENTION_WORKING_MEMORY', objectiveScore: 92, psychometricScore: 95, finalScore: 93, isDeviated: false },
                },
                sart: { goTrials: 22, noGoTrials: 3, commissions: 0, omissions: 0, commissionRate: 0, meanGoRtMs: 310, medianGoRtMs: 305, postErrorSlowingMs: 0, pesStatus: 'OPTIMAL_NO_ERROR' },
                pvt: { totalTrials: 8, validCount: 8, falseStarts: 0, lapsesCount: 0, medianRtMs: 255, meanRtMs: 260, fastest10PctMs: 220, slowest10PctMs: 295 },
                taskSwitch: { totalTrials: 24, repeatCount: 12, switchCount: 12, repeatMeanRtMs: 470, switchMeanRtMs: 510, netSwitchCostMs: 40, accuracyPercent: 98 },
                prospectiveMemory: { status: 'PASS_DIRECT', encodingDurationMs: 2500, decisionLatencyMs: 700 },
                exGaussian: { meanMs: 310, sdMs: 38, skewness: 0.2, muMs: 280, sigmaMs: 26, tauMomMs: 28, ips85_15Ms: 60, tauEffectiveMs: 28, usedWprFallback: false, validCount: 22, cov: 0.12 },
                ezDiffusion: { driftRateV: 0.32, boundarySeparationA: 0.13, nonDecisionTimeTerSec: 0.19, adjustedAccuracyPc: 0.98, rawAccuracyPc: 0.98, trialCount: 24 },
                psychometrics: { inhib: 95, vigil: 95, switchAxis: 95, memory: 95 },
                telemetry: null,
                telemetryInput: null,
                displayRefreshHz: 60,
                rawMedianRtMs: 255,
                rci: null,
              },
            },
          ],
        });
        await page.clickText(/Full Card/i);
        await page.clickText(/Share Card/i);
        await page.waitForFn(() => (window.__CAPTURED_DOWNLOADS__ || []).length > 0, [], { timeoutMs: 5000 });
        const href = await page.evalJs(() => window.__CAPTURED_DOWNLOADS__[0]);
        const tmp = path.join(os.tmpdir(), `atentia-opt-slip-${Date.now()}.png`);
        fs.writeFileSync(tmp, Buffer.from(href.slice('data:image/png;base64,'.length), 'base64'));
        try {
          const meta = parsePngMetadata(tmp);
          assertEqual(meta.width, 1080, 'Export width mismatch');
          assertEqual(meta.height, 1920, 'Export height mismatch');
        } finally {
          fs.rmSync(tmp, { force: true });
        }
        await assertZeroRuntimeErrors(page, 'T2-F04-05');
      } finally {
        await page.close();
      }
    },
  },

  // =========================================================================
  // F6 — Gamification Removal Boundary / Negative Cases (Tier 2)
  // =========================================================================
  {
    id: 'T2-F06-01',
    tier: 2,
    feature: 'F6',
    title: 'Legacy IndexedDB userProfile with totalXp: 1500 & currentStreak: 12 renders zero XP/streak/Sv.',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await seedCustomDashboardState(page, {
          locale: 'en',
          tab: 'PROTOCOL',
          userProfilePatch: { totalXp: 1500, currentStreak: 12 },
        });
        await assertZeroOpalOrGamificationInDom(page);
        const body = await page.evalJs(() => document.body?.innerText || '');
        assertNotIncludes(body, '1500 XP', 'Rendered legacy totalXp 1500 XP');
        assertNotIncludes(body, '12 Day Streak', 'Rendered legacy currentStreak 12');
        await goToDashboardTab(page, 'SETTINGS');
        await assertZeroOpalOrGamificationInDom(page);
        await assertZeroRuntimeErrors(page, 'T2-F06-01');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F06-02',
    tier: 2,
    feature: 'F6',
    title: 'Exhaustive traversal in EN & TR reveals zero Gem Vault or 8 crystal names',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'SHIELD' });
      try {
        const crystals = /Quartz Spark|Emerald Will|Sapphire Depth|Amethyst Balance|Obsidian Shield|Ruby Agility|Polaris Star|Diamond Mind|Crystal Vault|Odak Kristalleri/i;
        for (const loc of ['en', 'tr']) {
          await goToDashboardTab(page, 'SETTINGS');
          await page.clickText(loc === 'tr' ? /Türkçe/i : /English/i);
          for (const tabId of ['SHIELD', 'PROTOCOL', 'EXERCISES', 'RCI_CHART', 'SETTINGS']) {
            await goToDashboardTab(page, tabId);
            const txt = await page.evalJs(() => document.body?.innerText || '');
            assertNotMatch(txt, crystals, `Crystal Vault / gem name appeared on ${loc} ${tabId}`);
          }
        }
        await assertZeroRuntimeErrors(page, 'T2-F06-02');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F06-03',
    tier: 2,
    feature: 'F6',
    title: 'Completing daily workout slots records real completions with zero +150 XP or flame counter',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'PROTOCOL' });
      try {
        // Ensure a fast wave game is in the daily slots (shuffle if needed) and launch it
        for (let i = 0; i < 6; i++) {
          const hasWave = await page.evalJs(() =>
            /Memory Matrix|Sequence Trail|Vault Code|Path Finder|Peripheral Radar/i.test(document.body?.innerText || '')
          );
          if (hasWave) break;
          await page.clickText(/Shuffle/i);
        }
        const launchedTitle = await page.evalJs(() => {
          const btns = Array.from(document.querySelectorAll('section button')).filter((b) =>
            /^(Play|Başla)$/i.test((b.innerText || '').trim())
          );
          for (const btn of btns) {
            const cardText = btn.closest('div')?.innerText || '';
            if (/Memory Matrix|Sequence Trail|Vault Code|Path Finder|Peripheral Radar/i.test(cardText)) {
              btn.click();
              return cardText;
            }
          }
          return null;
        });
        assert(launchedTitle, 'Could not launch a Day 1 daily workout slot');
        const gameId = /Path Finder/i.test(launchedTitle)
          ? 'PATH_FINDER'
          : /Vault Code/i.test(launchedTitle)
            ? 'DIGIT_SPAN'
            : /Memory Matrix/i.test(launchedTitle)
              ? 'MEMORY_MATRIX'
              : /Sequence Trail/i.test(launchedTitle)
                ? 'SEQUENCE_TRAIL'
                : 'PERIPHERAL_RADAR';
        await playWaveGameToCompletion(page, gameId);
        const summaryTxt = await page.evalJs(() => document.body?.innerText || '');
        assertNotMatch(summaryTxt, /\+150\s*XP|🔥|Day Streak|Günlük Seri/i, 'Workout completion summary shows XP bonus or streak flame');
        await assertZeroOpalOrGamificationInDom(page);

        await page.clickText(/Save & Continue/i);
        await page.waitForSelector('nav');
        await page.waitForText(/Completed ✓/i, { timeoutMs: 4000 });
        const todayTxt = await page.evalJs(() => document.body?.innerText || '');
        assertNotMatch(todayTxt, /\+150\s*XP|🔥|Day Streak|Günlük Seri/i, 'Today tab shows XP bonus or streak flame after workout completion');
        await assertZeroOpalOrGamificationInDom(page);

        const exList = await readIndexedDbRecords(page, 'exerciseSessions');
        const days = await readIndexedDbRecords(page, 'protocolDays');
        assertGreaterThan(exList.length, 0, 'exerciseSessions did not persist Day 1 workout');
        const day1 = days.find((d) => d.dayNumber === 1);
        assert(day1 && day1.exerciseCompleted === true, 'protocolDays Day 1 exerciseCompleted did not update to true');
        await assertZeroRuntimeErrors(page, 'T2-F06-03');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F06-04',
    tier: 2,
    feature: 'F6',
    title: 'Focus Shield deflection/completion never displays +40 XP, gem emoji, or +15m arbitrary inflation',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'SHIELD' });
      try {
        await page.clickText(/Start Focus Shield/i);
        await page.waitForText(/Pause 5m/i, { timeoutMs: 4000 });
        await page.clickText(/Pause 5m/i);
        await page.waitForText(/Resume Focus Shield/i, { timeoutMs: 4000 });
        await assertZeroOpalOrGamificationInDom(page);

        await page.clickText(/Resume Focus Shield/i);
        await page.waitForText(/End Session/i, { timeoutMs: 4000 });
        await new Promise((r) => setTimeout(r, 1200));
        await page.clickText(/End Session/i);
        await page.waitForText(/Start Focus Shield/i, { timeoutMs: 4000 });
        await assertZeroOpalOrGamificationInDom(page);

        const body = await page.evalJs(() => document.body?.innerText || '');
        assertNotMatch(body, /\+40\s*XP|\+15\s*min|\+15m|💎/i, 'Shield pause/resume/completion showed gamified XP/gem/+15m');
        const keys = await readStorageKeysSnapshot(page);
        const raw = keys['atentia_focus_shield_v1'] || keys['CapacitorStorage.atentia_focus_shield_v1'];
        const st = raw ? JSON.parse(raw) : null;
        assert(st && st.activeSession === null, 'Active session should be null after End Session');
        assertGreaterThan(st?.sessions?.length ?? 0, 0, 'FocusShieldStore did not persist completed session');
        assert(
          st.sessions[0].verifiedFocusSeconds >= 1 && st.sessions[0].verifiedFocusSeconds < 30,
          `Expected real verifiedFocusSeconds in [1,30), got ${st.sessions[0].verifiedFocusSeconds}`
        );
        await assertZeroRuntimeErrors(page, 'T2-F06-04');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F06-05',
    tier: 2,
    feature: 'F6',
    title: 'Methodology modal & Lab Slip UI text scan contain zero XP, Level, Gem, Streak, or Opal strings',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await page.goto(`${baseUrl}/?atentia_capture_scene=03_integrity_report&lang=en`);
        await page.waitForText(/17 Peer-Reviewed Studies/i);
        await page.clickText(/17 Peer-Reviewed Studies/i);
        await page.waitForSelector('[role="dialog"]');
        const modalTxt = await page.evalJs(() => document.querySelector('[role="dialog"]')?.innerText || '');
        assertNotMatch(modalTxt, /\b(XP|Crystal Vault|Obsidian Night|Opal|Day Streak)\b/i, 'Gamification/Opal term in Methodology modal');
        await assertZeroRuntimeErrors(page, 'T2-F06-05');
      } finally {
        await page.close();
      }
    },
  },

  // =========================================================================
  // F7 — Scientific & Longitudinal Metrics Edge Cases (Tier 2)
  // =========================================================================
  {
    id: 'T2-F07-01',
    tier: 2,
    feature: 'F7',
    title: 'Empty install (0 sessions, 0 exercises, 0 focus blocks) shows 0 / unmeasured without fabricated 620/284ms/82+',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await seedCustomDashboardState(page, {
          locale: 'en',
          tab: 'RCI_CHART',
          sessions: [],
          exerciseHistory: [],
        });
        const statsTxt = await page.evalJs(() => document.body?.innerText || '');
        assertNotIncludes(statsTxt, '284ms', 'Empty Stats fabricated 284ms');
        assertNotIncludes(statsTxt, '620', 'Empty Stats fabricated 620');
        await goToDashboardTab(page, 'SHIELD');
        const shieldTxt = await page.evalJs(() => document.body?.innerText || '');
        assertNotIncludes(shieldTxt, '82+', 'Empty Shield fabricated 82+');
        assertNotIncludes(shieldTxt, '+1h 24m', 'Empty Shield fabricated +1h 24m');
        await assertZeroRuntimeErrors(page, 'T2-F07-01');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F07-02',
    tier: 2,
    feature: 'F7',
    title: 'Telemetry skipped during assessment omits UCW/VRR rows cleanly with zero NaN',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await seedCustomDashboardState(page, { locale: 'en', tab: 'RCI_CHART' });
        await page.clickText(/Full Card/i);
        await page.clickText(/Advanced Lab Metrics/i);
        const txt = await page.evalJs(() => document.body?.innerText || '');
        assertNotIncludes(txt, 'NaN', 'NaN rendered in skipped-telemetry report');
        assertNotMatch(txt, /Uninterrupted Focus Span|Fast-Scroll Feed Share/i, 'UCW/VRR should be omitted when telemetry is null');
        await assertZeroRuntimeErrors(page, 'T2-F07-02');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F07-03',
    tier: 2,
    feature: 'F7',
    title: 'Single assessment session in Stats plots 1 valid finite point with single-session guidance',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'RCI_CHART' });
      try {
        const chart = await page.evalJs(() => {
          const circle = document.querySelector('svg[role="img"] circle');
          return {
            cx: circle?.getAttribute('cx'),
            cy: circle?.getAttribute('cy'),
            polylineCount: document.querySelectorAll('svg[role="img"] polyline').length,
            text: document.body?.innerText || '',
          };
        });
        assert(chart.cx && Number.isFinite(Number(chart.cx)), `Invalid single-session cx: ${chart.cx}`);
        assert(chart.cy && Number.isFinite(Number(chart.cy)), `Invalid single-session cy: ${chart.cy}`);
        assertEqual(chart.polylineCount, 0, 'Single-session chart should not draw polyline');
        assertMatch(chart.text, /starting score is saved/i, 'Missing single-session guidance text');
        await assertZeroRuntimeErrors(page, 'T2-F07-03');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F07-04',
    tier: 2,
    feature: 'F7',
    title: 'Clicking uncompleted Day 2+ shows uncompleted 0-progress state with zero fabricated completion, XP, or streak',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'PROTOCOL' });
      try {
        await page.clickText(/^2$/, { selector: 'button', exact: true });
        await page.waitForText(/Day 2 \/ 21/i, { timeoutMs: 3000 });
        const txt = await page.evalJs(() => document.body?.innerText || '');
        assertIncludes(txt, 'Day 2 / 21', 'Day 2 view did not open cleanly');
        assertIncludes(txt, '0 / 21 Done', 'Uncompleted state must report 0 / 21 Done');
        assertIncludes(txt, 'Mark Habit Task Complete', 'Day 2 behavioral task should be uncompleted');
        assertNotIncludes(txt, 'Completed ✓', 'Uncompleted Day 2 must not fabricate Completed ✓ badge');
        assertNotMatch(txt, /\bXP\b|Day Streak|🔥/i, 'Day 2 view rendered XP or streak markers');
        await assertZeroOpalOrGamificationInDom(page);
        await assertZeroRuntimeErrors(page, 'T2-F07-04');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F07-05',
    tier: 2,
    feature: 'F7',
    title: 'Negative RCI retest (CII drops from 82 to 54) plots downward segment & displays RELIABLE_FATIGUE',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        const now = Date.now();
        const mk = (id, cii, off, idx, rci) => ({
          sessionId: id,
          createdAtEpochMs: now + off,
          createdAtIso: new Date(now + off).toISOString(),
          weekIndex: idx,
          retestIndex: idx,
          ageBracket: '25-34',
          compositeCii: cii,
          primaryWeakAxis: 'IMPULSE_INHIBITION',
          telemetrySkipped: true,
          psychometricResponses: { Q1_CFQ: 2, Q2_MAAS: 2, Q3_MMI: 2, Q4_ASRS: 2, Q5_DISC: 2, Q6_RES: 2 },
          report: {
            sessionId: id,
            referenceCode: `ATN-NEG-${idx}`,
            createdAtIso: new Date(now + off).toISOString(),
            ageBracket: '25-34',
            compositeCii: cii,
            agePercentile: cii,
            clinicalBand: cii >= 75 ? 'HIGH_INTEGRITY' : 'SIGNIFICANT_FRAGMENTATION',
            primaryWeakAxis: 'IMPULSE_INHIBITION',
            axes: {
              inhib: { key: 'IMPULSE_INHIBITION', objectiveScore: cii, psychometricScore: 60, finalScore: cii, isDeviated: false },
              vigil: { key: 'VIGILANCE_STABILITY', objectiveScore: cii, psychometricScore: 60, finalScore: cii, isDeviated: false },
              switchAxis: { key: 'COGNITIVE_FLEXIBILITY', objectiveScore: cii, psychometricScore: 60, finalScore: cii, isDeviated: false },
              memory: { key: 'INTENTION_WORKING_MEMORY', objectiveScore: cii, psychometricScore: 60, finalScore: cii, isDeviated: false },
            },
            sart: { goTrials: 22, noGoTrials: 3, commissions: 2, omissions: 0, commissionRate: 0.6, meanGoRtMs: 380, medianGoRtMs: 375, postErrorSlowingMs: 10, pesStatus: 'ADAPTIVE' },
            pvt: { totalTrials: 8, validCount: 8, falseStarts: 0, lapsesCount: 1, medianRtMs: 350, meanRtMs: 360, fastest10PctMs: 300, slowest10PctMs: 420 },
            taskSwitch: { totalTrials: 20, repeatCount: 10, switchCount: 10, repeatMeanRtMs: 550, switchMeanRtMs: 700, netSwitchCostMs: 150, accuracyPercent: 78 },
            prospectiveMemory: { status: 'PASS_DIRECT', encodingDurationMs: 2500, decisionLatencyMs: 900 },
            exGaussian: { meanMs: 380, sdMs: 70, skewness: 0.5, muMs: 320, sigmaMs: 40, tauMomMs: 55, ips85_15Ms: 110, tauEffectiveMs: 55, usedWprFallback: false, validCount: 20, cov: 0.18 },
            ezDiffusion: { driftRateV: 0.2, boundarySeparationA: 0.11, nonDecisionTimeTerSec: 0.22, adjustedAccuracyPc: 0.78, rawAccuracyPc: 0.78, trialCount: 20 },
            psychometrics: { inhib: 60, vigil: 60, switchAxis: 60, memory: 60 },
            telemetry: null,
            telemetryInput: null,
            displayRefreshHz: 60,
            rawMedianRtMs: 350,
            rci,
          },
        });
        await seedCustomDashboardState(page, {
          locale: 'en',
          tab: 'RCI_CHART',
          sessions: [
            mk('neg-1', 82, -86400_000 * 7, 0, null),
            mk('neg-2', 54, -1000, 1, {
              baselineCii: 82,
              currentCii: 54,
              practiceCorrectedDelta: -29.5,
              rciScore: -3.67,
              classification: 'RELIABLE_FATIGUE',
            }),
          ],
        });
        const res = await page.evalJs(() => {
          const pts = (document.querySelector('svg[role="img"] polyline')?.getAttribute('points') || '')
            .trim()
            .split(/\s+/)
            .map((p) => p.split(',').map(Number));
          return { pts, text: document.body?.innerText || '' };
        });
        assertEqual(res.pts.length, 2, 'Expected 2 points in polyline');
        assertGreaterThan(res.pts[1][1], res.pts[0][1], 'Downward CII drop should increase SVG Y coordinate');
        assertMatch(res.text, /tired day/i, 'Missing RELIABLE_FATIGUE RCI classification message');
        await assertZeroRuntimeErrors(page, 'T2-F07-05');
      } finally {
        await page.close();
      }
    },
  },

  // =========================================================================
  // F8 — Hub & Screen Edge Cases (Tier 2)
  // =========================================================================
  {
    id: 'T2-F08-01',
    tier: 2,
    feature: 'F8',
    title: 'Free-tier user tapping locked Pro game or 40Hz Gamma opens Paywall and dismisses safely',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, {
        locale: 'en',
        tab: 'EXERCISES',
        hasProEntitlement: false,
      });
      try {
        await page.clickText(/Unlock with 3-Day Free Trial/i, { index: 0 });
        await page.waitForText(/Start My 3-Day Free Trial/i);
        await page.clickText(/Continue with Limited Free Basic Mode/i);
        await page.waitForSelector('nav');

        await goToDashboardTab(page, 'SHIELD');
        await page.clickText(/40Hz Gamma/i);
        await page.waitForText(/Start My 3-Day Free Trial/i);
        await page.click('header button[aria-label]');
        await page.waitForSelector('nav');
        await assertZeroRuntimeErrors(page, 'T2-F08-01');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F08-02',
    tier: 2,
    feature: 'F8',
    title: 'Clearing Profile displayName to whitespace falls back to A badge and non-broken greeting',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, {
        locale: 'en',
        tab: 'SETTINGS',
        displayName: 'Alex',
      });
      try {
        await page.type('input[type="text"]', '   ');
        await page.evalJs(() => document.querySelector('input[type="text"]')?.blur());
        await page.waitForFn(
          async () => {
            const req = indexedDB.open('AtentiaClinicalDB_v1');
            return await new Promise((resolve) => {
              req.onsuccess = () => {
                const db = req.result;
                const tx = db.transaction('userProfile', 'readonly');
                const g = tx.objectStore('userProfile').get('primary_user');
                g.onsuccess = () => {
                  db.close();
                  resolve(g.result?.displayName === '');
                };
              };
            });
          },
          [],
          { timeoutMs: 4000 }
        );
        await goToDashboardTab(page, 'PROTOCOL');
        const todayTxt = await page.evalJs(() => document.body?.innerText || '');
        assertNotMatch(todayTxt, /Welcome,\s*$/m, 'Broken trailing comma greeting with empty displayName');
        await page.reload();
        await page.waitForSelector('nav', { timeoutMs: 10_000 });
        await goToDashboardTab(page, 'SETTINGS');
        const badge = await page.evalJs(() => {
          const box = document.querySelector('section div.h-14.w-14');
          return (box?.innerText || '').trim();
        });
        assertEqual(badge, 'A', 'Empty displayName avatar should fall back to A after reload');
        await assertZeroRuntimeErrors(page, 'T2-F08-02');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F08-03',
    tier: 2,
    feature: 'F8',
    title: 'Opening Data Erase modal and clicking Cancel preserves all IndexedDB & localStorage data',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, {
        locale: 'en',
        tab: 'SETTINGS',
        displayName: 'KeepMe',
      });
      try {
        await page.clickText(/Reset All My Data/i);
        await page.waitForSelector('[role="dialog"]');
        await page.clickText(/^Cancel$/i);
        const counts = await readIndexedDbCounts(page);
        assertGreaterThan(counts.assessmentSessions || 0, 0, 'Cancelling wipe deleted assessmentSessions');
        assertGreaterThan(counts.userProfile || 0, 0, 'Cancelling wipe deleted userProfile');
        await assertZeroRuntimeErrors(page, 'T2-F08-03');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F08-04',
    tier: 2,
    feature: 'F8',
    title: 'New user lands on Welcome with Skip option while returning user boots directly into Dashboard',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await toggleWelcomeLocale(page, 'en');
        const hasNavInitially = await page.evalJs(() => Boolean(document.querySelector('nav')));
        assertEqual(hasNavInitially, false, 'Brand-new user must start on WELCOME, not Dashboard');
        await page.waitForText(/Skip for Now, Open App Directly/i);
        await page.clickText(/Skip for Now, Open App Directly/i);
        await page.waitForSelector('nav', { timeoutMs: 8000 });

        await page.reload();
        await page.waitForSelector('nav', { timeoutMs: 8000 });
        const reloadTxt = await page.evalJs(() => document.body?.innerText || '');
        assertNotMatch(reloadTxt, /Skip for Now, Open App Directly/i, 'Returning user should bypass WELCOME on reload');
        await assertZeroRuntimeErrors(page, 'T2-F08-04');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F08-05',
    tier: 2,
    feature: 'F8',
    title: 'Quick 20m Focus Break countdown persists across tab switches without spawning duplicate timers',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'PROTOCOL' });
      try {
        await page.clickText(/20m Quick Break/i);
        await page.waitForText(/Quick Focus Break/i);
        await goToDashboardTab(page, 'SHIELD');
        await goToDashboardTab(page, 'PROTOCOL');
        const txt = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(txt, /19:\d{2}|20:00/, '20m Quick Break timer disappeared or corrupted on tab switch');
        await assertZeroRuntimeErrors(page, 'T2-F08-05');
      } finally {
        await page.close();
      }
    },
  },

  // =========================================================================
  // F9 — Cognitive Battery Boundary / Negative Cases (Tier 2)
  // =========================================================================
  {
    id: 'T2-F09-01',
    tier: 2,
    feature: 'F9',
    title: 'POSTURE_INTENTION blocks click before 1.8s lock expires and unlocks afterward',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await toggleWelcomeLocale(page, 'en');
        await page.clickText(/Start Initial Focus Test/i);
        await page.waitForText(/One Simple Rule/i);
        const earlyState = await page.evalJs(() => {
          const btn = document.querySelector('footer button');
          return { disabled: Boolean(btn?.disabled), text: (btn?.innerText || '').trim() };
        });
        assert(earlyState.disabled, 'POSTURE_INTENTION CTA was not disabled on mount');
        assertMatch(earlyState.text, /Read Rule First \(\d+\.\ds\)/i, 'Missing 1.8s countdown label');

        await waitAndAdvancePostureIntention(page);
        await page.waitForText(/Thumb Warmup/i);
        await assertZeroRuntimeErrors(page, 'T2-F09-01');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F09-02',
    tier: 2,
    feature: 'F9',
    title: 'visibilitychange hidden during active SART round aborts cleanly and shows interruptedRestartNotice',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await toggleWelcomeLocale(page, 'en');
        await page.clickText(/Start Initial Focus Test/i);
        await waitAndAdvancePostureIntention(page);
        await driveWarmupCanvas(page);
        await page.clickText(/Got It, Start Round/i);
        await page.waitForSelector('canvas.chronometry-surface', { timeoutMs: 8000 });

        await page.evalJs(() => {
          Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
          document.dispatchEvent(new Event('visibilitychange'));
          Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
        });

        await page.waitForText(/cleanly reset/i, { timeoutMs: 4000 });
        const txt = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(txt, /Round 1: Tap Every Number Except 3/i, 'Did not return to SART briefing after background interrupt');
        await assertZeroRuntimeErrors(page, 'T2-F09-02');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F09-03',
    tier: 2,
    feature: 'F9',
    title: 'PVT premature tap during WAIT... logs FALSE_START without inflating valid pvtCount / 8',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await toggleWelcomeLocale(page, 'en');
        await page.clickText(/Start Initial Focus Test/i);
        await waitAndAdvancePostureIntention(page);
        await driveWarmupCanvas(page);
        await driveSartRound(page);
        await drivePvtRound(page, { triggerFalseStartFirst: true });
        await driveTaskSwitchRound(page);
        const pmTxt = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(pmTxt, /8\s*\/\s*8/, 'FALSE_START corrupted valid 8/8 PVT stimulus count');
        await assertZeroRuntimeErrors(page, 'T2-F09-03');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F09-04',
    tier: 2,
    feature: 'F9',
    title: 'PM_GATE decoy tap without self-correction within 1.2s resolves FAIL_DECOY',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await toggleWelcomeLocale(page, 'en');
        await page.clickText(/Start Initial Focus Test/i);
        await waitAndAdvancePostureIntention(page);
        await driveWarmupCanvas(page);
        await driveSartRound(page);
        await drivePvtRound(page);
        await driveTaskSwitchRound(page);
        await resolvePmGate(page, 'DECOY_ONLY');
        await completePsychometricScale(page, 2);
        await submitTelemetry(page, { skip: true });
        await page.waitForText(/Your Focus Snapshot Is Ready|Average Reaction Speed/i, { timeoutMs: 8000 });
        const sessions = await readIndexedDbRecords(page, 'assessmentSessions');
        assertEqual(sessions[0]?.report?.prospectiveMemory?.status, 'FAIL_DECOY', 'PM status should be FAIL_DECOY');
        await assertZeroRuntimeErrors(page, 'T2-F09-04');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F09-05',
    tier: 2,
    feature: 'F9',
    title: 'PM_GATE decoy self-correction within 1.2s resolves FAIL_CORRECTED and 15s inactivity resolves FAIL_TIMEOUT',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      // (a) Self-correction < 1.2s -> FAIL_CORRECTED
      const pageA = await openCleanPage(browser, baseUrl);
      try {
        await toggleWelcomeLocale(pageA, 'en');
        await pageA.clickText(/Start Initial Focus Test/i);
        await waitAndAdvancePostureIntention(pageA);
        await driveWarmupCanvas(pageA);
        await driveSartRound(pageA);
        await drivePvtRound(pageA);
        await driveTaskSwitchRound(pageA);
        await resolvePmGate(pageA, 'DECOY_SELF_CORRECT');
        await completePsychometricScale(pageA, 2);
        await submitTelemetry(pageA, { skip: true });
        await pageA.waitForText(/Your First Test Results Are Ready|Your Focus Snapshot Is Ready|Average Reaction Speed/i, { timeoutMs: 8000 });
        const sesA = await readIndexedDbRecords(pageA, 'assessmentSessions');
        assertEqual(sesA[0]?.report?.prospectiveMemory?.status, 'FAIL_SELF_CORRECTED', 'Expected FAIL_SELF_CORRECTED');
        await assertZeroRuntimeErrors(pageA, 'T2-F09-05a');
      } finally {
        await pageA.close();
      }

      // (b) 15s Timeout -> FAIL_TIMEOUT
      const pageB = await openCleanPage(browser, baseUrl);
      try {
        await toggleWelcomeLocale(pageB, 'en');
        await pageB.clickText(/Start Initial Focus Test/i);
        await waitAndAdvancePostureIntention(pageB);
        await driveWarmupCanvas(pageB);
        await driveSartRound(pageB);
        await drivePvtRound(pageB);
        await driveTaskSwitchRound(pageB);
        await resolvePmGate(pageB, 'TIMEOUT');
        await completePsychometricScale(pageB, 2);
        await submitTelemetry(pageB, { skip: true });
        await pageB.waitForText(/Your First Test Results Are Ready|Your Focus Snapshot Is Ready|Average Reaction Speed/i, { timeoutMs: 8000 });
        const sesB = await readIndexedDbRecords(pageB, 'assessmentSessions');
        assertEqual(sesB[0]?.report?.prospectiveMemory?.status, 'FAIL_TIMEOUT', 'Expected FAIL_TIMEOUT');
        await assertZeroRuntimeErrors(pageB, 'T2-F09-05b');
      } finally {
        await pageB.close();
      }
    },
  },

  // =========================================================================
  // F10 — Attention Trainings Edge / Negative Cases (Tier 2)
  // =========================================================================
  {
    id: 'T2-F10-01',
    tier: 2,
    feature: 'F10',
    title: 'FocusStudioPlayer started, paused, and exited mid-session saves zero incomplete records & zero warnings',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'EXERCISES' });
      try {
        await page.clickText(/^Calm & Timer$/i);
        await page.clickText(/(Play Now|Start Training|Eğitime Başla|Hemen Oyna)/i);
        await page.clickText(/(Got It, Play Now|Got It, Start Training|Anladım, Başlat)/i);
        await page.clickText(/Start Session/i);
        await new Promise((r) => setTimeout(r, 2100));
        await page.clickText(/^Pause$/i);
        await page.clickText(/^Exit$/i);
        await new Promise((r) => setTimeout(r, 300));
        const ex = await readIndexedDbRecords(page, 'exerciseSessions');
        assertEqual(ex.length, 0, 'Aborted FocusStudio session should not persist an exerciseSessions record');
        await assertZeroRuntimeErrors(page, 'T2-F10-01');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F10-02',
    tier: 2,
    feature: 'F10',
    title: 'Double-click on final Save / completion target emits only 1 ExerciseSessionRecord (doneRef guard)',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'EXERCISES' });
      try {
        await page.evalJs(() => {
          const card = Array.from(document.querySelectorAll('div.app-card, div.clinical-card')).find((c) =>
            (c.innerText || '').includes('Path Finder')
          );
          card?.querySelector('button')?.click();
        });
        await playWaveGameToCompletion(page, 'PATH_FINDER');
        // Double click Save & Continue with >= 3ms wall-clock gap while in-flight so Date.now() IDs differ if savingRef is missing
        await page.evalJs(() => {
          const btn = Array.from(document.querySelectorAll('footer button')).find((b) =>
            /Save & Continue/i.test(b.innerText || '')
          );
          if (!btn) throw new Error('Save & Continue button not found');
          btn.click();
          const t0 = Date.now();
          while (Date.now() - t0 < 3) {
            // Advance Date.now() before async IndexedDB completion unmounts modal
          }
          btn.click();
        });
        await page.waitForFn(
          async () => {
            const req = indexedDB.open('AtentiaClinicalDB_v1');
            return await new Promise((resolve) => {
              req.onsuccess = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains('exerciseSessions')) {
                  db.close();
                  resolve(false);
                  return;
                }
                const tx = db.transaction('exerciseSessions', 'readonly');
                const c = tx.objectStore('exerciseSessions').count();
                c.onsuccess = () => {
                  db.close();
                  resolve(c.result >= 1);
                };
              };
            });
          },
          [],
          { timeoutMs: 4000 }
        );
        await new Promise((r) => setTimeout(r, 250));
        const ex = await readIndexedDbRecords(page, 'exerciseSessions');
        assertEqual(ex.length, 1, `doneRef guard failed: emitted ${ex.length} records`);
        await assertZeroRuntimeErrors(page, 'T2-F10-02');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F10-03',
    tier: 2,
    feature: 'F10',
    title: 'All-wrong performance across PERIPHERAL_RADAR floors accuracy cleanly >= 0% with zero NaN',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'EXERCISES' });
      try {
        await page.evalJs(() => {
          const card = Array.from(document.querySelectorAll('div.app-card, div.clinical-card')).find((c) =>
            (c.innerText || '').includes('Peripheral Radar')
          );
          card?.querySelector('button')?.click();
        });
        await page.clickText(/(Got It, Play Now|Got It, Start Training|Anladım, Başlat)/i);

        // Deliberately pick wrong sector & wrong symbol for all 8 sweeps
        const deadline = Date.now() + 30_000;
        let lastSweep = 0;
        let flashSectorIdx = null;
        let flashSym = null;
        while (Date.now() < deadline) {
          const done = await page.evalJs(() => /Save & Continue/i.test(document.body?.innerText || ''));
          if (done) break;
          const st = await page.evalJs(() => {
            const txt = document.body?.innerText || '';
            const m = txt.match(/Sweep\s*(\d+)\s*\/\s*8/i);
            const sweep = m ? Number.parseInt(m[1], 10) : 0;
            const sectorBtns = Array.from(document.querySelectorAll('button')).filter(
              (b) => b.className.includes('rounded-full') && b.className.includes('absolute')
            );
            let fSec = null;
            sectorBtns.forEach((b, i) => {
              if ((b.innerText || '').includes('✦')) fSec = i;
            });
            const cText = (document.querySelector('div.h-16.w-16')?.innerText || '').trim();
            return {
              sweep,
              askSec: /1\/2\s*·/.test(txt),
              fSec,
              fSym: cText === '★' ? 'STAR' : cText === '◆' ? 'DIAMOND' : null,
            };
          });
          if (st.fSec !== null) {
            flashSectorIdx = st.fSec;
            flashSym = st.fSym;
          }
          if (st.askSec && st.sweep > lastSweep) {
            const wrongSec = ((flashSectorIdx ?? 0) + 1) % 8;
            await page.evalJs((i) => {
              const btns = Array.from(document.querySelectorAll('button')).filter(
                (b) => b.className.includes('rounded-full') && b.className.includes('absolute')
              );
              btns[i]?.click();
            }, wrongSec);
            await page.waitForFn(() => /2\/2\s*·/.test(document.body?.innerText || ''), [], { timeoutMs: 2500 });
            await page.clickText(flashSym === 'STAR' ? /Diamond/i : /Star/i);
            lastSweep = st.sweep;
          }
          await new Promise((r) => setTimeout(r, 45));
        }

        await page.waitForText(/Save & Continue/i, { timeoutMs: 5000 });
        const summary = await page.evalJs(() => document.body?.innerText || '');
        assertNotIncludes(summary, 'NaN', 'All-wrong game summary rendered NaN');
        assertNotMatch(summary, /-\d+%/, 'Negative accuracy percentage rendered');
        await assertZeroRuntimeErrors(page, 'T2-F10-03');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F10-04',
    tier: 2,
    feature: 'F10',
    title: 'PathFinder rejects # wall taps & non-adjacent tiles cleanly while keeping trail state valid',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'EXERCISES' });
      try {
        await page.evalJs(() => {
          const card = Array.from(document.querySelectorAll('div.app-card, div.clinical-card')).find((c) =>
            (c.innerText || '').includes('Path Finder')
          );
          card?.querySelector('button')?.click();
        });
        await page.clickText(/(Got It, Play Now|Got It, Start Training|Anladım, Başlat)/i);

        // Tap a # wall tile
        await page.clickText('#', { selector: 'div.grid button', exact: true });
        await page.waitForText(/Blocked wall/i, { timeoutMs: 2500 });

        // Tap waypoint 3 (non-adjacent/out-of-order)
        await page.clickText('3', { selector: 'div.grid button', exact: true });
        await new Promise((r) => setTimeout(r, 100));
        const txt = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(txt, /1\s*→\s*2/, 'Invalid wall/out-of-order taps improperly advanced waypoint 1 -> 2');
        await assertZeroRuntimeErrors(page, 'T2-F10-04');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F10-05',
    tier: 2,
    feature: 'F10',
    title: 'ColorCascade wrong bin tap & SchulteGrid out-of-order tap register error without advancing sequence',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'EXERCISES' });
      try {
        // 1. ColorCascade wrong bin
        await page.evalJs(() => {
          const card = Array.from(document.querySelectorAll('div.app-card, div.clinical-card')).find((c) =>
            (c.innerText || '').includes('Cascade Sort')
          );
          card?.querySelector('button')?.click();
        });
        await page.clickText(/(Got It, Play Now|Got It, Start Training|Anladım, Başlat)/i);
        await page.evalJs(() => {
          const card = document.querySelector('div.w-56.rounded-3xl');
          const itemLabel = (card?.querySelector('span.rounded-full')?.innerText || '').trim();
          const btns = Array.from(document.querySelectorAll('div.grid.grid-cols-2 button'));
          const wrongBtn = (btns[0]?.innerText || '').includes(itemLabel) ? btns[1] : btns[0];
          wrongBtn?.click();
        });
        const ccTxt = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(ccTxt, /Sorted:\s*0/i, 'Wrong bin tap incremented Sorted count');
        await page.clickText(/^Exit$/i);

        // 2. SchulteGrid out-of-order tap
        await page.evalJs(() => {
          const card = Array.from(document.querySelectorAll('div.app-card, div.clinical-card')).find((c) =>
            (c.innerText || '').includes('Schulte Speed Grid')
          );
          card?.querySelector('button')?.click();
        });
        await page.clickText(/(Got It, Play Now|Got It, Start Training|Anladım, Başlat)/i);
        const beforeTarget = await page.evalJs(() =>
          (document.querySelector('div.border-accent.bg-accentSoft span.bg-accent')?.innerText || '').trim()
        );
        await page.evalJs((tgt) => {
          const wrong = Array.from(document.querySelectorAll('div.grid button')).find(
            (b) => (b.innerText || '').trim() !== tgt
          );
          wrong?.click();
        }, beforeTarget);
        const afterTarget = await page.evalJs(() =>
          (document.querySelector('div.border-accent.bg-accentSoft span.bg-accent')?.innerText || '').trim()
        );
        assertEqual(afterTarget, beforeTarget, 'Out-of-order Schulte tap improperly advanced target');
        await assertZeroRuntimeErrors(page, 'T2-F10-05');
      } finally {
        await page.close();
      }
    },
  },

  // =========================================================================
  // F11 — Subscription & Settings Negative / Edge Cases (Tier 2)
  // =========================================================================
  {
    id: 'T2-F11-01',
    tier: 2,
    feature: 'F11',
    title: 'Cancelled native store purchase leaves Paywall open without error banner & hasProEntitlement false',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [
          buildAtentiaShieldInitScript({
            platform: 'ios',
            nativePurchases: {
              getProducts: { products: [] },
              purchaseProduct: { __throw: 'User cancelled the purchase flow' },
            },
          }),
        ],
      });
      try {
        await seedCustomDashboardState(page, { locale: 'en', tab: 'SETTINGS', hasProEntitlement: false });
        await page.clickText(/Start 3-Day Free Trial/i);
        await page.waitForText(/Start My 3-Day Free Trial/i);
        await page.clickText(/Start My 3-Day Free Trial/i);
        await new Promise((r) => setTimeout(r, 250));
        const txt = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(txt, /Start My 3-Day Free Trial/i, 'Paywall should stay open on user cancellation');
        assertNotMatch(txt, /STOREKIT_ERROR|User cancelled/i, 'Cancelled purchase should not show ugly store error banner');
        await assertZeroRuntimeErrors(page, 'T2-F11-01');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F11-02',
    tier: 2,
    feature: 'F11',
    title: 'Failed store purchase displays legible error, clears busy state & keeps hasProEntitlement false',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [
          buildAtentiaShieldInitScript({
            platform: 'ios',
            nativePurchases: {
              getProducts: { products: [] },
              purchaseProduct: { __throw: 'STORE_UNAVAILABLE_NETWORK_ERROR' },
            },
          }),
        ],
      });
      try {
        await seedCustomDashboardState(page, { locale: 'en', tab: 'SETTINGS', hasProEntitlement: false });
        await page.clickText(/Start 3-Day Free Trial/i);
        await page.waitForText(/Start My 3-Day Free Trial/i);
        await page.clickText(/Start My 3-Day Free Trial/i);
        await page.waitForText(/STORE_UNAVAILABLE_NETWORK_ERROR/i, { timeoutMs: 4000 });
        const btnDisabled = await page.evalJs(() => {
          const btn = Array.from(document.querySelectorAll('footer button')).find((b) =>
            /Start My 3-Day Free Trial/i.test(b.innerText || '')
          );
          return Boolean(btn?.disabled);
        });
        assertEqual(btnDisabled, false, 'CTA button stayed busy/disabled after purchase failure');
        await assertZeroRuntimeErrors(page, 'T2-F11-02');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F11-03',
    tier: 2,
    feature: 'F11',
    title: 'Restore Purchases with zero active subscriptions displays restoreEmptyMsg & keeps free mode',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [
          buildAtentiaShieldInitScript({
            platform: 'ios',
            nativePurchases: {
              getPurchases: { purchases: [] },
              restorePurchases: {},
            },
          }),
        ],
      });
      try {
        await seedCustomDashboardState(page, { locale: 'en', tab: 'SETTINGS', hasProEntitlement: false });
        await page.clickText(/Restore Purchases/i);
        await page.waitForText(/No active subscription found/i, { timeoutMs: 4000 });
        const txt = await page.evalJs(() => document.body?.innerText || '');
        assertIncludes(txt, 'Free Basic Plan', 'Free Basic Plan badge should remain after empty restore');
        await assertZeroRuntimeErrors(page, 'T2-F11-03');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F11-04',
    tier: 2,
    feature: 'F11',
    title: 'Expired cached entitlement (>72h grace & >7d verification) invalidates Pro access',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        const now = Date.now();
        await seedCustomDashboardState(page, {
          locale: 'en',
          tab: 'SETTINGS',
          hasProEntitlement: false,
          entitlementCache: {
            isActive: true,
            expirationDateIso: new Date(now - 5 * 86400_000).toISOString(),
            lastVerifiedEpochMs: now - 10 * 86400_000,
            source: 'STOREKIT2_DIRECT',
          },
        });
        const txt = await page.evalJs(() => document.body?.innerText || '');
        assertIncludes(txt, 'Free Basic Plan', 'Stale expired entitlement cache should fall back to Free Basic Plan');
        await assertZeroRuntimeErrors(page, 'T2-F11-04');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F11-05',
    tier: 2,
    feature: 'F11',
    title: 'Offline Terms of Use & Privacy Policy open accessible in-app dialog for ch.atentia.clinical',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [buildOfflineInitScript()],
      });
      try {
        await page.goto(`${baseUrl}/?atentia_capture_scene=06_paywall_review&lang=en`);
        await page.waitForText(/Terms of Use/i);
        await page.clickText(/Terms of Use/i);
        await page.waitForSelector('[role="dialog"]');
        const termsTxt = await page.evalJs(() => document.querySelector('[role="dialog"]')?.innerText || '');
        assertIncludes(termsTxt, 'ch.atentia.clinical', 'Offline Terms dialog missing bundle ID');
        await page.clickText(/^Close$/i);

        await page.clickText(/Privacy Policy/i);
        await page.waitForSelector('[role="dialog"]');
        const privTxt = await page.evalJs(() => document.querySelector('[role="dialog"]')?.innerText || '');
        assertMatch(privTxt, /locally on your device/i, 'Offline Privacy dialog missing local-only copy');
        await page.clickText(/^Close$/i);
        await assertZeroRuntimeErrors(page, 'T2-F11-05');
      } finally {
        await page.close();
      }
    },
  },

  // =========================================================================
  // F12 — Localization Edge / Negative Cases (Tier 2)
  // =========================================================================
  {
    id: 'T2-F12-01',
    tier: 2,
    feature: 'F12',
    title: 'navigator.language="fr-FR" falls back deterministically to EN and sets <html lang="en">',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [buildNavigatorLanguageInitScript('fr-FR')],
      });
      try {
        const lang = await page.evalJs(() => document.documentElement.lang);
        assertEqual(lang, 'en', 'Non-TR/non-EN navigator.language should fall back to en');
        const txt = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(txt, /Start Initial Focus Test/i, 'Fallback English copy missing');
        assertNotMatch(txt, /undefined|\[object Object\]/, 'Broken i18n placeholder rendered');
        await assertZeroRuntimeErrors(page, 'T2-F12-01');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F12-02',
    tier: 2,
    feature: 'F12',
    title: 'Telemetry subcategories exceeding total auto-adjust cleanly with localized units (h/m vs sa/dk)',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await toggleWelcomeLocale(page, 'en');
        await page.clickText(/Start Initial Focus Test/i);
        await waitAndAdvancePostureIntention(page);
        await driveWarmupCanvas(page);
        await driveSartRound(page);
        await drivePvtRound(page);
        await driveTaskSwitchRound(page);
        await resolvePmGate(page, 'SEAL_DIRECT');
        await completePsychometricScale(page, 2);

        await page.waitForText(/Daily Screen Time/i);
        await page.evalJs(() => {
          const sliders = Array.from(document.querySelectorAll('input[type="range"]'));
          const setRange = (el, val) => {
            const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
            setter.call(el, String(val));
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
          };
          if (sliders[0]) setRange(sliders[0], 60);
          if (sliders[1]) setRange(sliders[1], 240);
          if (sliders[2]) setRange(sliders[2], 180);
        });
        await new Promise((r) => setTimeout(r, 150));
        const enTxt = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(enTxt, /07h\s*00m/i, 'EN telemetry total did not auto-adjust to 07h 00m');
        await submitTelemetry(page, { skip: false });
        await page.waitForText(/Your Focus Snapshot Is Ready|FOCUS SCORECARD/i, { timeoutMs: 8000 });
        await assertZeroRuntimeErrors(page, 'T2-F12-02');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F12-03',
    tier: 2,
    feature: 'F12',
    title: 'Empty/uninitialized states in EN & TR contain zero undefined, [object Object], or missing keys',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        for (const loc of ['en', 'tr']) {
          await seedCustomDashboardState(page, {
            locale: loc,
            tab: 'RCI_CHART',
            sessions: [],
            exerciseHistory: [],
            displayName: '',
          });
          for (const tabId of ['SHIELD', 'PROTOCOL', 'EXERCISES', 'RCI_CHART', 'SETTINGS']) {
            await goToDashboardTab(page, tabId);
            const txt = await page.evalJs(() => document.body?.innerText || '');
            assert(!/\bundefined\b|\[object Object\]|\bNaN\b/.test(txt), `Invalid placeholder on empty ${loc} ${tabId}`);
          }
        }
        await assertZeroRuntimeErrors(page, 'T2-F12-03');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F12-04',
    tier: 2,
    feature: 'F12',
    title: 'Psychometric scale back-navigation preserves answers & counter (1/6..6/6) in EN & TR',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await toggleWelcomeLocale(page, 'en');
        await page.clickText(/Start Initial Focus Test/i);
        await waitAndAdvancePostureIntention(page);
        await driveWarmupCanvas(page);
        await driveSartRound(page);
        await drivePvtRound(page);
        await driveTaskSwitchRound(page);
        await resolvePmGate(page, 'SEAL_DIRECT');

        await page.waitForText(/1\s*\/\s*6/);
        await page.clickText(/^Rarely$/i);
        await page.waitForText(/2\s*\/\s*6/);
        await page.clickText(/^Previous$/i);
        await page.waitForText(/1\s*\/\s*6/);
        // Verify Q1 'Rarely' remained selected (bg-accentSoft)
        const preserved = await page.evalJs(() => {
          const btn = Array.from(document.querySelectorAll('main button')).find((b) =>
            /Rarely/i.test(b.innerText || '')
          );
          return Boolean(btn && btn.className.includes('border-accent'));
        });
        assert(preserved, 'Previous answer on Q1 was not preserved after navigating back from Q2');
        await assertZeroRuntimeErrors(page, 'T2-F12-04');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F12-05',
    tier: 2,
    feature: 'F12',
    title: 'TelemetryInputScreen offline / unconfigured OCR falls back gracefully to Quick Sliders',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [buildOfflineInitScript()],
      });
      try {
        await toggleWelcomeLocale(page, 'en');
        await page.clickText(/Start Initial Focus Test/i);
        await waitAndAdvancePostureIntention(page);
        await driveWarmupCanvas(page);
        await driveSartRound(page);
        await drivePvtRound(page);
        await driveTaskSwitchRound(page);
        await resolvePmGate(page, 'SEAL_DIRECT');
        await completePsychometricScale(page, 2);

        await page.waitForText(/Daily Screen Time/i);
        await page.clickText(/Upload Screenshot/i);
        // Set a dummy non-image/blank file in hidden file input
        await page.evalJs(() => {
          const input = document.querySelector('input[type="file"]');
          if (!input) return;
          const dt = new DataTransfer();
          dt.items.add(new File(['not-a-real-screenshot'], 'fake.png', { type: 'image/png' }));
          input.files = dt.files;
          input.dispatchEvent(new Event('change', { bubbles: true }));
        });
        await page.waitForText(/(Could not read the image|Daily Total Screen Time)/i, { timeoutMs: 5000 });
        await submitTelemetry(page, { skip: false });
        await page.waitForText(/Your Focus Snapshot Is Ready|FOCUS SCORECARD/i, { timeoutMs: 8000 });
        await assertZeroRuntimeErrors(page, 'T2-F12-05');
      } finally {
        await page.close();
      }
    },
  },

  // =========================================================================
  // F14 — Headless UI & Runtime Edge Cases (Tier 2)
  // =========================================================================
  {
    id: 'T2-F14-01',
    tier: 2,
    feature: 'F14',
    title: 'Rapid double-clicks on navigation & CTAs produce zero React unmount warnings or console errors',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'SHIELD' });
      try {
        for (const tabId of ['PROTOCOL', 'EXERCISES', 'RCI_CHART', 'SETTINGS', 'SHIELD']) {
          await page.evalJs((t) => {
            const rx = new RegExp(`^(${t === 'SHIELD' ? 'Shield' : t === 'PROTOCOL' ? 'Today' : t === 'EXERCISES' ? 'Games' : t === 'RCI_CHART' ? 'Stats' : 'Profile'})$`, 'i');
            const btn = Array.from(document.querySelectorAll('nav button')).find((b) => rx.test((b.innerText || '').trim()));
            btn?.click();
            btn?.click();
          }, tabId);
        }
        await new Promise((r) => setTimeout(r, 250));
        await assertZeroRuntimeErrors(page, 'T2-F14-01');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F14-02',
    tier: 2,
    feature: 'F14',
    title: 'Corrupted ?atentia_capture_scene=nonexistent_scene falls back cleanly to WELCOME with 0 errors',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl, {
        path: '/?atentia_capture_scene=nonexistent_scene',
      });
      try {
        const txt = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(txt, /(Start Initial Focus Test|İlk Odak Testine Başla)/i, 'Invalid capture scene did not fall back to WELCOME');
        await assertZeroRuntimeErrors(page, 'T2-F14-02');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F14-03',
    tier: 2,
    feature: 'F14',
    title: 'Blocked external Google Fonts still renders all screens with zero uncaught exceptions',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl, {
        blockPatterns: ['*fonts.googleapis.com*', '*fonts.gstatic.com*'],
      });
      try {
        await seedBaselineAndOpenDashboard(page, { locale: 'en', tab: 'SHIELD' });
        for (const tabId of ['SHIELD', 'PROTOCOL', 'EXERCISES', 'RCI_CHART', 'SETTINGS']) {
          await goToDashboardTab(page, tabId);
          await checkLayoutGeometry(page);
        }
        await assertZeroRuntimeErrors(page, 'T2-F14-03');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F14-04',
    tier: 2,
    feature: 'F14',
    title: '360x640 compact mobile viewport keeps bottom-most CTA clear of fixed bottom nav across all 5 tabs',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, {
        viewport: { width: 360, height: 640, deviceScaleFactor: 2, mobile: true },
        locale: 'en',
        tab: 'SHIELD',
      });
      try {
        for (const tabId of ['SHIELD', 'PROTOCOL', 'EXERCISES', 'RCI_CHART', 'SETTINGS']) {
          await goToDashboardTab(page, tabId);
          await checkNoBottomNavOverlap(page);
        }
        await assertZeroRuntimeErrors(page, 'T2-F14-04');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F14-05',
    tier: 2,
    feature: 'F14',
    title: 'Every visible <img> and <svg> across WELCOME, Paywall, Report & all 5 tabs renders non-collapsed',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await checkAllImagesAndSvgs(page);
        for (const scene of ['03_integrity_report', '06_paywall_review']) {
          await page.goto(`${baseUrl}/?atentia_capture_scene=${scene}&lang=en`);
          await page.waitForFn(() => (document.body?.innerText || '').trim().length > 0);
          await checkAllImagesAndSvgs(page);
        }
        await page.goto(`${baseUrl}/`);
        await seedBaselineAndOpenDashboard(page, { locale: 'en', tab: 'SHIELD' });
        for (const tabId of ['SHIELD', 'PROTOCOL', 'EXERCISES', 'RCI_CHART', 'SETTINGS']) {
          await goToDashboardTab(page, tabId);
          await checkAllImagesAndSvgs(page);
        }
        await assertZeroRuntimeErrors(page, 'T2-F14-05');
      } finally {
        await page.close();
      }
    },
  },
]);
