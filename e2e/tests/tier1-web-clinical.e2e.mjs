import { parsePngMetadata } from '../lib/fsAssertions.mjs';
import {
  assertZeroOpalOrGamificationInDom,
  assertZeroRuntimeErrors,
  buildAtentiaShieldInitScript,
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
  driveCompleteBatteryToPaywall,
  drivePvtRound,
  driveSartRound,
  driveTaskSwitchRound,
  driveWarmupCanvas,
  openDashboardFresh,
  parseCssColorToRgb,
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
  // F3 — JS-to-Native Shield Bridge & FocusShieldStore (Tier 1)
  // =========================================================================
  {
    id: 'T1-F03-01',
    tier: 1,
    feature: 'F3',
    title: 'Focus Shield web fallback capabilities & distracting apps catalog render cleanly',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'SHIELD' });
      try {
        const text = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(text, /Instagram/i, 'Shield tab missing Instagram option');
        assertMatch(text, /TikTok/i, 'Shield tab missing TikTok option');

        // Verify FocusShield store key or web fallback status is rendered cleanly without Opal branding
        const hasFocusShieldState = await page.evalJs(() => {
          return (
            Boolean(localStorage.getItem('atentia_focus_shield_v1')) ||
            Boolean(localStorage.getItem('CapacitorStorage.atentia_focus_shield_v1')) ||
            /Focus Shield|App Shield|OS-level app blocking/i.test(document.body?.innerText || '')
          );
        });
        assert(hasFocusShieldState, 'Shield tab is not wired to FocusShieldStore / FocusShieldHub (still using legacy Opal store)');
        await assertZeroRuntimeErrors(page, 'T1-F03-01');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F03-02',
    tier: 1,
    feature: 'F3',
    title: 'Focus Shield session start persists FocusSessionRecord & selectedAppIds in Preferences + localStorage',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'SHIELD' });
      try {
        await page.clickText(/^45\s*m$/i).catch(() => page.clickText(/45m/i));
        await page.clickText(/(Start Focus Shield|Odak Kalkanını Başlat|Start Focus Block|Start Shield|Activate Shield)/i);
        await new Promise((r) => setTimeout(r, 300));

        const keys = await readStorageKeysSnapshot(page);
        const rawShield = keys['atentia_focus_shield_v1'] || keys['CapacitorStorage.atentia_focus_shield_v1'];
        assert(rawShield, 'FocusShieldStore key atentia_focus_shield_v1 missing in localStorage/Preferences after starting block');
        const parsed = JSON.parse(rawShield);
        assert(parsed.activeSession, 'FocusShieldStore activeSession not persisted');
        assertEqual(parsed.activeSession.plannedMin, 45, 'Persisted activeSession.plannedMin mismatch');
        assert(Array.isArray(parsed.selectedAppIds) && parsed.selectedAppIds.length >= 1, 'selectedAppIds empty');
        assert(Boolean(keys['CapacitorStorage.atentia_focus_shield_v1']), 'Preferences storage missing atentia_focus_shield_v1');
        await assertZeroRuntimeErrors(page, 'T1-F03-02');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F03-03',
    tier: 1,
    feature: 'F3',
    title: 'Active Focus Shield session & selectedAppIds restore across page.reload()',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'SHIELD' });
      try {
        await page.clickText(/(Start Focus Shield|Odak Kalkanını Başlat|Start Focus Block|Start Shield|Activate Shield)/i);
        await new Promise((r) => setTimeout(r, 250));
        await page.reload();
        await page.waitForFn(() => (document.body?.innerText || '').trim().length > 0);
        await page.clickText(/(Return to Shield|Kalkan & Günlük|Open Daily Focus Arena|Odak Arenasını Aç)/i);
        await page.waitForSelector('nav');
        await goToDashboardTab(page, 'SHIELD');

        const keys = await readStorageKeysSnapshot(page);
        const rawShield = keys['atentia_focus_shield_v1'] || keys['CapacitorStorage.atentia_focus_shield_v1'];
        assert(rawShield, 'FocusShieldStore missing after reload');
        const parsed = JSON.parse(rawShield);
        assert(parsed.activeSession && parsed.activeSession.status === 'active', 'Active Focus Shield session did not persist across reload');
        const bodyText = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(bodyText, /\d{2}:\d{2}/, 'Live countdown clock not rendered after reload');
        await assertZeroRuntimeErrors(page, 'T1-F03-03');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F03-04',
    tier: 1,
    feature: 'F3',
    title: 'Stopping Focus Shield session early records real verifiedFocusSeconds without +15m inflation',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'SHIELD' });
      try {
        await page.clickText(/(Start Focus Shield|Odak Kalkanını Başlat|Start Focus Block|Start Shield|Activate Shield)/i);
        await new Promise((r) => setTimeout(r, 1200));

        // Stop session via early end / stop button or intercept modal
        const stoppedDirect = await page
          .clickText(/(Stop Focus|End Focus|End Session|Stop Block)/i)
          .then(() => true)
          .catch(() => false);
        if (!stoppedDirect) {
          await page.clickText(/(Intercept|Test Shield|Preview Shield)/i);
          await page.clickText(/Request 5-Min Pause/i);
          await page.waitForText(/End Focus Block Early/i, { timeoutMs: 12_500 });
          await page.clickText(/End Focus Block Early/i);
        }

        await new Promise((r) => setTimeout(r, 250));
        const keys = await readStorageKeysSnapshot(page);
        const rawShield = keys['atentia_focus_shield_v1'] || keys['CapacitorStorage.atentia_focus_shield_v1'];
        assert(rawShield, 'FocusShieldStore missing after stopping block');
        const parsed = JSON.parse(rawShield);
        assertEqual(parsed.activeSession, null, 'activeSession should be null after stopping');
        assertGreaterThan(parsed.sessions?.length ?? 0, 0, 'Completed/cancelled session record missing');
        const last = parsed.sessions[0];
        assert(last.verifiedFocusSeconds < 30, `Expected real elapsed verifiedFocusSeconds < 30s, got ${last.verifiedFocusSeconds}`);
        await assertZeroRuntimeErrors(page, 'T1-F03-04');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F03-05',
    tier: 1,
    feature: 'F3',
    title: 'wipeAllUserData() clears FocusShieldStore from Preferences & localStorage plus IndexedDB',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'SHIELD' });
      try {
        await seedCustomDashboardState(page, {
          locale: 'en',
          tab: 'SETTINGS',
          focusShieldState: {
            version: 1,
            selectedAppIds: ['INSTAGRAM'],
            selectedDurationMin: 25,
            strictMode: false,
            selectedSoundscape: 'OFF',
            schedules: [],
            activeSession: null,
            sessions: [],
            updatedAtMs: Date.now(),
          },
        });
        await page.clickText(/Reset All My Data|Erase/i);
        await page.waitForSelector('[role="dialog"]');
        await page.clickText(/Yes, Delete Everything|Delete All/i);
        await page.waitForText(/(Start Initial Focus Test|75s Focus)/i, { timeoutMs: 6000 });

        const keys = await readStorageKeysSnapshot(page);
        const remainingAtentiaKeys = Object.keys(keys).filter((k) =>
          /atentia_|opal/i.test(k)
        );
        assertEqual(
          remainingAtentiaKeys.length,
          0,
          `Storage keys survived wipeAllUserData(): ${remainingAtentiaKeys.join(', ')}`
        );

        const counts = await readIndexedDbCounts(page);
        for (const [store, cnt] of Object.entries(counts)) {
          if (store === 'userProfile') {
            // App recreates fresh primary_user on WELCOME reload/reinit; sessions/trials/protocolDays must be 0
            continue;
          }
          assertEqual(cnt, 0, `IndexedDB store ${store} not cleared (count=${cnt})`);
        }
        await assertZeroRuntimeErrors(page, 'T1-F03-05');
      } finally {
        await page.close();
      }
    },
  },

  // =========================================================================
  // F4 — Original Clinical Visual Identity (Tier 1)
  // =========================================================================
  {
    id: 'T1-F04-01',
    tier: 1,
    feature: 'F4',
    title: 'Clinical Light mode tokens resolve alabaster #F4F7FB, #FFFFFF, #2563EB, #0D9488/#047857',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        const themeAttr = await page.evalJs(() => document.documentElement.getAttribute('data-theme') || 'light');
        assertEqual(themeAttr, 'light', 'Default theme should be light');
        const tokens = await page.getComputedStyles(':root', [
          '--bg-primary',
          '--bg-card',
          '--accent-primary',
          '--signal-optimal',
        ]);
        assertEqual(tokens['--bg-primary'].toUpperCase(), '#F4F7FB', '--bg-primary light token mismatch');
        assertEqual(tokens['--bg-card'].toUpperCase(), '#FFFFFF', '--bg-card light token mismatch');
        assertEqual(tokens['--accent-primary'].toUpperCase(), '#2563EB', '--accent-primary light token mismatch');
        assert(
          ['#0D9488', '#047857', '#0F766E'].includes(tokens['--signal-optimal'].toUpperCase()),
          `--signal-optimal unexpected: ${tokens['--signal-optimal']}`
        );

        const bodyBg = await page.getComputedStyles('body', ['background-color']);
        const rgb = parseCssColorToRgb(bodyBg['background-color']);
        assert(rgb && rgb.r === 244 && rgb.g === 247 && rgb.b === 251, `Body light bg mismatch: ${bodyBg['background-color']}`);
        await assertZeroRuntimeErrors(page, 'T1-F04-01');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F04-02',
    tier: 1,
    feature: 'F4',
    title: 'Clinical Dark mode persists across reload (#0B1220 / #131D31) with >=4.5:1 contrast',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'SETTINGS' });
      try {
        await page.clickText(/(Clinical Dark|Dark Mode|Obsidian Night)/i);
        await page.waitForFn(() => document.documentElement.getAttribute('data-theme') === 'dark');
        await page.reload();
        await page.waitForFn(() => document.documentElement.getAttribute('data-theme') === 'dark');

        const tokens = await page.getComputedStyles(':root', ['--bg-primary', '--bg-card']);
        assertEqual(tokens['--bg-primary'].toUpperCase(), '#0B1220', 'Dark --bg-primary mismatch');
        assertEqual(tokens['--bg-card'].toUpperCase(), '#131D31', 'Dark --bg-card mismatch');
        const contrastIssues = await checkWcagContrastOnVisibleText(page, 4.5);
        assertEqual(contrastIssues.length, 0, `Dark mode contrast failures: ${JSON.stringify(contrastIssues)}`);
        await assertZeroRuntimeErrors(page, 'T1-F04-02');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F04-03',
    tier: 1,
    feature: 'F4',
    title: 'Zero .opal-obsidian-card or .opal-cta classes across Welcome, Paywall, Report & all 5 Dashboard tabs',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        // Check WELCOME
        await assertZeroOpalOrGamificationInDom(page);

        // Check Paywall & Report scenes
        for (const scene of ['03_integrity_report', '06_paywall_review']) {
          await page.goto(`${baseUrl}/?atentia_capture_scene=${scene}&lang=en`);
          await page.waitForFn(() => (document.body?.innerText || '').trim().length > 0);
          const opalClassCount = await page.evalJs(
            () => document.querySelectorAll('.opal-obsidian-card, .opal-cta').length
          );
          assertEqual(opalClassCount, 0, `Scene ${scene} still uses .opal-obsidian-card / .opal-cta`);
        }

        // Check all 5 dashboard tabs
        await page.goto(`${baseUrl}/`);
        await seedBaselineAndOpenDashboard(page, { locale: 'en', tab: 'SHIELD' });
        for (const tabId of ['SHIELD', 'PROTOCOL', 'EXERCISES', 'RCI_CHART', 'SETTINGS']) {
          await goToDashboardTab(page, tabId);
          const opalCount = await page.evalJs(
            () => document.querySelectorAll('.opal-obsidian-card, .opal-cta').length
          );
          assertEqual(opalCount, 0, `Dashboard tab ${tabId} still uses .opal-obsidian-card / .opal-cta`);
        }
        await assertZeroRuntimeErrors(page, 'T1-F04-03');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F04-04',
    tier: 1,
    feature: 'F4',
    title: 'INTEGRITY_REPORT exports valid 1080x1920 clinical Lab Slip PNG',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [
          `(() => {
            window.__CAPTURED_DOWNLOADS__ = [];
            if (typeof navigator !== 'undefined') {
              navigator.canShare = () => false;
            }
            const origClick = HTMLAnchorElement.prototype.click;
            HTMLAnchorElement.prototype.click = function () {
              if (this.href && this.href.startsWith('data:image/png')) {
                window.__CAPTURED_DOWNLOADS__.push({ download: this.download, href: this.href });
              }
              return origClick.apply(this, arguments);
            };
          })();`,
        ],
      });
      try {
        await page.goto(`${baseUrl}/?atentia_capture_scene=03_integrity_report&lang=en`);
        await page.waitForText(/Share Card/i);
        await page.clickText(/Share Card/i);
        await page.waitForFn(() => (window.__CAPTURED_DOWNLOADS__ || []).length > 0, [], { timeoutMs: 5000 });
        const dl = await page.evalJs(() => window.__CAPTURED_DOWNLOADS__[0]);
        assert(dl && dl.href.startsWith('data:image/png;base64,'), 'Exported Lab Slip is not a PNG data URL');

        const b64 = dl.href.slice('data:image/png;base64,'.length);
        const tmpFile = path.join(os.tmpdir(), `atentia-slip-${Date.now()}.png`);
        fs.writeFileSync(tmpFile, Buffer.from(b64, 'base64'));
        try {
          const meta = parsePngMetadata(tmpFile, { samplePixels: true });
          assertEqual(meta.width, 1080, 'Lab slip PNG width must be 1080');
          assertEqual(meta.height, 1920, 'Lab slip PNG height must be 1920');
          assertGreaterThan(meta.paletteSample?.lightSurfaceRatio ?? 0, 0.5, 'Lab slip should use clinical light alabaster paper background');
        } finally {
          fs.rmSync(tmpFile, { force: true });
        }
        await assertZeroRuntimeErrors(page, 'T1-F04-04');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F04-05',
    tier: 1,
    feature: 'F4',
    title: 'Mobile 390x844 & desktop 1280x800 viewports have zero horizontal overflow or bottom nav overlap',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, {
        viewport: { width: 390, height: 844, deviceScaleFactor: 2, mobile: true },
        locale: 'en',
        tab: 'SHIELD',
      });
      try {
        for (const vp of [
          { width: 390, height: 844 },
          { width: 1280, height: 800 },
        ]) {
          await page.setViewport(vp.width, vp.height);
          for (const tabId of ['SHIELD', 'PROTOCOL', 'EXERCISES', 'RCI_CHART', 'SETTINGS']) {
            await goToDashboardTab(page, tabId);
            await checkLayoutGeometry(page);
            await checkNoBottomNavOverlap(page);
          }
        }
        await assertZeroRuntimeErrors(page, 'T1-F04-05');
      } finally {
        await page.close();
      }
    },
  },

  // =========================================================================
  // F6 — Complete Gamification Removal (Tier 1)
  // =========================================================================
  {
    id: 'T1-F06-01',
    tier: 1,
    feature: 'F6',
    title: 'Today (PROTOCOL) tab displays zero XP, Sv., Level, Rank, Day Streak, flame, or gem markers (EN & TR)',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'PROTOCOL' });
      try {
        await assertZeroOpalOrGamificationInDom(page);
        await goToDashboardTab(page, 'SETTINGS');
        await page.clickText(/Türkçe/i);
        await goToDashboardTab(page, 'PROTOCOL');
        await assertZeroOpalOrGamificationInDom(page);
        await assertZeroRuntimeErrors(page, 'T1-F06-01');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F06-02',
    tier: 1,
    feature: 'F6',
    title: 'Shield tab displays zero Crystal Vault, Odak Kristalleri, gems, Opal, or +40 XP (EN & TR)',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'SHIELD' });
      try {
        await assertZeroOpalOrGamificationInDom(page);
        await goToDashboardTab(page, 'SETTINGS');
        await page.clickText(/Türkçe/i);
        await goToDashboardTab(page, 'SHIELD');
        await assertZeroOpalOrGamificationInDom(page);
        await assertZeroRuntimeErrors(page, 'T1-F06-02');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F06-03',
    tier: 1,
    feature: 'F6',
    title: 'Training gameplay HUD & completion summary show zero +XP, zero Level-Up ranks, and zero gems',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'EXERCISES' });
      try {
        await page.evalJs(() => {
          const cards = Array.from(document.querySelectorAll('div.app-card, div.clinical-card'));
          const card = cards.find((c) => (c.innerText || '').includes('Path Finder'));
          card?.querySelector('button')?.click();
        });
        await playWaveGameToCompletion(page, 'PATH_FINDER');
        await assertZeroOpalOrGamificationInDom(page);
        await page.clickText(/Save & Continue|Kaydet ve Devam Et/i);
        await page.waitForSelector('nav');
        await goToDashboardTab(page, 'SETTINGS');
        await assertZeroOpalOrGamificationInDom(page);
        await assertZeroRuntimeErrors(page, 'T1-F06-03');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F06-04',
    tier: 1,
    feature: 'F6',
    title: 'Profile (SETTINGS) tab displays scientific metrics instead of Streak, Rank, and Total XP',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'SETTINGS' });
      try {
        await assertZeroOpalOrGamificationInDom(page);
        const text = await page.evalJs(() => document.body?.innerText || '');
        assertNotMatch(text, /\bTotal XP\b|\bToplam XP\b|\bStreak\b|\bAktif Seri\b|\bRank\b|\bÜnvan\b/i, 'Profile still displays Streak/Rank/Total XP strip');
        await assertZeroRuntimeErrors(page, 'T1-F06-04');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F06-05',
    tier: 1,
    feature: 'F6',
    title: 'Focus Shield pause, resume & end session logs real duration with zero +15m or +40 XP & gem CTA',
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
        assertNotMatch(body, /\+40\s*XP|\+15\s*min\s*saved|\+15m|💎/i, 'Focus Shield completion showed gamified XP/gem/+15m');
        const keys = await readStorageKeysSnapshot(page);
        const raw = keys['atentia_focus_shield_v1'] || keys['CapacitorStorage.atentia_focus_shield_v1'];
        const st = raw ? JSON.parse(raw) : null;
        assert(st && st.activeSession === null, 'Active Focus Shield session should be null after End Session');
        assertGreaterThan(st?.sessions?.length ?? 0, 0, 'Completed/cancelled session record missing');
        assert(
          st.sessions[0].verifiedFocusSeconds >= 1 && st.sessions[0].verifiedFocusSeconds < 30,
          `Expected real verifiedFocusSeconds in [1,30), got ${st.sessions[0].verifiedFocusSeconds}`
        );
        await assertZeroRuntimeErrors(page, 'T1-F06-05');
      } finally {
        await page.close();
      }
    },
  },

  // =========================================================================
  // F7 — Scientific & Longitudinal Metrics (Tier 1)
  // =========================================================================
  {
    id: 'T1-F07-01',
    tier: 1,
    feature: 'F7',
    title: 'Real persisted Focus Shield duration displays accurately across Shield & Today tabs after reload',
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
            iosSelection: { selectionToken: null, selectionCount: 0, selectedApps: [] },
            selectedDurationMin: 20,
            strictMode: false,
            selectedSoundscape: 'OFF',
            schedules: [],
            activeSession: null,
            sessions: [
              {
                sessionId: 'ses-focus-real-1',
                startTimestampMs: now - 1200_000,
                plannedEndTimestampMs: now - 10_000,
                endTimestampMs: now - 10_000,
                plannedMin: 20,
                verifiedFocusSeconds: 1190,
                pausedAccumulatedMs: 0,
                pauseStartedAtMs: null,
                pausedUntilMs: null,
                strictMode: false,
                blockedAppIds: ['INSTAGRAM'],
                soundscapeId: 'OFF',
                osEnforced: false,
                blockedAttemptCount: 2,
                lastBlockedTimestampMs: now - 60_000,
                status: 'completed',
              },
            ],
            updatedAtMs: now,
          },
        });
        const shieldTxt = await page.evalJs(() => document.body?.innerText || '');
        assertNotMatch(shieldTxt, /\+1h 24m|\+15 min saved/i, 'Shield tab shows fabricated +1h 24m / +15m');
        assertMatch(shieldTxt, /19m|20m|1,190|1190/i, 'Shield tab does not reflect persisted ~20m/1190s verified focus time');
        await goToDashboardTab(page, 'PROTOCOL');
        const todayTxt = await page.evalJs(() => document.body?.innerText || '');
        assertNotMatch(todayTxt, /\+1h 24m/i, 'Today tab shows fabricated +1h 24m');
        await assertZeroRuntimeErrors(page, 'T1-F07-01');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F07-02',
    tier: 1,
    feature: 'F7',
    title: 'Stats tab displays real CII, real median RT, and real workout count (zero 620 / 284ms / 82+ fabrication)',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        const now = Date.now();
        await seedCustomDashboardState(page, {
          locale: 'en',
          tab: 'RCI_CHART',
          sessions: [
            {
              sessionId: 'real-ses-1',
              createdAtEpochMs: now - 1000,
              createdAtIso: new Date(now).toISOString(),
              weekIndex: 0,
              retestIndex: 0,
              ageBracket: '25-34',
              compositeCii: 74,
              primaryWeakAxis: 'VIGILANCE_STABILITY',
              telemetrySkipped: true,
              psychometricResponses: { Q1_CFQ: 1, Q2_MAAS: 1, Q3_MMI: 1, Q4_ASRS: 1, Q5_DISC: 1, Q6_RES: 1 },
              report: {
                sessionId: 'real-ses-1',
                referenceCode: 'ATN-R1',
                createdAtIso: new Date(now).toISOString(),
                ageBracket: '25-34',
                compositeCii: 74,
                agePercentile: 71,
                clinicalBand: 'MILD_FRICTION_LOSS',
                primaryWeakAxis: 'VIGILANCE_STABILITY',
                axes: {
                  inhib: { key: 'IMPULSE_INHIBITION', objectiveScore: 72, psychometricScore: 70, finalScore: 71, isDeviated: false },
                  vigil: { key: 'VIGILANCE_STABILITY', objectiveScore: 68, psychometricScore: 66, finalScore: 67, isDeviated: false },
                  switchAxis: { key: 'COGNITIVE_FLEXIBILITY', objectiveScore: 76, psychometricScore: 74, finalScore: 75, isDeviated: false },
                  memory: { key: 'INTENTION_WORKING_MEMORY', objectiveScore: 80, psychometricScore: 78, finalScore: 79, isDeviated: false },
                },
                sart: { goTrials: 22, noGoTrials: 3, commissions: 0, omissions: 0, commissionRate: 0, meanGoRtMs: 340, medianGoRtMs: 335, postErrorSlowingMs: 0, pesStatus: 'OPTIMAL_NO_ERROR' },
                pvt: { totalTrials: 8, validCount: 8, falseStarts: 0, lapsesCount: 0, medianRtMs: 317, meanRtMs: 320, fastest10PctMs: 270, slowest10PctMs: 360 },
                taskSwitch: { totalTrials: 24, repeatCount: 12, switchCount: 12, repeatMeanRtMs: 500, switchMeanRtMs: 580, netSwitchCostMs: 80, accuracyPercent: 95 },
                prospectiveMemory: { status: 'PASS_DIRECT', encodingDurationMs: 2200, decisionLatencyMs: 800 },
                exGaussian: { meanMs: 340, sdMs: 45, skewness: 0.3, muMs: 300, sigmaMs: 32, tauMomMs: 38, ips85_15Ms: 75, tauEffectiveMs: 38, usedWprFallback: false, validCount: 22, cov: 0.13 },
                ezDiffusion: { driftRateV: 0.28, boundarySeparationA: 0.12, nonDecisionTimeTerSec: 0.2, adjustedAccuracyPc: 0.95, rawAccuracyPc: 0.95, trialCount: 24 },
                psychometrics: { inhib: 70, vigil: 66, switchAxis: 74, memory: 78 },
                telemetry: null,
                telemetryInput: null,
                displayRefreshHz: 60,
                rawMedianRtMs: 317,
                rci: null,
              },
            },
          ],
          exerciseHistory: [
            {
              id: 'ex-1',
              dayNumber: 1,
              exerciseType: 'SCHULTE_GRID',
              durationSec: 45,
              primaryScorePercent: 91,
              metrics: { scorePoints: 420 },
              completedAtEpochMs: now - 500,
            },
          ],
        });
        const txt = await page.evalJs(() => document.body?.innerText || '');
        assertIncludes(txt, '317', 'Stats missing real rawMedianRtMs 317ms');
        assertIncludes(txt, '74', 'Stats missing real compositeCii 74');
        assertNotIncludes(txt, '284ms', 'Stats should never fabricate 284ms');
        assertNotIncludes(txt, '620', 'Stats should never fabricate 620');
        assertNotIncludes(txt, '82+', 'Stats should never fabricate 82+');
        await assertZeroRuntimeErrors(page, 'T1-F07-02');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F07-03',
    tier: 1,
    feature: 'F7',
    title: 'Completing daily workout updates IndexedDB protocolDays Day 1 & exerciseSessions across reload',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'PROTOCOL' });
      try {
        // Launch slot 0 or PathFinder via Today tab
        await page.evalJs(() => {
          const btn = Array.from(document.querySelectorAll('section button')).find((b) =>
            /^(Play|Başla)$/i.test((b.innerText || '').trim())
          );
          btn?.click();
        });
        const modalVisible = await page.evalJs(() =>
          /(Got It, Play Now|Got It, Start Training|Anladım, Başlat)/i.test(document.body?.innerText || '')
        );
        assert(modalVisible, 'Daily workout slot 1 did not launch game modal');

        // Check which game launched and complete if wave-based, or swap to wave-based if 45s
        const gameTitle = await page.evalJs(() => document.querySelector('h1')?.innerText || '');
        if (/Path Finder/i.test(gameTitle)) {
          await playWaveGameToCompletion(page, 'PATH_FINDER');
        } else if (/Vault Code/i.test(gameTitle)) {
          await playWaveGameToCompletion(page, 'DIGIT_SPAN');
        } else if (/Memory Matrix/i.test(gameTitle)) {
          await playWaveGameToCompletion(page, 'MEMORY_MATRIX');
        } else if (/Sequence Trail/i.test(gameTitle)) {
          await playWaveGameToCompletion(page, 'SEQUENCE_TRAIL');
        } else if (/Peripheral Radar/i.test(gameTitle)) {
          await playWaveGameToCompletion(page, 'PERIPHERAL_RADAR');
        } else {
          // Close & shuffle until slot 0 is a quick wave game or play slot 0
          await page.clickText(/^Exit$/i);
          for (let i = 0; i < 6; i++) {
            await page.clickText(/Shuffle/i);
            const firstTitle = await page.evalJs(() => document.body?.innerText || '');
            if (/Memory Matrix|Sequence Trail|Vault Code|Path Finder|Peripheral Radar/i.test(firstTitle)) {
              break;
            }
          }
          // Launch first matching wave game slot
          const launchedGame = await page.evalJs(() => {
            const rows = Array.from(document.querySelectorAll('div.rounded-2xl.border.bg-surface'));
            for (const row of rows) {
              const t = row.innerText || '';
              if (/Memory Matrix|Sequence Trail|Vault Code|Path Finder|Peripheral Radar/i.test(t)) {
                row.querySelector('button')?.click();
                return t;
              }
            }
            return null;
          });
          assert(launchedGame, 'Could not find wave-based game slot after shuffle');
          const id = /Path Finder/i.test(launchedGame)
            ? 'PATH_FINDER'
            : /Vault Code/i.test(launchedGame)
              ? 'DIGIT_SPAN'
              : /Memory Matrix/i.test(launchedGame)
                ? 'MEMORY_MATRIX'
                : /Sequence Trail/i.test(launchedGame)
                  ? 'SEQUENCE_TRAIL'
                  : 'PERIPHERAL_RADAR';
          await playWaveGameToCompletion(page, id);
        }

        await page.clickText(/Save & Continue/i);
        await page.waitForSelector('nav');
        await new Promise((r) => setTimeout(r, 250));
        const days = await readIndexedDbRecords(page, 'protocolDays');
        const exList = await readIndexedDbRecords(page, 'exerciseSessions');
        assertGreaterThan(exList.length, 0, 'exerciseSessions did not persist completed workout');
        const day1 = days.find((d) => d.dayNumber === 1);
        assert(day1 && day1.exerciseCompleted === true, 'protocolDays Day 1 exerciseCompleted was not updated to true');
        await assertZeroRuntimeErrors(page, 'T1-F07-03');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F07-04',
    tier: 1,
    feature: 'F7',
    title: 'Stats tab plots 2-session SVG trajectory polyline & displays RCI classification banner',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        const now = Date.now();
        const mkSes = (id, cii, rt, offset, idx, rci) => ({
          sessionId: id,
          createdAtEpochMs: now + offset,
          createdAtIso: new Date(now + offset).toISOString(),
          weekIndex: idx,
          retestIndex: idx,
          ageBracket: '25-34',
          compositeCii: cii,
          primaryWeakAxis: 'IMPULSE_INHIBITION',
          telemetrySkipped: true,
          psychometricResponses: { Q1_CFQ: 2, Q2_MAAS: 2, Q3_MMI: 2, Q4_ASRS: 2, Q5_DISC: 2, Q6_RES: 2 },
          report: {
            sessionId: id,
            referenceCode: `ATN-0${idx + 1}`,
            createdAtIso: new Date(now + offset).toISOString(),
            ageBracket: '25-34',
            compositeCii: cii,
            agePercentile: cii,
            clinicalBand: cii >= 75 ? 'HIGH_INTEGRITY' : 'MILD_FRICTION_LOSS',
            primaryWeakAxis: 'IMPULSE_INHIBITION',
            axes: {
              inhib: { key: 'IMPULSE_INHIBITION', objectiveScore: cii, psychometricScore: 64, finalScore: cii, isDeviated: false },
              vigil: { key: 'VIGILANCE_STABILITY', objectiveScore: cii, psychometricScore: 70, finalScore: cii, isDeviated: false },
              switchAxis: { key: 'COGNITIVE_FLEXIBILITY', objectiveScore: cii, psychometricScore: 68, finalScore: cii, isDeviated: false },
              memory: { key: 'INTENTION_WORKING_MEMORY', objectiveScore: cii, psychometricScore: 72, finalScore: cii, isDeviated: false },
            },
            sart: { goTrials: 22, noGoTrials: 3, commissions: 1, omissions: 0, commissionRate: 0.33, meanGoRtMs: 350, medianGoRtMs: 345, postErrorSlowingMs: 25, pesStatus: 'ADAPTIVE' },
            pvt: { totalTrials: 8, validCount: 8, falseStarts: 0, lapsesCount: 0, medianRtMs: rt, meanRtMs: rt, fastest10PctMs: rt - 30, slowest10PctMs: rt + 30 },
            taskSwitch: { totalTrials: 20, repeatCount: 10, switchCount: 10, repeatMeanRtMs: 500, switchMeanRtMs: 590, netSwitchCostMs: 90, accuracyPercent: 90 },
            prospectiveMemory: { status: 'PASS_DIRECT', encodingDurationMs: 2500, decisionLatencyMs: 900 },
            exGaussian: { meanMs: 350, sdMs: 50, skewness: 0.3, muMs: 300, sigmaMs: 32, tauMomMs: 40, ips85_15Ms: 80, tauEffectiveMs: 40, usedWprFallback: false, validCount: 20, cov: 0.14 },
            ezDiffusion: { driftRateV: 0.25, boundarySeparationA: 0.12, nonDecisionTimeTerSec: 0.2, adjustedAccuracyPc: 0.9, rawAccuracyPc: 0.9, trialCount: 20 },
            psychometrics: { inhib: 64, vigil: 70, switchAxis: 68, memory: 72 },
            telemetry: null,
            telemetryInput: null,
            displayRefreshHz: 60,
            rawMedianRtMs: rt,
            rci,
          },
        });

        await seedCustomDashboardState(page, {
          locale: 'en',
          tab: 'RCI_CHART',
          sessions: [
            mkSes('s1', 56, 330, -86400_000 * 7, 0, null),
            mkSes('s2', 78, 285, -1000, 1, {
              baselineCii: 56,
              currentCii: 78,
              practiceCorrectedDelta: 20.5,
              rciScore: 2.55,
              classification: 'RELIABLE_RECOVERY',
            }),
          ],
        });

        const chartInfo = await page.evalJs(() => {
          const svg = document.querySelector('svg[role="img"]');
          const polyline = svg?.querySelector('polyline');
          const circles = svg?.querySelectorAll('circle') || [];
          return {
            hasPolyline: Boolean(polyline),
            pointsAttr: polyline?.getAttribute('points') || '',
            circleCount: circles.length,
            bodyText: document.body?.innerText || '',
          };
        });
        assert(chartInfo.hasPolyline, '2-session SVG trajectory polyline missing');
        assertEqual(chartInfo.circleCount, 2, 'Expected 2 plotted CII points on trajectory SVG');
        assertMatch(chartInfo.bodyText, /statistically solid focus improvement|RELIABLE_RECOVERY/i, 'RCI classification banner missing');
        await assertZeroRuntimeErrors(page, 'T1-F07-04');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F07-05',
    tier: 1,
    feature: 'F7',
    title: 'Stats Recent Training Log displays localized training name & real persisted primaryScorePercent',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await seedCustomDashboardState(page, {
          locale: 'en',
          tab: 'RCI_CHART',
          exerciseHistory: [
            {
              id: 'ex-log-1',
              dayNumber: 1,
              exerciseType: 'PERIPHERAL_RADAR',
              durationSec: 22,
              primaryScorePercent: 88,
              metrics: { scorePoints: 640 },
              completedAtEpochMs: Date.now() - 2000,
            },
          ],
        });
        const txt = await page.evalJs(() => document.body?.innerText || '');
        assertIncludes(txt, 'Peripheral Radar (UFOV)', 'Stats log missing localized training title');
        assertMatch(txt, /88\s*%|%\s*88/, 'Stats log missing persisted 88% score');
        await assertZeroRuntimeErrors(page, 'T1-F07-05');
      } finally {
        await page.close();
      }
    },
  },

  // =========================================================================
  // F8 — Redesigned Hub & Screens (Tier 1)
  // =========================================================================
  {
    id: 'T1-F08-01',
    tier: 1,
    feature: 'F8',
    title: 'All 5 PROTOCOL_DASHBOARD bottom nav tabs render redesigned clinical views cleanly',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'SHIELD' });
      try {
        const tabIds = ['SHIELD', 'PROTOCOL', 'EXERCISES', 'RCI_CHART', 'SETTINGS'];
        for (const tabId of tabIds) {
          await goToDashboardTab(page, tabId);
          const opalCount = await page.evalJs(
            () => document.querySelectorAll('.opal-obsidian-card, .opal-cta').length
          );
          assertEqual(opalCount, 0, `Tab ${tabId} retains Opal styling classes`);
          const txtLen = await page.evalJs(() => (document.body?.innerText || '').trim().length);
          assertGreaterThan(txtLen, 80, `Tab ${tabId} rendered empty or minimal content`);
        }
        await assertZeroRuntimeErrors(page, 'T1-F08-01');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F08-02',
    tier: 1,
    feature: 'F8',
    title: 'Shield app selection, difficulty mode & schedule toggles persist across tab switch & reload',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [buildAtentiaShieldInitScript({ platform: 'android' })],
      });
      try {
        await seedBaselineAndOpenDashboard(page, { locale: 'en', tab: 'SHIELD' });
        const hadTikTokBefore = await page.evalJs(() => {
          const raw = localStorage.getItem('atentia_focus_shield_v1') || localStorage.getItem('CapacitorStorage.atentia_focus_shield_v1');
          if (raw) {
            return JSON.parse(raw).selectedAppIds?.includes('com.zhiliaoapp.musically') ?? false;
          }
          const btn = Array.from(document.querySelectorAll('button')).find((b) => /TikTok/i.test(b.innerText || ''));
          return Boolean(btn && btn.className.includes('border-accent'));
        });

        await page.clickText(/TikTok/i);
        await page.clickText(/(Strict Mode|Deep Focus Lock|Deep Lock|Strict Lock)/i);
        await page.clickText(/^Off$/i, { index: 0 });
        await page.waitForFn(
          () => (window.__ATENTIA_SHIELD_CALLS__ || []).some((c) => c.method === 'syncSchedules'),
          [],
          { timeoutMs: 4000 }
        );

        await goToDashboardTab(page, 'PROTOCOL');
        await goToDashboardTab(page, 'SHIELD');
        await page.reload();
        await page.waitForText(/(Return to Shield|Kalkan & Günlük|Open Daily Focus Arena|Odak Arenasını Aç)/i, { timeoutMs: 10_000 });
        await page.clickText(/(Return to Shield|Kalkan & Günlük|Open Daily Focus Arena|Odak Arenasını Aç)/i);
        await page.waitForSelector('nav');
        await goToDashboardTab(page, 'SHIELD');

        const afterKeys = await readStorageKeysSnapshot(page);
        const afterRaw = afterKeys['atentia_focus_shield_v1'] || afterKeys['CapacitorStorage.atentia_focus_shield_v1'];
        assert(afterRaw, 'FocusShieldStore missing after reload');
        const afterState = JSON.parse(afterRaw);
        assertEqual(
          afterState.selectedAppIds.includes('com.zhiliaoapp.musically'),
          !hadTikTokBefore,
          'TikTok selection toggle did not persist across reload'
        );
        assertEqual(afterState.strictMode, true, 'Strict Mode selection did not persist across reload');
        assert(
          Array.isArray(afterState.schedules) && afterState.schedules.some((s) => s.enabled === true),
          'Toggled schedule enabled state did not persist across reload'
        );

        const shieldCalls = await page.evalJs(() => window.__ATENTIA_SHIELD_CALLS__ || []);
        assert(
          shieldCalls.some((c) => c.method === 'getCapabilities'),
          'FocusShieldHub did not invoke getCapabilities after reload'
        );
        await assertZeroRuntimeErrors(page, 'T1-F08-02');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F08-03',
    tier: 1,
    feature: 'F8',
    title: 'Shield soundscape toggle (Brown Noise / 40Hz Gamma Focus) runs & stops with zero errors',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'SHIELD' });
      try {
        await page.clickText(/Brown Noise/i);
        await page.clickText(/Start Focus Shield/i);
        await page.waitForText(/End Session/i, { timeoutMs: 4000 });
        await new Promise((r) => setTimeout(r, 250));
        await page.clickText(/40Hz Gamma/i);
        await new Promise((r) => setTimeout(r, 200));

        const duringKeys = await readStorageKeysSnapshot(page);
        const duringRaw = duringKeys['atentia_focus_shield_v1'] || duringKeys['CapacitorStorage.atentia_focus_shield_v1'];
        const duringState = duringRaw ? JSON.parse(duringRaw) : null;
        assertEqual(duringState?.activeSession?.soundscapeId, 'GAMMA_40HZ', 'Active session soundscape did not switch to GAMMA_40HZ');

        await page.clickText(/End Session/i);
        await page.waitForText(/Start Focus Shield/i, { timeoutMs: 4000 });
        const afterKeys = await readStorageKeysSnapshot(page);
        const afterRaw = afterKeys['atentia_focus_shield_v1'] || afterKeys['CapacitorStorage.atentia_focus_shield_v1'];
        const afterState = afterRaw ? JSON.parse(afterRaw) : null;
        assertEqual(afterState?.activeSession ?? null, null, 'Active session did not stop cleanly');
        assertEqual(afterState?.selectedSoundscape, 'GAMMA_40HZ', 'Selected soundscape preference not persisted');
        assertEqual(afterState?.sessions?.[0]?.soundscapeId, 'GAMMA_40HZ', 'Completed session did not record soundscapeId');
        const bodyTxt = await page.evalJs(() => document.body?.innerText || '');
        assertNotMatch(bodyTxt, /Stop Preview/i, 'Preview audio remained active after stopping session');
        await assertZeroRuntimeErrors(page, 'T1-F08-03');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F08-04',
    tier: 1,
    feature: 'F8',
    title: 'WELCOME screen age bracket selection persists to userProfile & Methodology modal lists all 17 studies',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await toggleWelcomeLocale(page, 'en');
        await page.clickText('35-44', { exact: true });
        await new Promise((r) => setTimeout(r, 200));

        const profiles = await readIndexedDbRecords(page, 'userProfile');
        assertEqual(profiles[0]?.ageBracket, '35-44', 'Age bracket 35-44 did not persist in IndexedDB');

        await page.clickText(/17 Peer-Reviewed Studies/i);
        await page.waitForSelector('[role="dialog"]');
        const modalText = await page.evalJs(() => document.querySelector('[role="dialog"]')?.innerText || '');
        for (let i = 1; i <= 17; i++) {
          assertIncludes(modalText, `#${i}`, `Methodology modal missing study #${i}`);
        }
        await page.clickText(/^Close$/i);
        await assertZeroRuntimeErrors(page, 'T1-F08-04');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F08-05',
    tier: 1,
    feature: 'F8',
    title: 'INTEGRITY_REPORT Advanced Lab Metrics accordion displays all 8 metrics & CTA opens Dashboard',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await page.goto(`${baseUrl}/?atentia_capture_scene=03_integrity_report&lang=en`);
        await page.waitForText(/Advanced Lab Metrics/i);
        await page.clickText(/Advanced Lab Metrics/i);
        const text = await page.evalJs(() => document.body?.innerText || '');
        const requiredMetrics = [
          /Tau/i,
          /P85\s*-\s*P15/i,
          /Drift v/i,
          /Boundary a/i,
          /Rule-Switch Time Cost/i,
          /Post-Mistake Recovery/i,
          /Uninterrupted Focus Span/i,
          /Fast-Scroll Feed Share/i,
        ];
        for (const rx of requiredMetrics) {
          assertMatch(text, rx, `Missing advanced lab metric matching ${rx}`);
        }
        await assertZeroRuntimeErrors(page, 'T1-F08-05');
      } finally {
        await page.close();
      }
    },
  },

  // =========================================================================
  // F9 — Cognitive Battery Refinement (Tier 1, Genuine Timed Rounds)
  // =========================================================================
  {
    id: 'T1-F09-01',
    tier: 1,
    feature: 'F9',
    title: 'POSTURE_INTENTION 1.8s reading lock & 4s Warmup calibration detect >=30Hz and enter SART briefing',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await toggleWelcomeLocale(page, 'en');
        await page.clickText(/Start Initial Focus Test/i);
        await waitAndAdvancePostureIntention(page);
        await driveWarmupCanvas(page);
        const text = await page.evalJs(() => document.body?.innerText || '');
        const hzMatch = text.match(/(\d+)Hz/i);
        assert(hzMatch, 'SART briefing missing detected display Hz badge');
        assertGreaterThan(Number.parseInt(hzMatch[1], 10), 29, 'Detected refresh rate < 30Hz');
        await assertZeroRuntimeErrors(page, 'T1-F09-01');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F09-02',
    tier: 1,
    feature: 'F9',
    title: 'SART 25s real timed round captures taps and transitions to PVT briefing',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await toggleWelcomeLocale(page, 'en');
        await page.clickText(/Start Initial Focus Test/i);
        await waitAndAdvancePostureIntention(page);
        await driveWarmupCanvas(page);
        await driveSartRound(page);
        const text = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(text, /Round 2 \/ 3 · Reaction Speed/i, 'Did not transition cleanly to PVT briefing');
        await assertZeroRuntimeErrors(page, 'T1-F09-02');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F09-03',
    tier: 1,
    feature: 'F9',
    title: 'PVT 8-stimulus schedule fits cleanly inside 25s budget and transitions to TaskSwitch briefing',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await toggleWelcomeLocale(page, 'en');
        await page.clickText(/Start Initial Focus Test/i);
        await waitAndAdvancePostureIntention(page);
        await driveWarmupCanvas(page);
        await driveSartRound(page);
        const pvtRes = await drivePvtRound(page);
        assertGreaterThan(pvtRes.stimuliTapped, 5, `Expected most of 8 PVT stimuli tapped, got ${pvtRes.stimuliTapped}`);
        const text = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(text, /Round 3 \/ 3 · Quick Rule Switch/i, 'Did not transition cleanly to TaskSwitch briefing');
        await assertZeroRuntimeErrors(page, 'T1-F09-03');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F09-04',
    tier: 1,
    feature: 'F9',
    title: 'TaskSwitch symmetric LEFT and RIGHT canvas hit-boxes register taps and transition to PM_GATE',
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
        const swRes = await driveTaskSwitchRound(page);
        assertGreaterThan(swRes.leftTaps, 4, 'LEFT hit-box did not register sufficient taps');
        assertGreaterThan(swRes.rightTaps, 4, 'RIGHT hit-box did not register sufficient taps');
        const text = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(text, /Your Test Data Is Ready/i, 'Did not transition to PM_GATE');
        assertMatch(text, /25\s*\/\s*25/, 'SART trial count not 25/25');

        await resolvePmGate(page, 'SEAL_DIRECT');
        await completePsychometricScale(page, 2);
        await submitTelemetry(page, { skip: true });
        await page.waitForText(/Your Focus Snapshot Is Ready|Average Reaction Speed/i, { timeoutMs: 8000 });

        const trials = await readIndexedDbRecords(page, 'rawTrials');
        const tsTrials = trials.filter((t) => t.module === 'TASK_SWITCH');
        assertGreaterThan(tsTrials.length, 8, `Expected TASK_SWITCH trials in rawTrials, got ${tsTrials.length}`);
        assert(
          tsTrials.some((t) => t.actualResponse === 'LEFT') && tsTrials.some((t) => t.actualResponse === 'RIGHT'),
          'rawTrials TASK_SWITCH missing both LEFT and RIGHT responses'
        );
        assert(
          tsTrials.some((t) => typeof t.rtMs === 'number' && Number.isFinite(t.rtMs) && t.rtMs > 0),
          'rawTrials TASK_SWITCH missing valid positive rtMs'
        );
        const sessions = await readIndexedDbRecords(page, 'assessmentSessions');
        assert(
          Number.isFinite(sessions[0]?.report?.taskSwitch?.overallAccuracyPercent),
          'assessmentSessions missing valid TaskSwitch overallAccuracyPercent'
        );
        assertMatch(text, /(7|8)\s*\/\s*8/, 'PVT stimulus count not 7-8/8: ' + text.replace(/\s+/g, ' ').slice(0, 500));
        await assertZeroRuntimeErrors(page, 'T1-F09-04');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F09-05',
    tier: 1,
    feature: 'F9',
    title: 'PM_GATE top-right [■] seal resolves PASS_DIRECT immediately and persists PM feedback',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await driveCompleteBatteryToPaywall(page, {
          locale: 'en',
          pmMode: 'SEAL_DIRECT',
          skipTelemetry: true,
        });
        await page.waitForText(/Your Focus Snapshot Is Ready|Average Reaction Speed/i, { timeoutMs: 8000 });
        const trials = await readIndexedDbRecords(page, 'rawTrials');
        assertGreaterThan(trials.length, 40, 'Expected real persisted rawTrials from battery');
        const sessions = await readIndexedDbRecords(page, 'assessmentSessions');
        assertEqual(sessions[0]?.report?.prospectiveMemory?.status, 'PASS_DIRECT', 'PM status should be PASS_DIRECT');
        await assertZeroRuntimeErrors(page, 'T1-F09-05');
      } finally {
        await page.close();
      }
    },
  },

  // =========================================================================
  // F10 — Attention Trainings Refinement (Tier 1)
  // =========================================================================
  {
    id: 'T1-F10-01',
    tier: 1,
    feature: 'F10',
    title: 'Games tab lists all 16 trainings and exact 5 category subset counts (5+3+4+3+1=16)',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'EXERCISES' });
      try {
        const countCards = () =>
          page.evalJs(() =>
            Array.from(document.querySelectorAll('div.app-card, div.clinical-card')).filter((c) =>
              /(Play Now|Start Training|Eğitime Başla|Hemen Oyna|Unlock with 3-Day)/i.test(c.innerText || '')
            ).length
          );

        assertEqual(await countCards(), 16, 'All (16) should display 16 trainings');
        const expected = [
          { pill: /^Attention$/i, count: 5 },
          { pill: /^Memory$/i, count: 3 },
          { pill: /^Speed$/i, count: 4 },
          { pill: /^Agility$/i, count: 3 },
          { pill: /^Calm & Timer$/i, count: 1 },
        ];
        let sum = 0;
        for (const cat of expected) {
          await page.clickText(cat.pill);
          const n = await countCards();
          assertEqual(n, cat.count, `Category ${cat.pill} card count mismatch`);
          sum += n;
        }
        assertEqual(sum, 16, 'Sum of 5 categories must equal 16');
        await assertZeroRuntimeErrors(page, 'T1-F10-01');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F10-02',
    tier: 1,
    feature: 'F10',
    title: 'FocusStudioPlayer Breath Pacer & Deep Focus Timer tick accurately at 1s cadence and update breath phases',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'EXERCISES' });
      try {
        await page.clickText(/^Calm & Timer$/i);
        await page.clickText(/(Play Now|Start Training|Eğitime Başla|Hemen Oyna)/i);
        await page.clickText(/(Got It, Play Now|Got It, Start Training|Anladım, Başlat)/i);

        // Breath Pacer 4-2-6 -> switch to 4-4-4-4 -> Start
        await page.clickText(/4-4-4-4 Box Breathing/i);
        const beforeTimer = await page.evalJs(() =>
          (document.body?.innerText || '').match(/\d{2}:\d{2}/)?.[0]
        );
        await page.clickText(/Start Session/i);
        await new Promise((r) => setTimeout(r, 1500));
        const runningTxt = await page.evalJs(() => document.body?.innerText || '');
        const afterTimer = runningTxt.match(/\d{2}:\d{2}/)?.[0];
        assert(afterTimer && afterTimer !== beforeTimer, `Breath timer did not tick (${beforeTimer} -> ${afterTimer})`);
        assertMatch(runningTxt, /Inhale Slowly|Hold Gently|Exhale Smoothly/i, 'Breath phase cue not updating');

        // Pause and test Deep Focus Timer mode
        await page.clickText(/^Pause$/i);
        await page.clickText(/Deep Focus Timer/i);
        await page.clickText(/15 Min/i);
        assertMatch(await page.evalJs(() => document.body?.innerText || ''), /15:00/, '15m Focus Timer did not reset to 15:00');
        await assertZeroRuntimeErrors(page, 'T1-F10-02');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F10-03',
    tier: 1,
    feature: 'F10',
    title: 'Speed/Agility training (MIND_SCALE) completes once (doneRef single-fire) and saves 1 record',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'EXERCISES' });
      try {
        await page.evalJs(() => {
          const card = Array.from(document.querySelectorAll('div.app-card, div.clinical-card')).find((c) =>
            (c.innerText || '').includes('Mind Scale')
          );
          card?.querySelector('button')?.click();
        });
        await playWaveGameToCompletion(page, 'MIND_SCALE');
        const summaryTxt = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(summaryTxt, /%\d+|\d+%/, 'Completion summary missing accuracy %');
        await page.clickText(/Save & Continue/i);
        await page.waitForSelector('nav');
        const exRecords = await readIndexedDbRecords(page, 'exerciseSessions');
        assertEqual(exRecords.length, 1, 'Expected exactly 1 exerciseSessions record (doneRef single-fire)');
        assertEqual(exRecords[0].exerciseType, 'MIND_SCALE', 'Saved exerciseType mismatch');
        await assertZeroRuntimeErrors(page, 'T1-F10-03');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F10-04',
    tier: 1,
    feature: 'F10',
    title: 'Memory/Spatial training (DIGIT_SPAN) locks input during flash, advances waves 1..5, and saves session',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'EXERCISES' });
      try {
        await page.evalJs(() => {
          const card = Array.from(document.querySelectorAll('div.app-card, div.clinical-card')).find((c) =>
            (c.innerText || '').includes('Vault Code')
          );
          card?.querySelector('button')?.click();
        });
        await page.clickText(/(Got It, Play Now|Got It, Start Training|Anladım, Başlat)/i);
        // Verify keypad buttons are disabled during FLASH phase
        const disabledDuringFlash = await page.evalJs(() => {
          const btn1 = Array.from(document.querySelectorAll('button')).find((b) => (b.innerText || '').trim() === '1');
          return Boolean(btn1?.disabled);
        });
        assert(disabledDuringFlash, 'DigitSpan keypad should be disabled during FLASH reveal phase');

        await playWaveGameToCompletion(page, 'DIGIT_SPAN');
        await page.clickText(/Save & Continue/i);
        await page.waitForSelector('nav');

        await page.evalJs(() => {
          const card = Array.from(document.querySelectorAll('div.app-card, div.clinical-card')).find((c) =>
            (c.innerText || '').includes('Memory Matrix')
          );
          card?.querySelector('button')?.click();
        });
        await playWaveGameToCompletion(page, 'MEMORY_MATRIX');
        await page.clickText(/Save & Continue/i);
        await page.waitForSelector('nav');

        const exRecords = await readIndexedDbRecords(page, 'exerciseSessions');
        assertEqual(exRecords.length, 2, 'Expected 2 saved records (DIGIT_SPAN + MEMORY_MATRIX)');
        assert(exRecords.some((r) => r.exerciseType === 'DIGIT_SPAN'), 'Missing DIGIT_SPAN record');
        assert(exRecords.some((r) => r.exerciseType === 'MEMORY_MATRIX'), 'Missing MEMORY_MATRIX record');
        await assertZeroRuntimeErrors(page, 'T1-F10-04');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F10-05',
    tier: 1,
    feature: 'F10',
    title: 'PERIPHERAL_RADAR (8 sweeps) & SCHULTE_GRID complete accurately and appear in Stats workout log',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'EXERCISES' });
      try {
        // 1. Peripheral Radar (8 sweeps ~11s)
        await page.evalJs(() => {
          const card = Array.from(document.querySelectorAll('div.app-card, div.clinical-card')).find((c) =>
            (c.innerText || '').includes('Peripheral Radar')
          );
          card?.querySelector('button')?.click();
        });
        await playWaveGameToCompletion(page, 'PERIPHERAL_RADAR');
        await page.clickText(/Save & Continue/i);
        await page.waitForSelector('nav');

        // 2. Schulte Grid (45s)
        await page.evalJs(() => {
          const card = Array.from(document.querySelectorAll('div.app-card, div.clinical-card')).find((c) =>
            (c.innerText || '').includes('Schulte Speed Grid')
          );
          card?.querySelector('button')?.click();
        });
        await playWaveGameToCompletion(page, 'SCHULTE_GRID');
        await page.clickText(/Save & Continue/i);
        await page.waitForSelector('nav');

        await goToDashboardTab(page, 'RCI_CHART');
        const statsTxt = await page.evalJs(() => document.body?.innerText || '');
        assertIncludes(statsTxt, 'Peripheral Radar (UFOV)', 'Stats log missing Peripheral Radar');
        assertIncludes(statsTxt, 'Schulte Speed Grid', 'Stats log missing Schulte Speed Grid');
        await assertZeroRuntimeErrors(page, 'T1-F10-05');
      } finally {
        await page.close();
      }
    },
  },

  // =========================================================================
  // F11 — Subscription & Settings UX (ch.atentia.clinical) (Tier 1)
  // =========================================================================
  {
    id: 'T1-F11-01',
    tier: 1,
    feature: 'F11',
    title: 'TRANSPARENCY_PAYWALL displays Annual/Monthly plans, 3-day trial & 24h cancellation disclosure in EN & TR',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [
          buildAtentiaShieldInitScript({
            platform: 'ios',
            nativePurchases: {
              getProducts: {
                products: [
                  { identifier: 'ch.atentia.clinical.pro.annual', price: 19.99, priceString: '$19.99', currencyCode: 'USD' },
                  { identifier: 'ch.atentia.clinical.pro.monthly', price: 3.99, priceString: '$3.99', currencyCode: 'USD' },
                ],
              },
            },
          }),
        ],
      });
      try {
        await seedCustomDashboardState(page, { locale: 'en', tab: 'EXERCISES', hasProEntitlement: false });
        await page.evalJs(() => {
          const card = Array.from(document.querySelectorAll('div.app-card, div.clinical-card')).find((c) =>
            (c.innerText || '').includes('Color Clash')
          );
          card?.querySelector('button')?.click();
        });
        await page.waitForText(/Annual Super Value/i);
        const enTxt = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(enTxt, /Annual Super Value/i, 'Missing Annual plan');
        assertMatch(enTxt, /Monthly Flexible/i, 'Missing Monthly plan');
        assertMatch(enTxt, /24 hours/i, 'Missing 24h cancellation notice in EN');
        assertMatch(enTxt, /3-Day|3 Days/i, 'Missing 3-day free trial timeline in EN');

        const billingCalls = await page.evalJs(() => window.__ATENTIA_BILLING_CALLS__ || []);
        const gpCall = billingCalls.find((c) => c.method === 'getProducts');
        assert(gpCall, 'NativePurchases.getProducts was not invoked on iOS NATIVE_STOREKIT');
        assertIncludes(gpCall.options?.productIdentifiers || [], 'ch.atentia.clinical.pro.annual', 'Missing iOS annual ID');
        assertIncludes(gpCall.options?.productIdentifiers || [], 'ch.atentia.clinical.pro.monthly', 'Missing iOS monthly ID');
        await assertZeroRuntimeErrors(page, 'T1-F11-01-en');
      } finally {
        await page.close();
      }

      const pageTr = await openCleanPage(browser, baseUrl, {
        initScripts: [
          buildAtentiaShieldInitScript({
            platform: 'ios',
            nativePurchases: {
              getProducts: {
                products: [
                  { identifier: 'ch.atentia.clinical.pro.annual', price: 19.99, priceString: '₺499,99', currencyCode: 'TRY' },
                  { identifier: 'ch.atentia.clinical.pro.monthly', price: 3.99, priceString: '₺99,99', currencyCode: 'TRY' },
                ],
              },
            },
          }),
        ],
      });
      try {
        await seedCustomDashboardState(pageTr, { locale: 'tr', tab: 'EXERCISES', hasProEntitlement: false });
        await pageTr.evalJs(() => {
          const card = Array.from(document.querySelectorAll('div.app-card, div.clinical-card')).find((c) =>
            /Renk Tuzaklar[ıi]/i.test(c.innerText || '')
          );
          card?.querySelector('button')?.click();
        });
        await pageTr.waitForText(/Yıllık Süper Avantaj/i);
        const trTxt = await pageTr.evalJs(() => document.body?.innerText || '');
        assertMatch(trTxt, /24 saat/i, 'Missing 24h cancellation notice in TR');
        await assertZeroRuntimeErrors(pageTr, 'T1-F11-01-tr');
      } finally {
        await pageTr.close();
      }
    },
  },

  {
    id: 'T1-F11-02',
    tier: 1,
    feature: 'F11',
    title: 'Starting 3-day free trial unlocks Pro entitlement, opens INTEGRITY_REPORT & unlocks all 16 games',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [
          buildAtentiaShieldInitScript({
            platform: 'ios',
            nativePurchases: {
              getProducts: {
                products: [
                  { identifier: 'ch.atentia.clinical.pro.annual', price: 19.99, priceString: '$19.99', currencyCode: 'USD' },
                ],
              },
              purchaseProduct: {
                transactionId: 'tx-trial-12345',
                productIdentifier: 'ch.atentia.clinical.pro.annual',
                isActive: true,
                expirationDate: new Date(Date.now() + 3 * 86400000).toISOString(),
              },
            },
          }),
        ],
      });
      try {
        await seedCustomDashboardState(page, { locale: 'en', tab: 'SETTINGS', hasProEntitlement: false });
        await page.clickText(/Start 3-Day Free Trial/i);
        await page.waitForText(/Start My 3-Day Free Trial/i);
        await page.clickText(/Start My 3-Day Free Trial/i);
        await page.waitForText(/FOCUS SCORECARD #0\d/i, { timeoutMs: 8000 });
        await page.clickText(/Open My Personal Focus Arena|Return to Focus Arena/i);
        await goToDashboardTab(page, 'EXERCISES');
        const gamesTxt = await page.evalJs(() => document.body?.innerText || '');
        assertNotMatch(gamesTxt, /Unlock with 3-Day Free Trial/i, 'Pro games still locked after trial purchase');
        await assertZeroRuntimeErrors(page, 'T1-F11-02');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F11-03',
    tier: 1,
    feature: 'F11',
    title: 'restorePurchases() immediately updates AppShell hasProEntitlement without reload',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [
          buildAtentiaShieldInitScript({
            platform: 'ios',
            nativePurchases: {
              getPurchases: {
                purchases: [
                  {
                    productIdentifier: 'ch.atentia.clinical.pro.annual',
                    transactionId: 'tx-restore-999',
                    isActive: true,
                    expirationDate: new Date(Date.now() + 30 * 86400000).toISOString(),
                  },
                ],
              },
              restorePurchases: {},
            },
          }),
          `(() => {
            const orig = window.Capacitor.nativePromise;
            let restored = false;
            window.Capacitor.nativePromise = async (pluginName, methodName, options) => {
              if (pluginName === 'NativePurchases' && methodName === 'restorePurchases') {
                restored = true;
              }
              if (pluginName === 'NativePurchases' && methodName === 'getPurchases' && !restored) {
                window.__ATENTIA_BILLING_CALLS__.push({ method: methodName, options: options ?? null, ts: Date.now() });
                return { purchases: [] };
              }
              return orig(pluginName, methodName, options);
            };
          })()`,
        ],
      });
      try {
        await seedCustomDashboardState(page, { locale: 'en', tab: 'SETTINGS', hasProEntitlement: false });
        // Initially free badge
        const beforeBadge = await page.evalJs(() => document.body?.innerText || '');
        assertIncludes(beforeBadge, 'Free Basic Plan', 'Expected Free Basic Plan badge initially');

        await page.clickText(/Restore Purchases/i);
        await page.waitForText(/membership has been restored/i, { timeoutMs: 5000 });
        const afterBadge = await page.evalJs(() => document.body?.innerText || '');
        assertIncludes(afterBadge, 'Atentia Pro Active', 'hasProEntitlement did not propagate immediately after restorePurchases()');
        await assertZeroRuntimeErrors(page, 'T1-F11-03');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F11-04',
    tier: 1,
    feature: 'F11',
    title: 'Profile 1-Tap Manage Subscription invokes manageSubscriptions() / store fallback & expands cancellation guide',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [buildAtentiaShieldInitScript({ platform: 'ios' })],
      });
      try {
        await seedBaselineAndOpenDashboard(page, { locale: 'en', tab: 'SETTINGS', hasProEntitlement: true });
        await page.clickText(/How to Cancel\?/i);
        const guideTxt = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(guideTxt, /Apple App Store or Google Play subscriptions page/i, 'Cancellation guide body did not expand');

        await page.clickText(/Manage Subscription \/ 1-Tap Cancel/i);
        await new Promise((r) => setTimeout(r, 200));
        const billingCalls = await page.evalJs(() => window.__ATENTIA_BILLING_CALLS__ || []);
        assert(
          billingCalls.some((c) => c.method === 'manageSubscriptions'),
          'openStoreSubscriptionManagement() did not invoke NativePurchases.manageSubscriptions()'
        );
        await assertZeroRuntimeErrors(page, 'T1-F11-04');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F11-05',
    tier: 1,
    feature: 'F11',
    title: 'NATIVE_STOREKIT Android & iOS bridge maps planIdentifier, offerToken, purchaseState & onlyCurrentEntitlements',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      // 1. Android PURCHASED flow: planIdentifier & offerToken
      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [
          buildAtentiaShieldInitScript({
            platform: 'android',
            nativePurchases: {
              getProducts: {
                products: [
                  {
                    identifier: 'atentia_pro_annual',
                    planIdentifier: 'annual-autorenew',
                    offerToken: 'offer-token-android-1',
                    price: 19.99,
                    priceString: '$19.99',
                    currencyCode: 'USD',
                  },
                  {
                    identifier: 'atentia_pro_monthly',
                    planIdentifier: 'monthly-autorenew',
                    offerToken: 'offer-token-android-2',
                    price: 3.99,
                    priceString: '$3.99',
                    currencyCode: 'USD',
                  },
                ],
              },
              purchaseProduct: {
                transactionId: 'gpa.3311-2222-3333',
                productIdentifier: 'atentia_pro_annual',
                purchaseState: 'PURCHASED',
                isActive: true,
                expirationDate: new Date(Date.now() + 3 * 86400000).toISOString(),
              },
            },
          }),
        ],
      });
      try {
        await seedCustomDashboardState(page, { locale: 'en', tab: 'SETTINGS', hasProEntitlement: false });
        await page.clickText(/Start 3-Day Free Trial/i);
        await page.waitForText(/Start My 3-Day Free Trial/i);
        await page.clickText(/Start My 3-Day Free Trial/i);
        await page.waitForText(/FOCUS SCORECARD #0\d/i, { timeoutMs: 8000 });

        const calls = await page.evalJs(() => window.__ATENTIA_BILLING_CALLS__ || []);
        const purchaseCall = calls.find((c) => c.method === 'purchaseProduct');
        assert(purchaseCall, 'NativePurchases.purchaseProduct not called');
        assertEqual(purchaseCall.options?.productIdentifier, 'atentia_pro_annual', 'Android productIdentifier mismatch');
        assert(Boolean(purchaseCall.options?.planIdentifier), 'Android purchaseProduct missing planIdentifier');
        assert(Boolean(purchaseCall.options?.offerToken), 'Android purchaseProduct missing offerToken');
        await assertZeroRuntimeErrors(page, 'T1-F11-05-android-purchased');
      } finally {
        await page.close();
      }

      // 2. Android PENDING purchaseState must NOT grant Pro access
      const pagePending = await openCleanPage(browser, baseUrl, {
        initScripts: [
          buildAtentiaShieldInitScript({
            platform: 'android',
            nativePurchases: {
              getProducts: {
                products: [
                  {
                    identifier: 'atentia_pro_annual',
                    planIdentifier: 'annual-autorenew',
                    offerToken: 'offer-token-android-1',
                    price: 19.99,
                    priceString: '$19.99',
                    currencyCode: 'USD',
                  },
                ],
              },
              purchaseProduct: {
                transactionId: 'gpa.pending-9999',
                productIdentifier: 'atentia_pro_annual',
                purchaseState: 'PENDING',
                isActive: false,
              },
            },
          }),
        ],
      });
      try {
        await seedCustomDashboardState(pagePending, { locale: 'en', tab: 'SETTINGS', hasProEntitlement: false });
        await pagePending.clickText(/Start 3-Day Free Trial/i);
        await pagePending.waitForText(/Start My 3-Day Free Trial/i);
        await pagePending.clickText(/Start My 3-Day Free Trial/i);
        await new Promise((r) => setTimeout(r, 350));
        const pendingTxt = await pagePending.evalJs(() => document.body?.innerText || '');
        assertNotMatch(pendingTxt, /FOCUS SCORECARD #0\d/i, 'Android purchaseState PENDING must not unlock INTEGRITY_REPORT');
        const keys = await readStorageKeysSnapshot(pagePending);
        const entRaw = keys['CapacitorStorage.atentia_entitlement_cache_v1'];
        const entParsed = entRaw ? JSON.parse(entRaw) : null;
        assert(!entParsed?.isActive, 'Android purchaseState PENDING must not cache isActive=true entitlement');
        await assertZeroRuntimeErrors(pagePending, 'T1-F11-05-android-pending');
      } finally {
        await pagePending.close();
      }

      // 3. iOS onlyCurrentEntitlements & isTrialPeriod mapping
      const pageIos = await openCleanPage(browser, baseUrl, {
        initScripts: [
          buildAtentiaShieldInitScript({
            platform: 'ios',
            nativePurchases: {
              getPurchases: {
                purchases: [
                  {
                    productIdentifier: 'ch.atentia.clinical.pro.annual',
                    transactionId: 'tx-ios-trial-onlycurr',
                    isActive: true,
                    isTrialPeriod: true,
                    expirationDate: new Date(Date.now() + 3 * 86400000).toISOString(),
                  },
                ],
              },
              restorePurchases: {},
            },
          }),
          `(() => {
            const orig = window.Capacitor.nativePromise;
            let restored = false;
            window.Capacitor.nativePromise = async (pluginName, methodName, options) => {
              if (pluginName === 'NativePurchases' && methodName === 'restorePurchases') {
                restored = true;
              }
              if (pluginName === 'NativePurchases' && methodName === 'getPurchases' && !restored) {
                window.__ATENTIA_BILLING_CALLS__.push({ method: methodName, options: options ?? null });
                return { purchases: [] };
              }
              return orig(pluginName, methodName, options);
            };
          })()`,
        ],
      });
      try {
        await seedCustomDashboardState(pageIos, { locale: 'en', tab: 'SETTINGS', hasProEntitlement: false });
        await pageIos.clickText(/Restore Purchases/i);
        await pageIos.waitForText(/membership has been restored/i, { timeoutMs: 5000 });
        const iosCalls = await pageIos.evalJs(() => window.__ATENTIA_BILLING_CALLS__ || []);
        const gpCalls = iosCalls.filter((c) => c.method === 'getPurchases');
        assert(
          gpCalls.some((c) => c.options?.onlyCurrentEntitlements === true),
          'iOS NativePurchases.getPurchases() must pass onlyCurrentEntitlements: true'
        );
        const iosTxt = await pageIos.evalJs(() => document.body?.innerText || '');
        assertMatch(iosTxt, /3-Day Free Trial/i, 'iOS trial period entitlement should surface 3-Day Free Trial status');
        await assertZeroRuntimeErrors(pageIos, 'T1-F11-05-ios');
      } finally {
        await pageIos.close();
      }
    },
  },

  // =========================================================================
  // F12 — Full EN/TR Localization (Tier 1)
  // =========================================================================
  {
    id: 'T1-F12-01',
    tier: 1,
    feature: 'F12',
    title: '<html lang> updates synchronously TR <-> EN and persists across page.reload()',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await toggleWelcomeLocale(page, 'tr');
        assertEqual(await page.evalJs(() => document.documentElement.lang), 'tr', '<html lang> not tr');
        await page.reload();
        await page.waitForSelector('header button');
        await page.waitForFn(() => document.documentElement.lang === 'tr');

        await toggleWelcomeLocale(page, 'en');
        assertEqual(await page.evalJs(() => document.documentElement.lang), 'en', '<html lang> not en');
        await page.reload();
        await page.waitForSelector('header button');
        await page.waitForFn(() => document.documentElement.lang === 'en');
        await assertZeroRuntimeErrors(page, 'T1-F12-01');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F12-02',
    tier: 1,
    feature: 'F12',
    title: 'EN locale has zero Turkish leaks and accurately cites 16 trainings (never 12)',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await toggleWelcomeLocale(page, 'en');
        const welcomeTxt = await page.evalJs(() => document.body?.innerText || '');
        assertNotMatch(welcomeTxt, /\b12\s+(?:Brain|Scientific|Games)/i, 'WELCOME still cites 12 games instead of 16');
        assertMatch(welcomeTxt, /\b16\b/, 'WELCOME missing 16 trainings count');

        const trLeakRx = /\b(Odak|Kalkan|Günlük|Ücretsiz|Dakika|Bilimsel Yöntem|Oyunlar|Gelişim)\b/;
        assertNotMatch(welcomeTxt, trLeakRx, 'Turkish leak found on EN WELCOME');

        for (const scene of ['03_integrity_report', '04_protocol_exercise', '05_rci_chart', '06_paywall_review']) {
          await page.goto(`${baseUrl}/?atentia_capture_scene=${scene}&lang=en`);
          await page.waitForFn(() => (document.body?.innerText || '').trim().length > 0);
          const txt = await page.evalJs(() => document.body?.innerText || '');
          assertNotMatch(txt, trLeakRx, `Turkish leak found on EN scene ${scene}`);
        }

        await page.goto(`${baseUrl}/`);
        await seedBaselineAndOpenDashboard(page, { locale: 'en', tab: 'SHIELD' });
        for (const tabId of ['SHIELD', 'PROTOCOL', 'EXERCISES', 'RCI_CHART', 'SETTINGS']) {
          await goToDashboardTab(page, tabId);
          const tabTxt = await page.evalJs(() => document.body?.innerText || '');
          assertNotMatch(tabTxt, trLeakRx, `Turkish leak found on EN dashboard tab ${tabId}`);
        }
        await assertZeroRuntimeErrors(page, 'T1-F12-02');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F12-03',
    tier: 1,
    feature: 'F12',
    title: 'TR locale has zero English UI leaks across all 5 dashboard tabs and modals',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'tr', tab: 'SHIELD' });
      try {
        const enLeakRx = /\b(Play Now|Start Training|Deep Focus|Focus Shield|Today's Curated|Brain & Focus Arena|Free Basic Plan|Manage Subscription|Reset All My Data|Pause 5m|End Session|Strict Mode|Start Focus Shield|Resume Focus Shield|Launch Focus Session|Recent Verified Focus Sessions|Automated Blocking Schedules)\b/;
        for (const tabId of ['SHIELD', 'PROTOCOL', 'EXERCISES', 'RCI_CHART', 'SETTINGS']) {
          await goToDashboardTab(page, tabId);
          const txt = await page.evalJs(() => document.body?.innerText || '');
          assertNotMatch(txt, enLeakRx, `English leak found on TR tab ${tabId}`);
        }

        // Also check active FocusShieldHub session UI in TR
        await goToDashboardTab(page, 'SHIELD');
        await page.clickText(/Odak Kalkanını Başlat/i);
        await page.waitForText(/Oturumu Bitir/i, { timeoutMs: 4000 });
        const activeShieldTxt = await page.evalJs(() => document.body?.innerText || '');
        assertNotMatch(activeShieldTxt, enLeakRx, 'English leak found in active TR FocusShieldHub session');
        await page.clickText(/Oturumu Bitir/i);

        await goToDashboardTab(page, 'SETTINGS');
        await page.clickText(/Bilimsel Yöntem ve 17/i);
        await page.waitForSelector('[role="dialog"]');
        const modalTxt = await page.evalJs(() => document.querySelector('[role="dialog"]')?.innerText || '');
        assertNotMatch(modalTxt, /\b(Read Study|Close|Non-Medical Disclaimer)\b/, 'English leak in TR Methodology modal');
        await page.clickText(/Kapat/i);
        await assertZeroRuntimeErrors(page, 'T1-F12-03');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F12-04',
    tier: 1,
    feature: 'F12',
    title: 'All 16 trainings localize cleanly in EN & TR including ArenaGameModal intro',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'EXERCISES' });
      try {
        const enCount = await page.evalJs(() =>
          Array.from(document.querySelectorAll('div.app-card, div.clinical-card')).filter((c) =>
            /(Play Now|Start Training|Eğitime Başla|Hemen Oyna)/i.test(c.querySelector('button')?.innerText || c.innerText || '')
          ).length
        );
        assertEqual(enCount, 16, 'Expected 16 EN localized game cards');

        await goToDashboardTab(page, 'SETTINGS');
        await page.clickText(/Türkçe/i);
        await goToDashboardTab(page, 'EXERCISES');
        const trCount = await page.evalJs(() =>
          Array.from(document.querySelectorAll('div.app-card, div.clinical-card')).filter((c) =>
            /(Oyna|Başlat|Eğitime Başla|Hemen Oyna)/i.test(c.querySelector('button')?.innerText || '')
          ).length
        );
        assertEqual(trCount, 16, 'Expected 16 TR localized game cards');
        await page.clickText(/(Oyna|Başlat|Eğitime Başla|Hemen Oyna)/i, {
          selector: 'div.app-card button, div.clinical-card button',
          index: 0,
        });
        const introTxt = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(introTxt, /Nas[ıi]l (Oynan[ıi]r|Uygulan[ıi]r)\?/i, 'TR ArenaGameModal intro missing localized heading');
        await page.clickText(/Çık/i);
        await assertZeroRuntimeErrors(page, 'T1-F12-04');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F12-05',
    tier: 1,
    feature: 'F12',
    title: 'Locale-aware duration units (h/m vs sa/dk) and tabular monospace .clinical-metric numerals',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await toggleWelcomeLocale(page, 'en');
        await page.clickText(/Start Initial Focus Test/i);
        await page.waitForSelector('.clinical-metric');
        const metricCss = await page.getComputedStyles('.clinical-metric', ['font-variant-numeric']);
        assertIncludes(metricCss['font-variant-numeric'], 'tabular-nums', '.clinical-metric missing tabular-nums');

        await page.goto(`${baseUrl}/`);
        await seedBaselineAndOpenDashboard(page, { locale: 'tr', tab: 'SETTINGS' });
        const trSettingsTxt = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(trSettingsTxt, /sa\s*\/\s*gün/i, 'TR daily goal missing localized sa/gün unit');
        await assertZeroRuntimeErrors(page, 'T1-F12-05');
      } finally {
        await page.close();
      }
    },
  },

  // =========================================================================
  // F14 — Headless UI & Runtime Integrity (Tier 1)
  // =========================================================================
  {
    id: 'T1-F14-01',
    tier: 1,
    feature: 'F14',
    title: 'Full screen & 5-tab crawl in EN & TR yields 0 console.error, 0 pageerror, 0 failed local requests',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        for (const loc of ['en', 'tr']) {
          for (const scene of ['01_welcome_lab', '02_active_sart_switch', '03_integrity_report', '04_protocol_exercise', '05_rci_chart', '06_paywall_review']) {
            await page.goto(`${baseUrl}/?atentia_capture_scene=${scene}&lang=${loc}`);
            await page.waitForFn(() => (document.body?.innerText || '').trim().length > 0);
          }
          await page.goto(`${baseUrl}/`);
          await seedBaselineAndOpenDashboard(page, { locale: loc, tab: 'SHIELD' });
          for (const tabId of ['SHIELD', 'PROTOCOL', 'EXERCISES', 'RCI_CHART', 'SETTINGS']) {
            await goToDashboardTab(page, tabId);
          }
        }
        await assertZeroRuntimeErrors(page, 'T1-F14-01');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F14-02',
    tier: 1,
    feature: 'F14',
    title: 'Light & Dark themes pass WCAG AA contrast (>=4.5:1 body) and zero overlap on mobile & desktop',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', theme: 'light', tab: 'PROTOCOL' });
      try {
        for (const thm of ['light', 'dark']) {
          await goToDashboardTab(page, 'SETTINGS');
          await page.clickText(thm === 'dark' ? /(Clinical Dark|Dark Mode|Obsidian Night)/i : /(Clinical Light|Light Mode)/i);
          for (const tabId of ['SHIELD', 'PROTOCOL', 'EXERCISES', 'RCI_CHART', 'SETTINGS']) {
            await goToDashboardTab(page, tabId);
            const issues = await checkWcagContrastOnVisibleText(page, 4.5);
            assertEqual(issues.length, 0, `${thm} ${tabId} contrast failures: ${JSON.stringify(issues)}`);
            await checkNoBottomNavOverlap(page);
          }
        }
        await assertZeroRuntimeErrors(page, 'T1-F14-02');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F14-03',
    tier: 1,
    feature: 'F14',
    title: 'Clinical tokens, app-icon-192.png & SVG integrity verified across rendered UI',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await checkAllImagesAndSvgs(page);
        const tokens = await page.getComputedStyles(':root', ['--bg-primary', '--accent-primary', '--clinical-surface']);
        assertEqual(tokens['--bg-primary'].toUpperCase(), '#F4F7FB', 'Missing clinical alabaster --bg-primary');
        assertEqual(tokens['--accent-primary'].toUpperCase(), '#2563EB', 'Missing clinical sapphire --accent-primary');
        await assertZeroRuntimeErrors(page, 'T1-F14-03');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F14-04',
    tier: 1,
    feature: 'F14',
    title: 'Modals & dialogs expose role="dialog" aria-modal="true" and dismiss cleanly',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl, {
        initScripts: ['(() => { Object.defineProperty(navigator, "onLine", { get: () => false, configurable: true }); })();'],
      });
      try {
        // 1. MethodologyModal on WELCOME
        await toggleWelcomeLocale(page, 'en');
        await page.clickText(/17 Peer-Reviewed Studies/i);
        await page.waitForSelector('[role="dialog"][aria-modal="true"]');
        await page.clickText(/^Close$/i);

        // 2. Offline Legal Modal on Paywall
        await page.goto(`${baseUrl}/?atentia_capture_scene=06_paywall_review&lang=en`);
        await page.waitForText(/Terms of Use/i);
        await page.clickText(/Terms of Use/i);
        await page.waitForSelector('[role="dialog"][aria-modal="true"]');
        await page.clickText(/^Close$/i);

        // 3. Confirm Wipe & ArenaGameModal on Dashboard
        await page.goto(`${baseUrl}/`);
        await seedBaselineAndOpenDashboard(page, { locale: 'en', tab: 'SETTINGS' });
        await page.clickText(/Reset All My Data/i);
        await page.waitForSelector('[role="dialog"][aria-modal="true"]');
        await page.clickText(/^Cancel$/i);

        await goToDashboardTab(page, 'EXERCISES');
        await page.clickText(/(Play Now|Start Training|Eğitime Başla|Hemen Oyna)/i, { index: 0 });
        await page.waitForSelector('[role="dialog"][aria-modal="true"]');
        await page.clickText(/^Exit$/i);
        await assertZeroRuntimeErrors(page, 'T1-F14-04');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F14-05',
    tier: 1,
    feature: 'F14',
    title: 'Runtime DOM audit confirms zero .opal-obsidian-card, .opal-cta, Crystal Vault, XP, Sv., or flame markers',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'SHIELD' });
      try {
        for (const tabId of ['SHIELD', 'PROTOCOL', 'EXERCISES', 'RCI_CHART', 'SETTINGS']) {
          await goToDashboardTab(page, tabId);
          await assertZeroOpalOrGamificationInDom(page);
        }
        await assertZeroRuntimeErrors(page, 'T1-F14-05');
      } finally {
        await page.close();
      }
    },
  },
]);
