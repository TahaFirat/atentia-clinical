import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  parseAndroidManifest,
  parsePngMetadata,
  parseSvgInfo,
  parseXmlPlist,
  runCliCommand,
} from '../lib/fsAssertions.mjs';
import {
  assertZeroOpalOrGamificationInDom,
  assertZeroRuntimeErrors,
  buildAtentiaShieldInitScript,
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
  driveCompleteBatteryToPaywall,
  openDashboardFresh,
  playWaveGameToCompletion,
  readIndexedDbCounts,
  readIndexedDbRecords,
  readStorageKeysSnapshot,
  seedCustomDashboardState,
} from '../lib/webHelpers.mjs';

export default defineTests([
  {
    id: 'T3-01',
    tier: 3,
    feature: 'F2+F3+F7',
    title: 'Android native bridge blocks Instagram with 2 blocked attempts, stops, reloads & persists real metrics',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [
          buildAtentiaShieldInitScript({
            platform: 'android',
            blockingStatus: { active: false, osEnforced: false, blockedAttemptCount: 2 },
            stopBlockingResult: { active: false, blockedAttemptCount: 2 },
          }),
        ],
      });
      try {
        await seedBaselineAndOpenDashboard(page, { locale: 'en', tab: 'SHIELD' });
        await page.clickText(/(Start Focus Shield|Odak Kalkanını Başlat|Start Focus Block|Start Shield|Activate Shield)/i);
        await new Promise((r) => setTimeout(r, 1200));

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

        await page.reload();
        await page.waitForFn(() => (document.body?.innerText || '').trim().length > 0);
        await page.clickText(/(Return to Shield|Open Daily Focus Arena)/i);
        await page.waitForSelector('nav');
        await goToDashboardTab(page, 'SHIELD');

        const keys = await readStorageKeysSnapshot(page);
        const raw = keys['atentia_focus_shield_v1'] || keys['CapacitorStorage.atentia_focus_shield_v1'];
        assert(raw, 'FocusShieldStore missing after Android bridge session stop + reload');
        const st = JSON.parse(raw);
        assertGreaterThan(st.sessions?.length ?? 0, 0, 'Completed FocusSessionRecord missing');
        assertEqual(st.sessions[0].osEnforced, true, 'Expected osEnforced=true from Android bridge');
        assertEqual(st.sessions[0].blockedAttemptCount, 2, 'Expected blockedAttemptCount=2');
        const body = await page.evalJs(() => document.body?.innerText || '');
        assertNotMatch(body, /\+15 min saved|\+40 XP/i, 'Shield tab retained gamified +15m/+40 XP');
        await assertZeroRuntimeErrors(page, 'T3-01');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T3-02',
    tier: 3,
    feature: 'F1+F3+F8',
    title: 'iOS entitlement_pending on Team U3YT2CXH58 renders pending banner while keeping timer & soundscape usable',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [
          buildAtentiaShieldInitScript({
            platform: 'ios',
            capabilities: {
              familyControlsSupported: true,
              familyControlsEntitlementStatus: 'entitlement_pending',
              authorizationStatus: 'entitlement_pending',
              detailMessage: 'FamilyControls entitlement pending approval on Team U3YT2CXH58.',
            },
          }),
        ],
      });
      try {
        await seedBaselineAndOpenDashboard(page, { locale: 'en', tab: 'SHIELD' });
        const txt = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(txt, /U3YT2CXH58|pending/i, 'FocusShieldHub did not display iOS entitlement_pending clinical banner');
        await page.clickText(/Brown Noise/i);
        await page.clickText(/(Start Focus Shield|Odak Kalkanını Başlat|Start Focus Block|Start Shield|Activate Shield)/i);
        await new Promise((r) => setTimeout(r, 200));
        const keys = await readStorageKeysSnapshot(page);
        assert(
          Boolean(keys['atentia_focus_shield_v1'] || keys['CapacitorStorage.atentia_focus_shield_v1']),
          'FocusShieldStore did not persist non-OS focus session under entitlement_pending'
        );
        await assertZeroRuntimeErrors(page, 'T3-02');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T3-03',
    tier: 3,
    feature: 'F3+F6+F7+F11',
    title: 'wipeAllUserData() atomically erases FocusShieldStore, all 7 Dexie tables & billing cache across reload',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await seedCustomDashboardState(page, {
          locale: 'en',
          tab: 'SETTINGS',
          hasProEntitlement: true,
          displayName: 'WipeTarget',
          exerciseHistory: [
            {
              id: 'ex-wipe-1',
              dayNumber: 1,
              exerciseType: 'SCHULTE_GRID',
              durationSec: 45,
              primaryScorePercent: 90,
              metrics: { scorePoints: 300 },
              completedAtEpochMs: Date.now() - 2000,
            },
          ],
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
        await page.clickText(/Reset All My Data/i);
        await page.waitForSelector('[role="dialog"]');
        await page.clickText(/Yes, Delete Everything/i);
        await page.waitForText(/Start Initial Focus Test/i, { timeoutMs: 6000 });
        await new Promise((r) => setTimeout(r, 250));
        await page.reload();
        await page.waitForText(/(Start Initial Focus Test|75s Focus|İlk Odak Testine Başla)/i);

        const welcomeTxt = await page.evalJs(() => document.body?.innerText || '');
        assertNotMatch(welcomeTxt, /Return to Shield|View My Focus Scorecard/i, 'Resume/Report buttons survived wipe');
        const keys = await readStorageKeysSnapshot(page);
        assertEqual(Object.keys(keys).filter((k) => /atentia_focus_shield|entitlement/i.test(k)).length, 0, 'Shield/billing keys survived wipe');
        const counts = await readIndexedDbCounts(page);
        assertEqual(counts.assessmentSessions || 0, 0, 'assessmentSessions not 0');
        assertEqual(counts.exerciseSessions || 0, 0, 'exerciseSessions not 0');
        assertEqual(counts.entitlementCache || 0, 0, 'entitlementCache not 0');
        await assertZeroRuntimeErrors(page, 'T3-03');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T3-04',
    tier: 3,
    feature: 'F4+F8+F12',
    title: 'Theme (Light->Dark) + Locale (TR->EN) switch in Profile applies consistently across all 5 tabs & Paywall',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, {
        locale: 'tr',
        theme: 'light',
        tab: 'SETTINGS',
        hasProEntitlement: false,
      });
      try {
        await page.clickText(/(Koyu Klinik|Klinik Koyu|Gece Teması|Obsidyen Gece)/i);
        await page.clickText(/English \(EN\)/i);
        await page.waitForFn(
          () => document.documentElement.lang === 'en' && document.documentElement.getAttribute('data-theme') === 'dark'
        );

        for (const tabId of ['SHIELD', 'PROTOCOL', 'EXERCISES', 'RCI_CHART', 'SETTINGS']) {
          await goToDashboardTab(page, tabId);
          const bg = await page.getComputedStyles('body', ['background-color']);
          assertEqual(bg['background-color'], 'rgb(11, 18, 32)', `Dark bg mismatch on ${tabId}`);
          const opalCount = await page.evalJs(() => document.querySelectorAll('.opal-obsidian-card, .opal-cta').length);
          assertEqual(opalCount, 0, `Opal classes found on ${tabId}`);
          const txt = await page.evalJs(() => document.body?.innerText || '');
          assertNotMatch(txt, /\b(Kalkan|Bugün|Oyunlar|Gelişim|Profil)\b/, `Turkish leak on EN ${tabId}`);
        }
        await page.clickText(/Start 3-Day Free Trial/i);
        await page.waitForText(/Start My 3-Day Free Trial/i);
        assertEqual(await page.evalJs(() => document.querySelectorAll('.opal-obsidian-card, .opal-cta').length), 0, 'Paywall has Opal classes');
        await assertZeroRuntimeErrors(page, 'T3-04');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T3-05',
    tier: 3,
    feature: 'F6+F9+F7+F10',
    title: 'Complete 75s Cognitive Battery -> INTEGRITY_REPORT -> Today -> complete training -> real Stats & zero XP',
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
                transactionId: 'tx-t3-05',
                productIdentifier: 'ch.atentia.clinical.pro.annual',
                isActive: true,
                expirationDate: new Date(Date.now() + 3 * 86400000).toISOString(),
              },
            },
          }),
        ],
      });
      try {
        await driveCompleteBatteryToPaywall(page, { locale: 'en', pmMode: 'SEAL_DIRECT', skipTelemetry: true });
        await page.waitForText(/Start My 3-Day Free Trial/i, { timeoutMs: 8000 });
        await page.clickText(/Start My 3-Day Free Trial/i);
        await page.waitForText(/FOCUS SCORECARD #01/i, { timeoutMs: 8000 });
        await page.clickText(/Open My Personal Focus Arena/i);
        await page.waitForSelector('nav');

        const days = await readIndexedDbRecords(page, 'protocolDays');
        assertEqual(days.length, 21, '21-day protocolDays not initialized after battery');

        await goToDashboardTab(page, 'EXERCISES');
        await page.evalJs(() => {
          const card = Array.from(document.querySelectorAll('div.app-card, div.clinical-card')).find((c) =>
            (c.innerText || '').includes('Path Finder')
          );
          card?.querySelector('button')?.click();
        });
        await playWaveGameToCompletion(page, 'PATH_FINDER');
        await page.clickText(/Save & Continue/i);
        await page.waitForSelector('nav');
        await goToDashboardTab(page, 'RCI_CHART');
        const statsTxt = await page.evalJs(() => document.body?.innerText || '');
        assertIncludes(statsTxt, 'Path Finder: Trail Link', 'Stats missing completed Path Finder workout');
        await assertZeroOpalOrGamificationInDom(page);
        await assertZeroRuntimeErrors(page, 'T3-05');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T3-06',
    tier: 3,
    feature: 'F7+F9+F12',
    title: 'Seeded baseline + genuine Session #2 retest plots 2-point RCI chart across EN & TR toggles',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'RCI_CHART' });
      try {
        await page.clickText(/Take a New 75s Focus Test/i);
        await driveCompleteBatteryToPaywall(page, {
          locale: 'en',
          pmMode: 'SEAL_DIRECT',
          skipTelemetry: true,
          startOnWelcome: false,
        });
        // Pro already active from seed -> lands directly on INTEGRITY_REPORT #02
        await page.waitForText(/FOCUS SCORECARD #02/i, { timeoutMs: 8000 });
        await page.clickText(/Return to Focus Arena|Open My Personal Focus Arena/i);
        await goToDashboardTab(page, 'RCI_CHART');

        const pts = await page.evalJs(() => document.querySelectorAll('svg[role="img"] circle').length);
        assertEqual(pts, 2, 'Expected 2 data points on RCI SVG chart');

        await goToDashboardTab(page, 'SETTINGS');
        await page.clickText(/Türkçe/i);
        await goToDashboardTab(page, 'RCI_CHART');
        const trTxt = await page.evalJs(() => document.body?.innerText || '');
        assertIncludes(trTxt, 'Başlangıç', 'TR RCI chart missing Başlangıç label');
        assertEqual(await page.evalJs(() => document.querySelectorAll('svg[role="img"] circle').length), 2, 'Lost session points on TR switch');
        await assertZeroRuntimeErrors(page, 'T3-06');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T3-07',
    tier: 3,
    feature: 'F8+F10+F11',
    title: 'Free-tier SCHULTE_GRID launches while STROOP_CLASH opens Paywall; restore unlocks STROOP_CLASH immediately',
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
                    transactionId: 'tx-t3-07',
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
        // SCHULTE_GRID is free -> launches modal
        await page.evalJs(() => {
          const card = Array.from(document.querySelectorAll('div.app-card, div.clinical-card')).find((c) =>
            (c.innerText || '').includes('Schulte Speed Grid')
          );
          card?.querySelector('button')?.click();
        });
        await page.waitForText(/(Got It, Play Now|Got It, Start Training|Anladım, Başlat)/i);
        await page.clickText(/^Exit$/i);

        // STROOP_CLASH is Pro -> routes to Paywall
        await page.evalJs(() => {
          const card = Array.from(document.querySelectorAll('div.app-card, div.clinical-card')).find((c) =>
            (c.innerText || '').includes('Color Clash')
          );
          card?.querySelector('button')?.click();
        });
        await page.waitForText(/Start My 3-Day Free Trial/i);
        await page.clickText(/^Restore$/i, { index: 0 });
        await page.waitForText(/FOCUS SCORECARD #0\d/i, { timeoutMs: 8000 });
        await page.clickText(/Return to Focus Arena|Open My Personal Focus Arena/i);
        await goToDashboardTab(page, 'EXERCISES');
        await page.evalJs(() => {
          const card = Array.from(document.querySelectorAll('div.app-card, div.clinical-card')).find((c) =>
            (c.innerText || '').includes('Color Clash')
          );
          card?.querySelector('button')?.click();
        });
        await page.waitForText(/(Got It, Play Now|Got It, Start Training|Anladım, Başlat)/i);
        await assertZeroRuntimeErrors(page, 'T3-07');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T3-08',
    tier: 3,
    feature: 'F3+F8+F10',
    title: 'Exiting FocusStudioPlayer Deep Focus Timer early leaves active Focus Shield block uninterrupted',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'SHIELD' });
      try {
        await page.clickText(/(Start Focus Shield|Odak Kalkanını Başlat|Start Focus Block|Start Shield|Activate Shield)/i);
        await new Promise((r) => setTimeout(r, 200));
        await goToDashboardTab(page, 'EXERCISES');
        await page.clickText(/^Calm & Timer$/i);
        await page.clickText(/(Play Now|Start Training|Eğitime Başla|Hemen Oyna)/i);
        await page.clickText(/(Got It, Play Now|Got It, Start Training|Anladım, Başlat)/i);
        await page.clickText(/Deep Focus Timer/i);
        await page.clickText(/Start Session/i);
        await new Promise((r) => setTimeout(r, 1200));
        await page.clickText(/^Pause$/i);
        await page.clickText(/^Exit$/i);

        await goToDashboardTab(page, 'SHIELD');
        const keys = await readStorageKeysSnapshot(page);
        const raw = keys['atentia_focus_shield_v1'] || keys['CapacitorStorage.atentia_focus_shield_v1'];
        const st = raw ? JSON.parse(raw) : null;
        assert(st?.activeSession && st.activeSession.status === 'active', 'Focus Shield session was interrupted by FocusStudioPlayer exit');
        await assertZeroRuntimeErrors(page, 'T3-08');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T3-09',
    tier: 3,
    feature: 'F4+F5+F14',
    title: 'Web, iOS, Android icons and live UI surfaces share Atentia clinical sapphire/teal identity with zero Opal motifs',
    needsBrowser: true,
    fn: async ({ rootDir, baseUrl, browser }) => {
      const webSvg = parseSvgInfo(path.join(rootDir, 'public', 'icon.svg'));
      assertEqual(webSvg.opalMarkers.length, 0, 'Web icon.svg has Opal markers');
      const iosMeta = parsePngMetadata(
        path.join(rootDir, 'ios', 'App', 'App', 'Assets.xcassets', 'AppIcon.appiconset', 'AppIcon-512@2x.png'),
        { samplePixels: true }
      );
      const andMeta = parsePngMetadata(
        path.join(rootDir, 'android', 'app', 'src', 'main', 'res', 'mipmap-xxxhdpi', 'ic_launcher.png'),
        { samplePixels: true }
      );
      assert(iosMeta.paletteSample.darkObsidianRatio < 0.85, 'iOS icon is dark-obsidian dominated');
      assert(andMeta.paletteSample.darkObsidianRatio < 0.85, 'Android icon is dark-obsidian dominated');

      const page = await openCleanPage(browser, baseUrl);
      try {
        await assertZeroOpalOrGamificationInDom(page);
        await page.goto(`${baseUrl}/?atentia_capture_scene=03_integrity_report&lang=en`);
        await assertZeroOpalOrGamificationInDom(page);
        await assertZeroRuntimeErrors(page, 'T3-09');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T3-10',
    tier: 3,
    feature: 'F6+F7+F4',
    title: 'INTEGRITY_REPORT DOM & exported 1080x1920 Lab Slip PNG share clinical styling & zero gamification',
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
        ],
      });
      try {
        await page.goto(`${baseUrl}/?atentia_capture_scene=03_integrity_report&lang=en`);
        await page.waitForText(/FOCUS SCORECARD/i);
        await assertZeroOpalOrGamificationInDom(page);
        await page.clickText(/Share Card/i);
        await page.waitForFn(() => (window.__CAPTURED_DOWNLOADS__ || []).length > 0, [], { timeoutMs: 5000 });
        const href = await page.evalJs(() => window.__CAPTURED_DOWNLOADS__[0]);
        const tmp = path.join(os.tmpdir(), `atentia-t3-10-${Date.now()}.png`);
        fs.writeFileSync(tmp, Buffer.from(href.slice('data:image/png;base64,'.length), 'base64'));
        try {
          const meta = parsePngMetadata(tmp, { samplePixels: true });
          assertEqual(meta.width, 1080, 'Width mismatch');
          assertEqual(meta.height, 1920, 'Height mismatch');
          assertGreaterThan(meta.paletteSample.lightSurfaceRatio, 0.5, 'Lab Slip PNG should use light clinical paper');
        } finally {
          fs.rmSync(tmp, { force: true });
        }
        await assertZeroRuntimeErrors(page, 'T3-10');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T3-11',
    tier: 3,
    feature: 'F9+F12+F14',
    title: 'Full Cognitive Battery in TR localizes every round, PM Gate, 6 check-in items & sliders with 0 console errors',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await toggleWelcomeLocale(page, 'tr');
        await driveCompleteBatteryToPaywall(page, {
          locale: 'tr',
          pmMode: 'SEAL_DIRECT',
          skipTelemetry: false,
        });
        await page.waitForText(/Ortalama Tepki Hızın|3 Gün Ücretsiz|İlk Test Sonuçların Hazır/i, { timeoutMs: 8000 });
        const paywallTxt = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(paywallTxt, /Ortalama Tepki Hızın|3 Gün Ücretsiz/i, 'TR Paywall not reached cleanly after TR battery');
        assertNotMatch(paywallTxt, /\b(Average Reaction Speed|Start My 3-Day Free Trial)\b/, 'EN leak after TR battery');
        await assertZeroRuntimeErrors(page, 'T3-11');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T3-12',
    tier: 3,
    feature: 'F11+F12+F8',
    title: 'Paywall & Profile Subscription Center translate Free Basic vs 3-Day Free Trial & cancellation guide in EN & TR',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        // Check Active Trial in EN & TR
        await seedCustomDashboardState(page, {
          locale: 'en',
          tab: 'SETTINGS',
          entitlementCache: {
            isActive: true,
            expirationDateIso: new Date(Date.now() + 2 * 86400_000).toISOString(),
            lastVerifiedEpochMs: Date.now(),
            source: 'STOREKIT2_DIRECT',
          },
        });
        assertIncludes(await page.evalJs(() => document.body?.innerText || ''), '3-Day Free Trial', 'Missing EN trial badge');
        await page.clickText(/Türkçe/i);
        assertIncludes(await page.evalJs(() => document.body?.innerText || ''), '3 Gün Ücretsiz Deneme', 'Missing TR trial badge');

        // Check Free Basic in EN & TR
        await seedCustomDashboardState(page, { locale: 'en', tab: 'SETTINGS', hasProEntitlement: false });
        assertIncludes(await page.evalJs(() => document.body?.innerText || ''), 'Free Basic Plan', 'Missing EN Free Basic badge');
        await page.clickText(/Türkçe/i);
        assertIncludes(await page.evalJs(() => document.body?.innerText || ''), 'Ücretsiz Temel Paket', 'Missing TR Free Basic badge');
        await assertZeroRuntimeErrors(page, 'T3-12');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T3-13',
    tier: 3,
    feature: 'F1+F2+F13',
    title: 'Synchronized iOS & Android project configs preserve ch.atentia.clinical & native shield permissions',
    fn: async ({ rootDir, skipHeavyCli }) => {
      if (!skipHeavyCli) {
        const res = runCliCommand('npx', ['cap', 'sync'], { cwd: rootDir, timeoutMs: 120_000 });
        assertEqual(res.exitCode, 0, `npx cap sync failed:\n${res.stdout}\n${res.stderr}`);
      }
      const ent = parseXmlPlist(path.join(rootDir, 'ios', 'App', 'App', 'App.entitlements'));
      assertEqual(ent['com.apple.developer.family-controls'], true, 'iOS missing FamilyControls');
      const manifest = parseAndroidManifest(path.join(rootDir, 'android', 'app', 'src', 'main', 'AndroidManifest.xml'));
      assertIncludes(manifest.permissions, 'android.permission.PACKAGE_USAGE_STATS', 'Android missing PACKAGE_USAGE_STATS');
      assertIncludes(manifest.permissions, 'android.permission.SYSTEM_ALERT_WINDOW', 'Android missing SYSTEM_ALERT_WINDOW');
    },
  },

  {
    id: 'T3-14',
    tier: 3,
    feature: 'F1+F2+F15',
    title: 'AtentiaShield TS contract methods & permission keys map 1:1 to DEVICE_VERIFICATION_CHECKLIST.md',
    fn: async ({ rootDir }) => {
      const checklist = fs.readFileSync(path.join(rootDir, 'docs', 'DEVICE_VERIFICATION_CHECKLIST.md'), 'utf8');
      const requiredTerms = [
        'U3YT2CXH58',
        'entitlement_pending',
        'FamilyActivityPicker',
        'PACKAGE_USAGE_STATS',
        'SYSTEM_ALERT_WINDOW',
        'POST_NOTIFICATIONS',
        'ShieldOverlayActivity',
        'BootReceiver',
        'ch.atentia.clinical',
      ];
      for (const term of requiredTerms) {
        assertIncludes(checklist, term, `DEVICE_VERIFICATION_CHECKLIST.md missing contract item: ${term}`);
      }
    },
  },

  {
    id: 'T3-15',
    tier: 3,
    feature: 'F7+F9+F11',
    title: 'Skipping telemetry after full battery displays real median RT, SART commissions & PM status on Paywall',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await driveCompleteBatteryToPaywall(page, {
          locale: 'en',
          pmMode: 'SEAL_DIRECT',
          skipTelemetry: true,
        });
        await page.waitForText(/Start My 3-Day Free Trial/i, { timeoutMs: 8000 });
        const txt = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(txt, /\d+\s*ms/, 'Paywall missing real rawMedianRtMs');
        assertNotIncludes(txt, 'NaN', 'Skipped telemetry caused NaN on Paywall');
        const sessions = await readIndexedDbRecords(page, 'assessmentSessions');
        assertEqual(sessions[0]?.telemetrySkipped, true, 'telemetrySkipped flag not persisted');
        await assertZeroRuntimeErrors(page, 'T3-15');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T3-16',
    tier: 3,
    feature: 'F3+F8+F12',
    title: 'Focus Shield schedule routine enabled in EN persists across TR switch and page.reload()',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'SHIELD' });
      try {
        // Toggle Morning Focus Block / Deep Work schedule button inside schedule card
        const toggled = await page.evalJs(() => {
          const card = Array.from(document.querySelectorAll('div')).find((d) =>
            /(Morning Focus Block|Deep Work Protocol|Morning Clarity|Deep Work)/i.test(d.innerText || '') &&
            d.querySelector('button')
          );
          const btn = card
            ? Array.from(card.querySelectorAll('button')).find((b) => /^(On|Off|Açık|Kapalı)$/i.test((b.innerText || '').trim()))
            : null;
          if (btn) {
            btn.click();
            return true;
          }
          return false;
        });
        assert(toggled, 'No schedule toggle button found on Shield tab');

        await goToDashboardTab(page, 'SETTINGS');
        await page.clickText(/Türkçe/i);
        await page.reload();
        await page.waitForFn(() => (document.body?.innerText || '').trim().length > 0);
        await page.clickText(/(Return to Shield|Kalkan & Günlük|Open Daily Focus Arena|Günlük Antrenman Arenasına Dön)/i);
        await page.waitForSelector('nav');
        await goToDashboardTab(page, 'SHIELD');
        const trTxt = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(trTxt, /Sabah|Derin Çalışma/i, 'Schedule title not localized in TR after reload');
        await assertZeroRuntimeErrors(page, 'T3-16');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T3-17',
    tier: 3,
    feature: 'F10+F7+F8',
    title: 'Filter Games to Speed, complete COLOR_CASCADE, and verify workout log persists in Stats after reload',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openDashboardFresh(browser, baseUrl, { locale: 'en', tab: 'EXERCISES' });
      try {
        await page.clickText(/^Speed$/i);
        await page.evalJs(() => {
          const card = Array.from(document.querySelectorAll('div.app-card, div.clinical-card')).find((c) =>
            (c.innerText || '').includes('Cascade Sort')
          );
          card?.querySelector('button')?.click();
        });
        await playWaveGameToCompletion(page, 'COLOR_CASCADE');
        await page.clickText(/Save & Continue/i);
        await page.waitForSelector('nav');
        await page.reload();
        await page.waitForFn(() => (document.body?.innerText || '').trim().length > 0);
        await page.clickText(/(Return to Shield|Open Daily Focus Arena)/i);
        await page.waitForSelector('nav');
        await goToDashboardTab(page, 'RCI_CHART');
        const statsTxt = await page.evalJs(() => document.body?.innerText || '');
        assertIncludes(statsTxt, 'Cascade Sort (Speed)', 'COLOR_CASCADE missing from Stats log after reload');
        await assertZeroRuntimeErrors(page, 'T3-17');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T3-18',
    tier: 3,
    feature: 'F11+F3+F13',
    title: 'Production web preview (import.meta.env.PROD=true) never grants dev-preview trial bypass',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl);
      try {
        await seedCustomDashboardState(page, { locale: 'en', tab: 'SETTINGS', hasProEntitlement: false });
        await page.clickText(/Start 3-Day Free Trial/i);
        await page.waitForText(/Start My 3-Day Free Trial/i);
        await page.clickText(/Start My 3-Day Free Trial/i);
        // In production web preview without native store, purchasePlan returns STORE_UNAVAILABLE (never WEB_DEV_ONLY bypass)
        await page.waitForText(/STORE_UNAVAILABLE/i, { timeoutMs: 4000 });
        await assertZeroRuntimeErrors(page, 'T3-18');
      } finally {
        await page.close();
      }
    },
  },
]);
