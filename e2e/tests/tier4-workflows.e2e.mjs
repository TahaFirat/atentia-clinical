import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  inspectGithubWorkflow,
  parsePngMetadata,
  runCliCommand,
  scanRepoForSecrets,
} from '../lib/fsAssertions.mjs';
import {
  assertZeroOpalOrGamificationInDom,
  assertZeroRuntimeErrors,
  buildAtentiaShieldInitScript,
  buildOfflineInitScript,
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
  assertNotMatch,
  defineTests,
} from '../lib/reporters.mjs';
import {
  completePsychometricScale,
  driveCompleteBatteryToPaywall,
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

export default defineTests([
  {
    id: 'T4-01',
    tier: 4,
    feature: 'F4+F6+F7+F8+F9+F11+F12+F14',
    title: 'First-Time Clinical Onboarding & Complete 75s Cognitive Battery to Integrity Report (EN)',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [
          `(() => {
            window.__CAPTURED_DOWNLOADS__ = [];
            if (typeof navigator !== 'undefined') navigator.canShare = () => false;
            const origClick = HTMLAnchorElement.prototype.click;
            HTMLAnchorElement.prototype.click = function () {
              if (this.href && this.href.startsWith('data:image/png')) window.__CAPTURED_DOWNLOADS__.push(this.href);
              return origClick.apply(this, arguments);
            };
          })();`,
          buildAtentiaShieldInitScript({
            platform: 'ios',
            nativePurchases: {
              getProducts: {
                products: [
                  { identifier: 'ch.atentia.clinical.pro.annual', price: 19.99, priceString: '$19.99', currencyCode: 'USD' },
                ],
              },
              purchaseProduct: {
                transactionId: 'tx-t4-01',
                productIdentifier: 'ch.atentia.clinical.pro.annual',
                isActive: true,
                expirationDate: new Date(Date.now() + 3 * 86400000).toISOString(),
              },
            },
          }),
          `(() => {
            const cap = window.Capacitor;
            if (!cap) return;
            cap.PluginHeaders = (cap.PluginHeaders || []).concat([
              { name: 'Filesystem', methods: [{ name: 'writeFile', rtype: 'promise' }] },
              { name: 'Share', methods: [{ name: 'share', rtype: 'promise' }] },
            ]);
            const orig = cap.nativePromise;
            cap.nativePromise = async (pluginName, methodName, options) => {
              if (pluginName === 'Filesystem' && methodName === 'writeFile') {
                if (options && options.data) {
                  window.__CAPTURED_DOWNLOADS__.push('data:image/png;base64,' + options.data);
                }
                return { uri: 'file:///tmp/' + (options?.path || 'slip.png') };
              }
              if (pluginName === 'Share' && methodName === 'share') {
                return { activityType: 'com.apple.UIKit.activity.SaveToCameraRoll' };
              }
              return orig(pluginName, methodName, options);
            };
          })()`,
        ],
      });
      try {
        await toggleWelcomeLocale(page, 'en');
        assertEqual(await page.evalJs(() => document.documentElement.lang), 'en', '<html lang> not en');
        const welcomeTxt = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(welcomeTxt, /\b16\b/, 'WELCOME should cite 16 trainings');
        await page.clickText('25-34', { exact: true });

        await page.clickText(/Start Initial Focus Test/i);
        await waitAndAdvancePostureIntention(page);
        await driveWarmupCanvas(page);
        await driveSartRound(page);
        await drivePvtRound(page);
        await driveTaskSwitchRound(page);
        await resolvePmGate(page, 'SEAL_DIRECT');
        await completePsychometricScale(page, 1);

        // Adjust sliders on TELEMETRY_INPUT
        await page.waitForText(/Daily Screen Time/i);
        await page.clickText(/High \(~130\)/i);
        await submitTelemetry(page, { skip: false });

        // TRANSPARENCY_PAYWALL
        await page.waitForText(/Start My 3-Day Free Trial/i, { timeoutMs: 8000 });
        const pwTxt = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(pwTxt, /\d+\s*ms/, 'Paywall missing median RT hook');
        assertMatch(pwTxt, /24 hours/i, 'Paywall missing 24h cancellation notice');
        await page.clickText(/Start My 3-Day Free Trial/i);

        // INTEGRITY_REPORT
        await page.waitForText(/FOCUS SCORECARD #01/i, { timeoutMs: 8000 });
        await page.clickText(/Advanced Lab Metrics/i);
        await page.clickText(/Share Card/i);
        await page.waitForFn(() => (window.__CAPTURED_DOWNLOADS__ || []).length > 0, [], { timeoutMs: 5000 });
        const href = await page.evalJs(() => window.__CAPTURED_DOWNLOADS__[0]);
        const tmp = path.join(os.tmpdir(), `atentia-t4-01-${Date.now()}.png`);
        fs.writeFileSync(tmp, Buffer.from(href.slice('data:image/png;base64,'.length), 'base64'));
        try {
          const meta = parsePngMetadata(tmp);
          assertEqual(meta.width, 1080, 'Exported Lab Slip width mismatch');
          assertEqual(meta.height, 1920, 'Exported Lab Slip height mismatch');
        } finally {
          fs.rmSync(tmp, { force: true });
        }

        await page.clickText(/Open My Personal Focus Arena/i);
        await page.waitForSelector('nav');
        await assertZeroOpalOrGamificationInDom(page);

        await page.reload();
        await page.waitForText(/(Return to Shield|Open Daily Focus Arena)/i);
        await page.clickText(/(Return to Shield|Open Daily Focus Arena)/i);
        await page.waitForSelector('nav');
        const sessions = await readIndexedDbRecords(page, 'assessmentSessions');
        assertEqual(sessions.length, 1, 'Baseline assessment did not persist across reload');
        await assertZeroRuntimeErrors(page, 'T4-01');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T4-02',
    tier: 4,
    feature: 'F4+F6+F8+F12+F14',
    title: 'Turkish Localization & Clinical Dark Theme Persistence Across Full 5-Tab App Tour',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, {
        locale: 'tr',
        theme: 'light',
        tab: 'SETTINGS',
      });
      try {
        await page.type('input[type="text"]', 'Deniz');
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
                  resolve(g.result?.displayName === 'Deniz');
                };
              };
            });
          },
          [],
          { timeoutMs: 4000 }
        );
        await page.clickText(/2 sa \/ gün/i);
        await page.clickText(/İş Verimliliği/i);
        await page.clickText(/(Koyu Klinik|Klinik Koyu|Gece Teması|Obsidyen Gece)/i);
        await page.waitForFn(() => document.documentElement.getAttribute('data-theme') === 'dark');

        await page.reload();
        await page.waitForFn(
          () => document.documentElement.getAttribute('data-theme') === 'dark' && document.documentElement.lang === 'tr'
        );
        await page.clickText(/(Kalkan & Günlük|Günlük Antrenman Arenasına Dön|Odak Arenasını Aç)/i);
        await page.waitForSelector('nav');

        const bg = await page.getComputedStyles('body', ['background-color']);
        assertEqual(bg['background-color'], 'rgb(11, 18, 32)', 'Clinical Dark bg #0B1220 did not persist');

        const enLeakRx = /\b(Play Now|Start Training|Deep Focus|Focus Shield|Free Basic Plan|Manage Subscription|Reset All My Data)\b/;
        for (const tabId of ['SHIELD', 'PROTOCOL', 'EXERCISES', 'RCI_CHART', 'SETTINGS']) {
          await goToDashboardTab(page, tabId);
          await assertZeroOpalOrGamificationInDom(page);
          const txt = await page.evalJs(() => document.body?.innerText || '');
          assertNotMatch(txt, enLeakRx, `English leak found on TR tab ${tabId}`);
        }

        const profileName = await page.evalJs(() => document.querySelector('input[type="text"]')?.value || '');
        assertEqual(profileName, 'Deniz', 'Display name Deniz did not persist');
        await page.clickText(/Nasıl İptal Edilir/i);
        await page.clickText(/Bilimsel Yöntem ve 17/i);
        await page.waitForSelector('[role="dialog"]');
        await page.clickText(/Kapat/i);

        // Toggle EN -> TR
        await page.clickText(/English \(EN\)/i);
        await page.waitForFn(() => document.documentElement.lang === 'en');
        await page.clickText(/Türkçe \(TR\)/i);
        await page.waitForFn(() => document.documentElement.lang === 'tr');
        await assertZeroRuntimeErrors(page, 'T4-02');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T4-03',
    tier: 4,
    feature: 'F1+F2+F3+F6+F7+F8',
    title: 'Focus Shield End-to-End Session, Schedule Sync & Verified Focus Time Persistence',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [buildAtentiaShieldInitScript({ platform: 'android' })],
      });
      try {
        await seedBaselineAndOpenDashboard(page, { locale: 'en', tab: 'SHIELD' });
        await page.clickText(/Brown Noise/i);
        await page.clickText(/^Off$/i, { index: 0 });
        await page.waitForFn(
          () => (window.__ATENTIA_SHIELD_CALLS__ || []).some((c) => c.method === 'syncSchedules'),
          [],
          { timeoutMs: 4000 }
        );
        await page.clickText(/Start Focus Shield/i);
        await page.waitForText(/End Session/i, { timeoutMs: 4000 });
        await new Promise((r) => setTimeout(r, 1200));

        await page.reload();
        await page.waitForText(/(Return to Shield|Open Daily Focus Arena)/i, { timeoutMs: 10_000 });
        await page.clickText(/(Return to Shield|Open Daily Focus Arena)/i);
        await page.waitForSelector('nav');
        await goToDashboardTab(page, 'SHIELD');
        await page.waitForText(/End Session/i, { timeoutMs: 4000 });

        const keysBeforeStop = await readStorageKeysSnapshot(page);
        assert(
          Boolean(keysBeforeStop['atentia_focus_shield_v1'] && keysBeforeStop['CapacitorStorage.atentia_focus_shield_v1']),
          'FocusShieldStore missing in localStorage or Preferences after reload'
        );
        const stateBeforeStop = JSON.parse(keysBeforeStop['atentia_focus_shield_v1']);
        assert(
          stateBeforeStop.activeSession && stateBeforeStop.activeSession.status === 'active',
          'Active Focus Shield session did not persist across reload #1'
        );
        assert(
          Array.isArray(stateBeforeStop.schedules) && stateBeforeStop.schedules.some((s) => s.enabled === true),
          'Synced schedule did not persist across reload #1'
        );

        await new Promise((r) => setTimeout(r, 1000));
        await page.clickText(/End Session/i);
        await page.waitForText(/Start Focus Shield/i, { timeoutMs: 4000 });

        // Reload again after stopping and assert verifiedFocusSeconds & sessions persisted in FocusShieldStore & UI
        await page.reload();
        await page.waitForText(/(Return to Shield|Open Daily Focus Arena)/i, { timeoutMs: 10_000 });
        await page.clickText(/(Return to Shield|Open Daily Focus Arena)/i);
        await page.waitForSelector('nav');
        await goToDashboardTab(page, 'SHIELD');

        const keysAfterStop = await readStorageKeysSnapshot(page);
        const rawAfterStop = keysAfterStop['atentia_focus_shield_v1'] || keysAfterStop['CapacitorStorage.atentia_focus_shield_v1'];
        assert(rawAfterStop, 'FocusShieldStore missing after post-stop reload #2');
        const stateAfterStop = JSON.parse(rawAfterStop);
        assertEqual(stateAfterStop.activeSession, null, 'activeSession should remain null after post-stop reload #2');
        assertGreaterThan(stateAfterStop.sessions?.length ?? 0, 0, 'Completed FocusSessionRecord did not persist across reload #2');
        assertGreaterThan(stateAfterStop.sessions[0].verifiedFocusSeconds, 0, 'verifiedFocusSeconds must be > 0 after reload #2');
        assert(
          Array.isArray(stateAfterStop.schedules) && stateAfterStop.schedules.some((s) => s.enabled === true),
          'Toggled schedule did not persist across reload #2'
        );
        const shieldTxtAfterReload = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(
          shieldTxtAfterReload,
          /Recent Verified Focus Sessions[\s\S]*\d+[sm]/i,
          'UI Recent Verified Focus Sessions missing persisted session duration after reload #2'
        );

        await assertZeroOpalOrGamificationInDom(page);
        await goToDashboardTab(page, 'PROTOCOL');
        await assertZeroOpalOrGamificationInDom(page);
        await assertZeroRuntimeErrors(page, 'T4-03');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T4-04',
    tier: 4,
    feature: 'F6+F7+F8+F10+F12+F14',
    title: 'All 16 Attention Trainings Discovery, 5-Category Filtering & Multi-Game Completion Loop',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'EXERCISES' });
      try {
        const categories = [
          { pill: /^Attention$/i, expected: 5 },
          { pill: /^Memory$/i, expected: 3 },
          { pill: /^Speed$/i, expected: 4 },
          { pill: /^Agility$/i, expected: 3 },
          { pill: /^Calm & Timer$/i, expected: 1 },
        ];
        for (const cat of categories) {
          await page.clickText(cat.pill);
          const count = await page.evalJs(() =>
            Array.from(document.querySelectorAll('div.app-card, div.clinical-card')).filter((c) =>
              /(Play Now|Start Training|Eğitime Başla|Hemen Oyna)/i.test(c.innerText || '')
            ).length
          );
          assertEqual(count, cat.expected, `Category ${cat.pill} count mismatch`);
        }
        await page.clickText(/All \(16\)/i);

        // Complete 1 training from each of the 5 categories
        const loop = [
          { title: 'Schulte Speed Grid', id: 'SCHULTE_GRID' },
          { title: 'Vault Code', id: 'DIGIT_SPAN' },
          { title: 'Cascade Sort', id: 'COLOR_CASCADE' },
          { title: 'Mind Scale', id: 'MIND_SCALE' },
          { title: 'Deep Focus & Breath Studio', id: 'FOCUS_STUDIO' },
        ];
        for (const g of loop) {
          await page.evalJs((t) => {
            const card = Array.from(document.querySelectorAll('div.app-card, div.clinical-card')).find((c) =>
              (c.innerText || '').includes(t)
            );
            card?.querySelector('button')?.click();
          }, g.title);
          await playWaveGameToCompletion(page, g.id);
          await assertZeroOpalOrGamificationInDom(page);
          await page.clickText(/Save & Continue/i);
          await page.waitForSelector('nav');
        }

        await goToDashboardTab(page, 'RCI_CHART');
        await page.reload();
        await page.waitForFn(() => (document.body?.innerText || '').trim().length > 0);
        await page.clickText(/(Return to Shield|Open Daily Focus Arena)/i);
        await page.waitForSelector('nav');
        await goToDashboardTab(page, 'RCI_CHART');

        const exRecords = await readIndexedDbRecords(page, 'exerciseSessions');
        assertEqual(exRecords.length, 5, 'Expected exactly 5 completed ExerciseSessionRecords');
        const statsTxt = await page.evalJs(() => document.body?.innerText || '');
        assertIncludes(statsTxt, 'Schulte Speed Grid', 'Stats missing Schulte');
        assertIncludes(statsTxt, 'Vault Code (Digit Span)', 'Stats missing DigitSpan');
        assertIncludes(statsTxt, 'Cascade Sort (Speed)', 'Stats missing ColorCascade');
        assertIncludes(statsTxt, 'Mind Scale (Math Agility)', 'Stats missing MindScale');
        assertIncludes(statsTxt, 'Deep Focus & Breath Studio', 'Stats missing FocusStudio');
        await assertZeroRuntimeErrors(page, 'T4-04');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T4-05',
    tier: 4,
    feature: 'F7+F8+F9+F12+F14',
    title: 'Longitudinal Retest & RCI Progress Curve Workflow (Session #1 -> Session #2)',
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
                    transactionId: 'tx-t4-05',
                    isActive: true,
                    expirationDate: new Date(Date.now() + 14 * 86400000).toISOString(),
                  },
                ],
              },
            },
          }),
        ],
      });
      try {
        // Session #1
        await driveCompleteBatteryToPaywall(page, { locale: 'en', pmMode: 'SEAL_DIRECT', skipTelemetry: true });
        await page.waitForText(/FOCUS SCORECARD #01/i, { timeoutMs: 8000 });
        await page.clickText(/Open My Personal Focus Arena/i);
        await page.waitForSelector('nav');
        await goToDashboardTab(page, 'RCI_CHART');
        assertMatch(await page.evalJs(() => document.body?.innerText || ''), /starting score is saved/i, 'Missing 1-session message');

        // Session #2 Retest
        await page.clickText(/Take a New 75s Focus Test/i);
        await driveCompleteBatteryToPaywall(page, {
          locale: 'en',
          pmMode: 'SEAL_DIRECT',
          skipTelemetry: true,
          startOnWelcome: false,
        });
        await page.waitForText(/FOCUS SCORECARD #02/i, { timeoutMs: 8000 });
        assertMatch(await page.evalJs(() => document.body?.innerText || ''), /Weekly Progress Comparison/i, 'Report #02 missing RCI banner');
        await page.clickText(/Return to Focus Arena|Open My Personal Focus Arena/i);
        await page.waitForSelector('nav');
        await goToDashboardTab(page, 'RCI_CHART');

        await page.reload();
        await page.waitForFn(() => (document.body?.innerText || '').trim().length > 0);
        await page.clickText(/(Return to Shield|Open Daily Focus Arena)/i);
        await page.waitForSelector('nav');
        await goToDashboardTab(page, 'RCI_CHART');

        const chart = await page.evalJs(() => ({
          circles: document.querySelectorAll('svg[role="img"] circle').length,
          polylines: document.querySelectorAll('svg[role="img"] polyline').length,
        }));
        assertEqual(chart.circles, 2, 'Expected 2 SVG plot points after Session #2');
        assertEqual(chart.polylines, 1, 'Expected polyline connecting Session #1 and #2');
        await assertZeroRuntimeErrors(page, 'T4-05');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T4-06',
    tier: 4,
    feature: 'F8+F10+F11+F12+F14',
    title: 'Free-Tier Gating, Paywall Purchase/Restore & 1-Tap Subscription Management (ch.atentia.clinical)',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [
          buildOfflineInitScript(),
          buildAtentiaShieldInitScript({
            platform: 'ios',
            nativePurchases: {
              getProducts: {
                products: [
                  { identifier: 'ch.atentia.clinical.pro.annual', price: 19.99, priceString: '$19.99', currencyCode: 'USD' },
                  { identifier: 'ch.atentia.clinical.pro.monthly', price: 3.99, priceString: '$3.99', currencyCode: 'USD' },
                ],
              },
              getPurchases: {
                purchases: [
                  {
                    productIdentifier: 'ch.atentia.clinical.pro.annual',
                    transactionId: 'tx-t4-06-restored',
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
        await seedCustomDashboardState(page, { locale: 'en', tab: 'EXERCISES', hasProEntitlement: false });
        // Free SCHULTE_GRID works
        await page.evalJs(() => {
          const card = Array.from(document.querySelectorAll('div.app-card, div.clinical-card')).find((c) =>
            (c.innerText || '').includes('Schulte Speed Grid')
          );
          card?.querySelector('button')?.click();
        });
        await page.waitForText(/(Got It, Play Now|Got It, Start Training|Anladım, Başlat)/i);
        await page.clickText(/^Exit$/i);

        // Pro STROOP_CLASH opens Paywall
        await page.evalJs(() => {
          const card = Array.from(document.querySelectorAll('div.app-card, div.clinical-card')).find((c) =>
            (c.innerText || '').includes('Color Clash')
          );
          card?.querySelector('button')?.click();
        });
        await page.waitForText(/Annual Super Value/i);
        await page.clickText(/Monthly Flexible/i);
        await page.clickText(/Terms of Use/i);
        await page.waitForSelector('[role="dialog"]');
        await page.clickText(/^Close$/i);

        await page.clickText(/^Restore$/i, { index: 0 });
        await page.waitForText(/FOCUS SCORECARD #0\d/i, { timeoutMs: 8000 });
        await page.clickText(/Return to Focus Arena|Open My Personal Focus Arena/i);
        await goToDashboardTab(page, 'SETTINGS');

        const profileTxt = await page.evalJs(() => document.body?.innerText || '');
        assertIncludes(profileTxt, 'Atentia Pro Active', 'Pro badge not updated after restore');
        await page.clickText(/How to Cancel\?/i);
        await page.clickText(/Manage Subscription \/ 1-Tap Cancel/i);
        await new Promise((r) => setTimeout(r, 150));
        const billingCalls = await page.evalJs(() => window.__ATENTIA_BILLING_CALLS__ || []);
        assert(
          billingCalls.some((c) => c.method === 'manageSubscriptions'),
          'NativePurchases.manageSubscriptions() not invoked on 1-Tap Cancel'
        );
        await assertZeroRuntimeErrors(page, 'T4-06');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T4-07',
    tier: 4,
    feature: 'F7+F9+F12+F14',
    title: 'Negative & Recovery Edge Workflow (Background Interruption, PM Decoy Self-Correction & Offline OCR Fallback)',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [buildOfflineInitScript()],
      });
      try {
        await toggleWelcomeLocale(page, 'en');
        await page.clickText(/Start Initial Focus Test/i);
        await page.waitForText(/One Simple Rule/i);
        assert(
          await page.evalJs(() => Boolean(document.querySelector('footer button')?.disabled)),
          'POSTURE_INTENTION should block click < 1.8s'
        );
        await waitAndAdvancePostureIntention(page);
        await driveWarmupCanvas(page);

        // Start SART & interrupt with visibilitychange hidden
        await page.clickText(/Got It, Start Round/i);
        await page.waitForSelector('canvas.chronometry-surface', { timeoutMs: 8000 });
        await page.evalJs(() => {
          Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
          document.dispatchEvent(new Event('visibilitychange'));
          Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
        });
        await page.waitForText(/cleanly reset/i, { timeoutMs: 4000 });

        // Restart SART cleanly and complete rest of battery
        await driveSartRound(page);
        await drivePvtRound(page);
        await driveTaskSwitchRound(page);

        // Tap decoy then self-correct to [■] within 1.2s -> FAIL_CORRECTED
        await resolvePmGate(page, 'DECOY_SELF_CORRECT');
        await completePsychometricScale(page, 2);

        // Offline OCR fallback + slider auto-adjust
        await page.waitForText(/Daily Screen Time/i);
        await page.clickText(/Upload Screenshot/i);
        await page.evalJs(() => {
          const input = document.querySelector('input[type="file"]');
          if (!input) return;
          const dt = new DataTransfer();
          dt.items.add(new File(['offline-fake'], 'ss.png', { type: 'image/png' }));
          input.files = dt.files;
          input.dispatchEvent(new Event('change', { bubbles: true }));
        });
        await page.waitForText(/(Could not read the image|Daily Total Screen Time)/i, { timeoutMs: 5000 });
        await submitTelemetry(page, { skip: false });
        await page.waitForText(/Your First Test Results Are Ready|Your Focus Snapshot Is Ready|FOCUS SCORECARD|Average Reaction Speed/i, { timeoutMs: 8000 });

        const sessions = await readIndexedDbRecords(page, 'assessmentSessions');
        assertEqual(sessions[0]?.report?.prospectiveMemory?.status, 'FAIL_SELF_CORRECTED', 'Expected FAIL_SELF_CORRECTED PM status');
        await assertZeroRuntimeErrors(page, 'T4-07');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T4-08',
    tier: 4,
    feature: 'F3+F6+F7+F8+F11',
    title: 'GDPR/KVKK Atomic Data Erasure & Clean Re-Onboarding (wipeAllUserData)',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await seedCustomDashboardState(page, {
          locale: 'en',
          theme: 'dark',
          tab: 'SETTINGS',
          hasProEntitlement: true,
          displayName: 'Alex',
          exerciseHistory: [
            {
              id: 'ex-gdpr-1',
              dayNumber: 1,
              exerciseType: 'SCHULTE_GRID',
              durationSec: 45,
              primaryScorePercent: 92,
              metrics: { scorePoints: 400 },
              completedAtEpochMs: Date.now() - 2000,
            },
            {
              id: 'ex-gdpr-2',
              dayNumber: 1,
              exerciseType: 'DIGIT_SPAN',
              durationSec: 30,
              primaryScorePercent: 85,
              metrics: { scorePoints: 320 },
              completedAtEpochMs: Date.now() - 1000,
            },
          ],
          focusShieldState: {
            version: 1,
            selectedAppIds: ['INSTAGRAM', 'TIKTOK'],
            selectedDurationMin: 45,
            strictMode: false,
            selectedSoundscape: 'BROWN_NOISE',
            schedules: [],
            activeSession: null,
            sessions: [],
            updatedAtMs: Date.now(),
          },
        });

        // Cancel once -> data remains intact
        await page.clickText(/Reset All My Data/i);
        await page.waitForSelector('[role="dialog"]');
        await page.clickText(/^Cancel$/i);
        assertEqual((await readIndexedDbRecords(page, 'exerciseSessions')).length, 2, 'Cancel deleted exerciseSessions');

        // Confirm final wipe
        await page.clickText(/Reset All My Data/i);
        await page.waitForSelector('[role="dialog"]');
        await page.clickText(/Yes, Delete Everything/i);
        await page.waitForText(/Start Initial Focus Test/i, { timeoutMs: 6000 });
        await new Promise((r) => setTimeout(r, 250));
        await page.reload();
        await page.waitForText(/(Start Initial Focus Test|75s Focus|İlk Odak Testine Başla)/i);
        const welcomeTxt = await page.evalJs(() => document.body?.innerText || '');
        assertNotMatch(welcomeTxt, /Return to Shield|View My Focus Scorecard|Open Daily Focus Arena/i, 'Resume/Report buttons remained after GDPR wipe');
        const counts = await readIndexedDbCounts(page);
        assertEqual(counts.assessmentSessions || 0, 0, 'assessmentSessions not 0');
        assertEqual(counts.exerciseSessions || 0, 0, 'exerciseSessions not 0');
        assertEqual(counts.protocolDays || 0, 0, 'protocolDays not 0');
        assertEqual(counts.entitlementCache || 0, 0, 'entitlementCache not 0');
        const keys = await readStorageKeysSnapshot(page);
        assertEqual(Object.keys(keys).filter((k) => /atentia_focus_shield|entitlement/i.test(k)).length, 0, 'Shield/billing cache keys survived wipe');
        await assertZeroRuntimeErrors(page, 'T4-08');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T4-09',
    tier: 4,
    feature: 'F1+F2+F5+F13+F15',
    title: 'Full Web Build, Capacitor Sync, Android Gradle & Release-Safety Verification Pipeline',
    fn: async ({ rootDir, skipHeavyCli }) => {
      const tc = runCliCommand('npm', ['run', 'typecheck'], { cwd: rootDir, timeoutMs: 60_000 });
      assertEqual(tc.exitCode, 0, `npm run typecheck failed:\n${tc.stdout}\n${tc.stderr}`);

      const tst = runCliCommand('npm', ['test'], { cwd: rootDir, timeoutMs: 60_000 });
      assertEqual(tst.exitCode, 0, `npm test failed:\n${tst.stdout}\n${tst.stderr}`);

      if (!skipHeavyCli) {
        const bld = runCliCommand('npm', ['run', 'build'], { cwd: rootDir, timeoutMs: 120_000 });
        assertEqual(bld.exitCode, 0, `npm run build failed:\n${bld.stdout}\n${bld.stderr}`);

        const cap = runCliCommand('npx', ['cap', 'sync'], { cwd: rootDir, timeoutMs: 120_000 });
        assertEqual(cap.exitCode, 0, `npx cap sync failed:\n${cap.stdout}\n${cap.stderr}`);

        const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
        const grd = runCliCommand(gradlew, ['testDebugUnitTest', 'assembleDebug'], {
          cwd: path.join(rootDir, 'android'),
          timeoutMs: 240_000,
        });
        assertEqual(grd.exitCode, 0, `Android Gradle build/test failed:\n${grd.stdout}\n${grd.stderr}`);
      }

      const wf = inspectGithubWorkflow(path.join(rootDir, '.github', 'workflows', 'ios-build.yml'));
      assert(!wf.triggersPushToMain && !wf.triggersPullRequest, 'ios-build.yml unsafe upload trigger threatens ASC Build #7');
      if (wf.hasAltoolUpload) {
        assert(wf.hasUploadGate, 'ios-build.yml ASC upload lacks explicit opt-in input guard');
        assert(wf.uploadDefaultSafe, 'ios-build.yml confirm_asc_upload default is unsafe');
      }
      const scan = scanRepoForSecrets(rootDir);
      assertEqual(scan.forbiddenFiles.length, 0, `Forbidden cert/secret files: ${scan.forbiddenFiles.join(', ')}`);
      assertEqual(scan.secretHits.length, 0, `Secret hits: ${JSON.stringify(scan.secretHits)}`);

      const checklistPath = path.join(rootDir, 'docs', 'DEVICE_VERIFICATION_CHECKLIST.md');
      assert(fs.existsSync(checklistPath), 'Missing docs/DEVICE_VERIFICATION_CHECKLIST.md');
      const md = fs.readFileSync(checklistPath, 'utf8');
      assertIncludes(md, 'U3YT2CXH58', 'Checklist missing iOS Team U3YT2CXH58');
      assertIncludes(md, 'ShieldOverlayActivity', 'Checklist missing Android ShieldOverlayActivity');
    },
  },
]);
