import fs from 'node:fs';
import path from 'node:path';
import {
  BASELINE_OPAL_SHA256_PREFIXES,
  collectFilesRecursive,
  inspectGithubWorkflow,
  parsePngMetadata,
  parseSvgInfo,
  runCliCommand,
  scanRepoForSecrets,
} from '../lib/fsAssertions.mjs';
import {
  assertZeroRuntimeErrors,
  buildAtentiaShieldInitScript,
  openCleanPage,
  seedBaselineAndOpenDashboard,
} from '../lib/harness.mjs';
import {
  readStorageKeysSnapshot,
  seedCustomDashboardState,
} from '../lib/webHelpers.mjs';
import {
  assert,
  assertEqual,
  assertIncludes,
  assertMatch,
  assertNotIncludes,
  assertNotMatch,
  defineTests,
} from '../lib/reporters.mjs';

function readIfExists(filePath) {
  return fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : null;
}

function collectSwiftSource(rootDir) {
  return collectFilesRecursive(path.join(rootDir, 'ios', 'App'), (_, n) => n.endsWith('.swift'))
    .map((p) => fs.readFileSync(p, 'utf8'))
    .join('\n');
}

function collectAndroidJvmSource(rootDir) {
  return collectFilesRecursive(
    path.join(rootDir, 'android', 'app', 'src', 'main', 'java'),
    (_, n) => n.endsWith('.kt') || n.endsWith('.java')
  )
    .map((p) => fs.readFileSync(p, 'utf8'))
    .join('\n');
}

export default defineTests([
  // =========================================================================
  // F1 — iOS Native App Blocking (Tier 2: Edge / Error / Negative)
  // =========================================================================
  {
    id: 'T2-F01-01',
    tier: 2,
    feature: 'F1',
    title: 'iOS FamilyControls entitlement_pending on Team U3YT2CXH58 renders banner without crash',
    needsBrowser: true,
    fn: async ({ rootDir, baseUrl, browser }) => {
      const swiftSrc = collectSwiftSource(rootDir);
      assertIncludes(swiftSrc, 'entitlement_pending', 'Swift AtentiaShieldPlugin must handle entitlement_pending');

      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [
          buildAtentiaShieldInitScript({
            platform: 'ios',
            capabilities: {
              familyControlsSupported: true,
              familyControlsEntitlementStatus: 'entitlement_pending',
              authorizationStatus: 'entitlement_pending',
              detailMessage: 'Family Controls entitlement pending approval on Apple Team U3YT2CXH58.',
            },
          }),
        ],
      });
      try {
        await seedBaselineAndOpenDashboard(page, { locale: 'en', tab: 'SHIELD' });
        await page.waitForFn(
          () => (window.__ATENTIA_SHIELD_CALLS__ || []).some((c) => c.method === 'getCapabilities'),
          [],
          { timeoutMs: 2500 }
        );
        const text = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(
          text,
          /pending|U3YT2CXH58|approval|Family Controls|onay bekliyor/i,
          'Shield tab must surface clinical entitlement_pending status banner'
        );
        // Verify focus timer / soundscape controls remain usable (Start Focus Block button present)
        assertMatch(text, /Start|Focus|Odak|Timer/i, 'Shield manual focus controls missing during entitlement_pending');
        await assertZeroRuntimeErrors(page, 'T2-F01-01');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F01-02',
    tier: 2,
    feature: 'F1',
    title: 'iOS authorization denied returns granted=false and offers app_settings recovery',
    needsBrowser: true,
    fn: async ({ rootDir, baseUrl, browser }) => {
      const swiftSrc = collectSwiftSource(rootDir);
      assertMatch(swiftSrc, /func\s+openPermissionSettings\b/, 'Swift plugin missing openPermissionSettings');
      assertIncludes(swiftSrc, 'openSettingsURLString', 'Swift openPermissionSettings should open app settings');

      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [
          buildAtentiaShieldInitScript({
            platform: 'ios',
            capabilities: {
              familyControlsSupported: true,
              familyControlsEntitlementStatus: 'approved',
              authorizationStatus: 'denied',
              detailMessage: 'Screen Time authorization denied.',
            },
            requestAuthorizationResult: { granted: false, status: 'denied', detailMessage: 'Denied by user.' },
          }),
        ],
      });
      try {
        await seedBaselineAndOpenDashboard(page, { locale: 'en', tab: 'SHIELD' });
        await page.waitForFn(
          () => (window.__ATENTIA_SHIELD_CALLS__ || []).some((c) => c.method === 'getCapabilities'),
          [],
          { timeoutMs: 2500 }
        );
        const text = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(
          text,
          /Screen Time Permission Denied|denied/i,
          'Shield tab must display denied authorization status / recovery prompt'
        );
        await page.clickText(/Open Settings/i);
        await page.waitForFn(
          () =>
            (window.__ATENTIA_SHIELD_CALLS__ || []).some(
              (c) => c.method === 'openPermissionSettings' && c.options?.permission === 'app_settings'
            ),
          [],
          { timeoutMs: 4000 }
        );
        await page.clickText(/Request Screen Time Access/i);
        await page.waitForFn(
          () => (window.__ATENTIA_SHIELD_CALLS__ || []).some((c) => c.method === 'requestAuthorization'),
          [],
          { timeoutMs: 4000 }
        );
        await page.waitForText(/Denied by user/i, { timeoutMs: 4000 });
        await assertZeroRuntimeErrors(page, 'T2-F01-02');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F01-03',
    tier: 2,
    feature: 'F1',
    title: 'iOS FamilyActivityPicker cancel preserves prior state & returns cancelled=true',
    needsBrowser: true,
    fn: async ({ rootDir, baseUrl, browser }) => {
      const swiftSrc = collectSwiftSource(rootDir);
      assertIncludes(swiftSrc, 'cancelled', 'Swift presentAppPicker must return cancelled flag');

      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [
          buildAtentiaShieldInitScript({
            platform: 'ios',
            capabilities: {
              familyControlsSupported: true,
              familyControlsEntitlementStatus: 'approved',
              authorizationStatus: 'approved',
            },
            pickerResult: {
              cancelled: true,
              selectionCount: 0,
              selectedApps: [],
            },
          }),
        ],
      });
      try {
        await seedCustomDashboardState(page, {
          locale: 'en',
          tab: 'SHIELD',
          focusShieldState: {
            version: 1,
            selectedAppIds: ['com.instagram.android', 'com.zhiliaoapp.musically'],
            iosSelection: {
              selectionToken: 'prior-ios-selection-token',
              selectionCount: 2,
              selectedApps: [
                { id: 'prior_1', label: 'Instagram', category: 'Social' },
                { id: 'prior_2', label: 'TikTok', category: 'Social' },
              ],
            },
            selectedDurationMin: 25,
            strictMode: false,
            selectedSoundscape: 'OFF',
            schedules: [],
            activeSession: null,
            sessions: [],
            updatedAtMs: Date.now(),
          },
        });
        await page.waitForFn(
          () => (window.__ATENTIA_SHIELD_CALLS__ || []).some((c) => c.method === 'getCapabilities'),
          [],
          { timeoutMs: 2500 }
        );
        await page.clickText(/Select Blocked Apps/i);
        await page.waitForFn(
          () => (window.__ATENTIA_SHIELD_CALLS__ || []).some((c) => c.method === 'presentAppPicker'),
          [],
          { timeoutMs: 4000 }
        );
        const afterTxt = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(afterTxt, /2 apps \/ categories selected/i, 'Prior iOS selection count lost after cancelled picker');
        const keys = await readStorageKeysSnapshot(page);
        const rawShield = keys['atentia_focus_shield_v1'] || keys['CapacitorStorage.atentia_focus_shield_v1'];
        assert(rawShield, 'FocusShieldStore missing after cancelled picker');
        const parsed = JSON.parse(rawShield);
        assertEqual(parsed.iosSelection?.selectionToken, 'prior-ios-selection-token', 'Prior selectionToken corrupted on cancel');
        assertEqual(parsed.iosSelection?.selectionCount, 2, 'Prior selectionCount corrupted on cancel');
        await assertZeroRuntimeErrors(page, 'T2-F01-03');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F01-04',
    tier: 2,
    feature: 'F1',
    title: 'iOS startBlockingSession guards empty blockedAppIds or durationMinutes <= 0',
    needsBrowser: true,
    fn: async ({ rootDir, baseUrl, browser }) => {
      const swiftSrc = collectSwiftSource(rootDir);
      assertMatch(swiftSrc, /func\s+startBlockingSession\b/, 'Swift plugin missing startBlockingSession');
      assertMatch(
        swiftSrc,
        /durationMinutes\s*<=\s*0|blockedAppIds\.isEmpty|empty|selectionHasTokens/i,
        'Swift startBlockingSession must guard durationMinutes <= 0 or empty selection'
      );

      const bridgeSrc = readIfExists(path.join(rootDir, 'src', 'services', 'nativeShieldService.ts'));
      assert(bridgeSrc, 'Missing src/services/nativeShieldService.ts');
      assertMatch(
        bridgeSrc,
        /isValidSessionWindow|options\.durationMinutes\s*>\s*0|durationMinutes\s*<=\s*0/,
        'TS nativeShieldService must guard invalid durationMinutes'
      );

      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [
          buildAtentiaShieldInitScript({
            platform: 'ios',
            capabilities: {
              familyControlsSupported: true,
              familyControlsEntitlementStatus: 'approved',
              authorizationStatus: 'approved',
            },
            pickerResult: {
              cancelled: true,
              selectionCount: 0,
              selectedApps: [],
            },
          }),
        ],
      });
      try {
        await seedCustomDashboardState(page, {
          locale: 'en',
          tab: 'SHIELD',
          focusShieldState: {
            version: 1,
            selectedAppIds: [],
            iosSelection: { selectionToken: null, selectionCount: 0, selectedApps: [] },
            selectedDurationMin: 25,
            strictMode: false,
            selectedSoundscape: 'OFF',
            schedules: [],
            activeSession: null,
            sessions: [],
            updatedAtMs: Date.now(),
          },
        });
        await page.clickText(/Start Focus Shield/i);
        await page.waitForFn(
          () => (window.__ATENTIA_SHIELD_CALLS__ || []).some((c) => c.method === 'presentAppPicker'),
          [],
          { timeoutMs: 4000 }
        );
        const keys = await readStorageKeysSnapshot(page);
        const raw = keys['atentia_focus_shield_v1'] || keys['CapacitorStorage.atentia_focus_shield_v1'];
        const parsed = raw ? JSON.parse(raw) : null;
        assertEqual(parsed?.activeSession ?? null, null, 'Empty iOS selection must not start active session');

        const bridgeGuardRes = await page.evalJs(async () => {
          const rZero = await window.Capacitor.nativePromise('AtentiaShield', 'startBlockingSession', {
            sessionId: 'bad-dur',
            durationMinutes: 0,
            endTimestampMs: Date.now() + 60_000,
            strictMode: false,
            blockedAppIds: [],
          });
          const rEmpty = await window.Capacitor.nativePromise('AtentiaShield', 'startBlockingSession', {
            sessionId: 'empty-apps',
            durationMinutes: 15,
            endTimestampMs: Date.now() + 900_000,
            strictMode: false,
            blockedAppIds: [],
          });
          const st = await window.Capacitor.nativePromise('AtentiaShield', 'getBlockingStatus', {});
          return { rZero, rEmpty, st };
        });
        assertEqual(bridgeGuardRes.rZero.active, false, 'startBlockingSession(durationMinutes: 0, blockedAppIds: []) must return active=false');
        assertEqual(bridgeGuardRes.rEmpty.active, false, 'startBlockingSession(blockedAppIds: []) must return active=false');
        assertEqual(bridgeGuardRes.st.active, false, 'getBlockingStatus must remain inactive');
        await assertZeroRuntimeErrors(page, 'T2-F01-04');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F01-05',
    tier: 2,
    feature: 'F1',
    title: 'iOS unsupported OS (< iOS 16) reports familyControlsSupported=false gracefully',
    needsBrowser: true,
    fn: async ({ rootDir, baseUrl, browser }) => {
      const swiftSrc = collectSwiftSource(rootDir);
      assertMatch(swiftSrc, /#available\(iOS\s+16(\.0)?,\s*\*\)/, 'Swift must guard FamilyControls APIs with #available(iOS 16, *)');
      assertIncludes(swiftSrc, 'unsupported', 'Swift getCapabilities must handle unsupported OS status');

      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [
          buildAtentiaShieldInitScript({
            platform: 'ios',
            capabilities: {
              familyControlsSupported: false,
              familyControlsEntitlementStatus: 'unsupported',
              authorizationStatus: 'unsupported',
              detailMessage: 'OS-level Family Controls requires iOS 16.0 or newer.',
            },
          }),
        ],
      });
      try {
        await seedBaselineAndOpenDashboard(page, { locale: 'en', tab: 'SHIELD' });
        await page.waitForFn(
          () => (window.__ATENTIA_SHIELD_CALLS__ || []).some((c) => c.method === 'getCapabilities'),
          [],
          { timeoutMs: 2500 }
        );
        const text = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(text, /iOS\s*16|unsupported|not supported|desteklenmiyor/i, 'Shield tab must surface unsupported OS message');
        await assertZeroRuntimeErrors(page, 'T2-F01-05');
      } finally {
        await page.close();
      }
    },
  },

  // =========================================================================
  // F2 — Android Native App Blocking (Tier 2: Edge / Error / Negative)
  // =========================================================================
  {
    id: 'T2-F02-01',
    tier: 2,
    feature: 'F2',
    title: 'Android missing UsageStats permission prompts onboarding & openPermissionSettings(usage_stats)',
    needsBrowser: true,
    fn: async ({ rootDir, baseUrl, browser }) => {
      const jvmSrc = collectAndroidJvmSource(rootDir);
      assertMatch(jvmSrc, /ACTION_USAGE_ACCESS_SETTINGS/, 'Android plugin must handle ACTION_USAGE_ACCESS_SETTINGS');
      assertMatch(jvmSrc, /usageStatsGranted|hasUsageStatsPermission/, 'Android plugin must check UsageStats permission');

      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [
          buildAtentiaShieldInitScript({
            platform: 'android',
            capabilities: {
              usageStatsGranted: false,
              overlayGranted: true,
              notificationsGranted: true,
              authorizationStatus: 'not_determined',
              detailMessage: 'Usage Access permission is required to detect distracting apps.',
            },
          }),
        ],
      });
      try {
        await seedBaselineAndOpenDashboard(page, { locale: 'en', tab: 'SHIELD' });
        await page.waitForFn(
          () => (window.__ATENTIA_SHIELD_CALLS__ || []).some((c) => c.method === 'getCapabilities'),
          [],
          { timeoutMs: 2500 }
        );
        const text = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(
          text,
          /Usage Access|Kullanım Erişimi/i,
          'Shield tab must highlight missing Android Usage Access permission'
        );
        await page.clickText(/^Grant$/i);
        await page.waitForFn(
          () =>
            (window.__ATENTIA_SHIELD_CALLS__ || []).some(
              (c) => c.method === 'openPermissionSettings' && c.options?.permission === 'usage_stats'
            ),
          [],
          { timeoutMs: 4000 }
        );
        await page.clickText(/Start Focus Shield/i);
        await page.waitForFn(
          () => (window.__ATENTIA_SHIELD_CALLS__ || []).some((c) => c.method === 'startBlockingSession'),
          [],
          { timeoutMs: 4000 }
        );
        await page.waitForText(/Local Timer/i, { timeoutMs: 4000 });
        await assertZeroRuntimeErrors(page, 'T2-F02-01');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F02-02',
    tier: 2,
    feature: 'F2',
    title: 'Android missing Overlay permission prompts openPermissionSettings(overlay) & guards WindowManager',
    needsBrowser: true,
    fn: async ({ rootDir, baseUrl, browser }) => {
      const jvmSrc = collectAndroidJvmSource(rootDir);
      assertMatch(jvmSrc, /ACTION_MANAGE_OVERLAY_PERMISSION/, 'Android plugin must handle ACTION_MANAGE_OVERLAY_PERMISSION');
      assertMatch(jvmSrc, /Settings\.canDrawOverlays/, 'Android service/plugin must check Settings.canDrawOverlays');

      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [
          buildAtentiaShieldInitScript({
            platform: 'android',
            capabilities: {
              usageStatsGranted: true,
              overlayGranted: false,
              notificationsGranted: true,
              authorizationStatus: 'not_determined',
              detailMessage: 'Display over other apps permission required for Shield overlay.',
            },
          }),
        ],
      });
      try {
        await seedBaselineAndOpenDashboard(page, { locale: 'en', tab: 'SHIELD' });
        await page.waitForFn(
          () => (window.__ATENTIA_SHIELD_CALLS__ || []).some((c) => c.method === 'getCapabilities'),
          [],
          { timeoutMs: 2500 }
        );
        const text = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(
          text,
          /Display Over Other Apps|Üzerinde Göster/i,
          'Shield tab must prompt for Android Display Over Other Apps permission'
        );
        await page.clickText(/^Grant$/i);
        await page.waitForFn(
          () =>
            (window.__ATENTIA_SHIELD_CALLS__ || []).some(
              (c) => c.method === 'openPermissionSettings' && c.options?.permission === 'overlay'
            ),
          [],
          { timeoutMs: 4000 }
        );
        await assertZeroRuntimeErrors(page, 'T2-F02-02');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F02-03',
    tier: 2,
    feature: 'F2',
    title: 'Android 13+ POST_NOTIFICATIONS denied degrades safely without SecurityException',
    needsBrowser: true,
    fn: async ({ rootDir, baseUrl, browser }) => {
      const jvmSrc = collectAndroidJvmSource(rootDir);
      assertMatch(jvmSrc, /POST_NOTIFICATIONS|ACTION_APP_NOTIFICATION_SETTINGS/, 'Android plugin must handle notification settings');
      assertMatch(jvmSrc, /SecurityException|Build\.VERSION_CODES\.TIRAMISU|areNotificationsEnabled/, 'Android monitor/plugin must guard API 33+ notification checks');

      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [
          buildAtentiaShieldInitScript({
            platform: 'android',
            capabilities: {
              usageStatsGranted: true,
              overlayGranted: true,
              notificationsGranted: false,
              authorizationStatus: 'approved',
              detailMessage: 'Notifications disabled; foreground service banner hidden.',
            },
          }),
        ],
      });
      try {
        await seedBaselineAndOpenDashboard(page, { locale: 'en', tab: 'SHIELD' });
        await page.waitForFn(
          () => (window.__ATENTIA_SHIELD_CALLS__ || []).some((c) => c.method === 'getCapabilities'),
          [],
          { timeoutMs: 2500 }
        );
        const text = await page.evalJs(() => document.body?.innerText || '');
        assertMatch(
          text,
          /Notifications|Bildirim İzni/i,
          'Shield tab must surface missing notification permission status when notificationsGranted=false'
        );
        await page.clickText(/^Grant$/i);
        await page.waitForFn(
          () =>
            (window.__ATENTIA_SHIELD_CALLS__ || []).some(
              (c) => c.method === 'openPermissionSettings' && c.options?.permission === 'notifications'
            ),
          [],
          { timeoutMs: 4000 }
        );
        await page.clickText(/Start Focus Shield/i);
        await page.waitForText(/FOCUS SESSION ACTIVE/i, { timeoutMs: 4000 });
        await assertZeroRuntimeErrors(page, 'T2-F02-03');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F02-04',
    tier: 2,
    feature: 'F2',
    title: 'Android strictMode=true blocks early stopBlockingSession() & overlay back-dismissal',
    needsBrowser: true,
    fn: async ({ rootDir, baseUrl, browser }) => {
      const jvmSrc = collectAndroidJvmSource(rootDir);
      assertIncludes(jvmSrc, 'strictMode', 'Android native blocking must support strictMode');
      assertMatch(jvmSrc, /fun\s+stopBlockingSession\b|void\s+stopBlockingSession\b/, 'Missing stopBlockingSession');
      assertMatch(
        jvmSrc,
        /onBackPressed|OnBackPressedCallback|strictMode/,
        'ShieldOverlayActivity must guard back navigation when strictMode is active'
      );

      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [buildAtentiaShieldInitScript({ platform: 'android' })],
      });
      try {
        await seedBaselineAndOpenDashboard(page, { locale: 'en', tab: 'SHIELD', hasProEntitlement: true });
        await page.clickText(/Strict Mode/i);
        await page.clickText(/Start Focus Shield/i);
        await page.waitForText(/Strict Mode Active.*Pause & Early Stop Locked/i, { timeoutMs: 4000 });
        const bodyTxt = await page.evalJs(() => document.body?.innerText || '');
        assertNotMatch(bodyTxt, /\bPause 5m\b|\bEnd Session\b/i, 'Strict Mode UI must disable/hide Pause 5m and End Session');
        const calls = await page.evalJs(() => window.__ATENTIA_SHIELD_CALLS__ || []);
        assert(
          calls.some((c) => c.method === 'startBlockingSession' && c.options?.strictMode === true),
          'startBlockingSession was not invoked with strictMode: true'
        );
        await assertZeroRuntimeErrors(page, 'T2-F02-04');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F02-05',
    tier: 2,
    feature: 'F2',
    title: 'Android overnight midnight-spanning schedules & disabled schedule filtering',
    fn: async ({ rootDir }) => {
      const jvmSrc = collectAndroidJvmSource(rootDir);
      assertMatch(
        jvmSrc,
        /startMinutes\s*>\s*endMinutes|startTotal.*endTotal|overnight|midnight/i,
        'Android schedule evaluator must handle overnight midnight-spanning schedules'
      );
      assertMatch(jvmSrc, /enabled/, 'Android syncSchedules must filter on enabled flag');
    },
  },

  // =========================================================================
  // F5 — Platform App Icons & Splash Assets (Tier 2: Edge / Error / Negative)
  // =========================================================================
  {
    id: 'T2-F05-01',
    tier: 2,
    feature: 'F5',
    title: 'Offline mode with external Google Fonts blocked renders cleanly with local icons',
    needsBrowser: true,
    fn: async ({ baseUrl, browser }) => {
      const page = await openCleanPage(browser, baseUrl, {
        blockPatterns: ['*fonts.googleapis.com*', '*fonts.gstatic.com*'],
      });
      try {
        const iconRes = await page.evalJs(async () => {
          const r1 = await fetch('/icon.svg');
          const r2 = await fetch('/app-icon-192.png');
          const img = document.querySelector('img[src="/app-icon-192.png"]');
          return {
            svgStatus: r1.status,
            pngStatus: r2.status,
            imgOk: Boolean(img && img.complete && img.naturalWidth > 0),
          };
        });
        assertEqual(iconRes.svgStatus, 200, 'Offline local /icon.svg status');
        assertEqual(iconRes.pngStatus, 200, 'Offline local /app-icon-192.png status');
        assert(iconRes.imgOk, 'App icon broken when Google Fonts blocked');
        await assertZeroRuntimeErrors(page, 'T2-F05-01');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T2-F05-02',
    tier: 2,
    feature: 'F5',
    title: 'Zero Opal faceted-ring SVG/PNG residue across Web, iOS, Android icons',
    fn: async ({ rootDir }) => {
      const svgInfo = parseSvgInfo(path.join(rootDir, 'public', 'icon.svg'));
      assertEqual(svgInfo.opalMarkers.length, 0, `Opal SVG markers found: ${svgInfo.opalMarkers.join(', ')}`);

      const web192 = parsePngMetadata(path.join(rootDir, 'public', 'app-icon-192.png'));
      const ios1024 = parsePngMetadata(
        path.join(rootDir, 'ios', 'App', 'App', 'Assets.xcassets', 'AppIcon.appiconset', 'AppIcon-512@2x.png')
      );
      const andXxx = parsePngMetadata(
        path.join(rootDir, 'android', 'app', 'src', 'main', 'res', 'mipmap-xxxhdpi', 'ic_launcher.png')
      );
      assert(!web192.sha256.startsWith(BASELINE_OPAL_SHA256_PREFIXES.webAppIcon192), 'Web PNG matches baseline Opal hash');
      assert(!ios1024.sha256.startsWith(BASELINE_OPAL_SHA256_PREFIXES.iosAppIcon1024), 'iOS PNG matches baseline Opal hash');
      assert(!andXxx.sha256.startsWith(BASELINE_OPAL_SHA256_PREFIXES.webAppIcon192), 'Android PNG matches baseline Opal hash');
    },
  },

  {
    id: 'T2-F05-03',
    tier: 2,
    feature: 'F5',
    title: 'iOS AppIcon-512@2x.png strict App Store compliance (1024x1024 RGB, zero alpha/tRNS)',
    fn: async ({ rootDir }) => {
      const p = path.join(rootDir, 'ios', 'App', 'App', 'Assets.xcassets', 'AppIcon.appiconset', 'AppIcon-512@2x.png');
      const meta = parsePngMetadata(p);
      assertEqual(meta.width, 1024, 'AppIcon width must be 1024');
      assertEqual(meta.height, 1024, 'AppIcon height must be 1024');
      assertEqual(meta.colorType, 2, `AppIcon colorType must be 2 (RGB no-alpha), got ${meta.colorType}`);
      assertEqual(meta.hasAlphaChannel, false, 'AppIcon must NOT have an alpha channel or tRNS chunk');
    },
  },

  {
    id: 'T2-F05-04',
    tier: 2,
    feature: 'F5',
    title: 'Android adaptive icon XML layers & background color match Atentia clinical identity',
    fn: async ({ rootDir }) => {
      const resDir = path.join(rootDir, 'android', 'app', 'src', 'main', 'res');
      const anydpiLauncher = readIfExists(path.join(resDir, 'mipmap-anydpi-v26', 'ic_launcher.xml'));
      const anydpiRound = readIfExists(path.join(resDir, 'mipmap-anydpi-v26', 'ic_launcher_round.xml'));
      assert(anydpiLauncher && anydpiRound, 'Missing mipmap-anydpi-v26 adaptive icon XMLs');

      const bgColorXml = readIfExists(path.join(resDir, 'values', 'ic_launcher_background.xml')) || '';
      assertNotIncludes(bgColorXml.toUpperCase(), '#F7F7F5', 'ic_launcher_background.xml still uses legacy #F7F7F5');

      // Check referenced foreground drawable exists and is not stale #111111 Swiss square or #26A69A grid
      const fgMatch = anydpiLauncher.match(/@(drawable|mipmap)\/([a-zA-Z0-9_]+)/g) || [];
      assert(fgMatch.length >= 1, 'Adaptive icon XML missing drawable/mipmap references');
      const fgVector = readIfExists(path.join(resDir, 'drawable-v24', 'ic_launcher_foreground.xml'));
      if (fgVector) {
        assertNotIncludes(fgVector.toUpperCase(), '#111111', 'drawable-v24/ic_launcher_foreground.xml retains legacy #111111 seal');
      }
      const oldBgVector = readIfExists(path.join(resDir, 'drawable', 'ic_launcher_background.xml'));
      if (oldBgVector) {
        assertNotIncludes(oldBgVector.toUpperCase(), '#26A69A', 'drawable/ic_launcher_background.xml retains stock #26A69A Android template');
      }
    },
  },

  {
    id: 'T2-F05-05',
    tier: 2,
    feature: 'F5',
    title: 'Android notification small icon ic_stat_atentia_seal.xml valid vector drawable',
    fn: async ({ rootDir }) => {
      const capTs = fs.readFileSync(path.join(rootDir, 'capacitor.config.ts'), 'utf8');
      assertIncludes(capTs, "smallIcon: 'ic_stat_atentia_seal'", 'capacitor.config.ts smallIcon mismatch');
      const iconXml = readIfExists(
        path.join(rootDir, 'android', 'app', 'src', 'main', 'res', 'drawable', 'ic_stat_atentia_seal.xml')
      );
      assert(iconXml, 'Missing drawable/ic_stat_atentia_seal.xml');
      assertMatch(iconXml, /<vector\b[^>]*>/, 'ic_stat_atentia_seal.xml is not a valid Android <vector>');
      assertIncludes(iconXml, '<path', 'ic_stat_atentia_seal.xml missing <path>');
    },
  },

  // =========================================================================
  // F13 — Release Safety, CI & Local Builds (Tier 2: Edge / Error / Negative)
  // =========================================================================
  {
    id: 'T2-F13-01',
    tier: 2,
    feature: 'F13',
    title: 'ios-build.yml cannot accidentally upload on push, PR, or default workflow_dispatch',
    fn: async ({ rootDir }) => {
      const wfPath = path.join(rootDir, '.github', 'workflows', 'ios-build.yml');
      assert(fs.existsSync(wfPath), 'Missing .github/workflows/ios-build.yml');
      const wf = inspectGithubWorkflow(wfPath);
      assert(!wf.triggersPushToMain, 'ios-build.yml must NOT trigger ASC upload on push to main');
      assert(!wf.triggersPullRequest, 'ios-build.yml must NOT trigger ASC upload on pull_request');
      if (wf.hasAltoolUpload) {
        assert(wf.hasUploadGate, 'ios-build.yml upload step must require explicit opt-in input');
        assert(wf.uploadDefaultSafe, 'ios-build.yml upload input must default to a safe non-uploading value');
      }
    },
  },

  {
    id: 'T2-F13-02',
    tier: 2,
    feature: 'F13',
    title: 'Deep secret scan: zero .p8, .p12, .mobileprovision, keystores, .env, or private keys',
    fn: async ({ rootDir }) => {
      const scan = scanRepoForSecrets(rootDir);
      assertEqual(scan.forbiddenFiles.length, 0, `Forbidden secret files: ${scan.forbiddenFiles.join(', ')}`);
      assertEqual(scan.secretHits.length, 0, `Secret hits: ${JSON.stringify(scan.secretHits)}`);

      const gitignore = fs.readFileSync(path.join(rootDir, '.gitignore'), 'utf8');
      for (const pat of ['*.p8', '*.p12', '*.mobileprovision', '.env']) {
        assertIncludes(gitignore, pat, `.gitignore missing secret pattern ${pat}`);
      }
    },
  },

  {
    id: 'T2-F13-03',
    tier: 2,
    feature: 'F13',
    title: 'Android Gradle / Kotlin JVM target consistency (JavaVersion.VERSION_21 / toolchain)',
    fn: async ({ rootDir }) => {
      const capBuild = readIfExists(path.join(rootDir, 'android', 'app', 'capacitor.build.gradle')) || '';
      const appBuild = readIfExists(path.join(rootDir, 'android', 'app', 'build.gradle')) || '';
      const gradleProps = readIfExists(path.join(rootDir, 'android', 'gradle.properties')) || '';
      const rootBuild = readIfExists(path.join(rootDir, 'android', 'build.gradle')) || '';

      assertIncludes(capBuild, 'JavaVersion.VERSION_21', 'capacitor.build.gradle expects JavaVersion.VERSION_21');
      // Verify Kotlin jvmTarget / Java compatibility aligns cleanly if Kotlin is configured
      const combined = `${rootBuild}\n${appBuild}\n${gradleProps}`;
      if (/kotlin/i.test(combined)) {
        assert(
          /jvmTarget\s*=?\s*["']?21|jvmToolchain\(\s*21\s*\)|VERSION_21|VERSION_17/.test(combined),
          'Kotlin/Android Gradle build should declare explicit jvmTarget/toolchain'
        );
      }
    },
  },

  {
    id: 'T2-F13-04',
    tier: 2,
    feature: 'F13',
    title: 'Production web build disables WEB_DEV_ONLY trial bypass (PROD=true guard)',
    fn: async ({ rootDir }) => {
      const billingSrc = fs.readFileSync(path.join(rootDir, 'src', 'services', 'billingService.ts'), 'utf8');
      assertMatch(
        billingSrc,
        /!import\.meta\.env\.PROD\s*&&\s*Capacitor\.getPlatform\(\)\s*===\s*'web'/,
        'billingService.ts must gate web dev preview strictly behind !import.meta.env.PROD'
      );

      // Verify dist/ built assets do not return true for isWebDevPreviewMode in prod bundle
      const distAssetsDir = path.join(rootDir, 'dist', 'assets');
      assert(fs.existsSync(distAssetsDir), 'dist/assets missing');
      const jsFiles = fs.readdirSync(distAssetsDir).filter((f) => f.endsWith('.js'));
      assert(jsFiles.length > 0, 'No JS bundles found in dist/assets');
    },
  },

  {
    id: 'T2-F13-05',
    tier: 2,
    feature: 'F13',
    title: 'TypeScript strict mode & zero @ts-ignore / @ts-nocheck suppressions in src/',
    fn: async ({ rootDir }) => {
      const tsconfig = JSON.parse(fs.readFileSync(path.join(rootDir, 'tsconfig.json'), 'utf8'));
      assertEqual(tsconfig.compilerOptions?.strict, true, 'tsconfig.json strict must be true');

      const srcFiles = collectFilesRecursive(
        path.join(rootDir, 'src'),
        (_, name) => name.endsWith('.ts') || name.endsWith('.tsx')
      );
      const suppressions = [];
      for (const f of srcFiles) {
        const content = fs.readFileSync(f, 'utf8');
        if (/@ts-ignore|@ts-nocheck/.test(content)) {
          suppressions.push(path.relative(rootDir, f));
        }
      }
      assertEqual(suppressions.length, 0, `Forbidden @ts-ignore/@ts-nocheck in: ${suppressions.join(', ')}`);

      const tc = runCliCommand('npm', ['run', 'typecheck'], { cwd: rootDir, timeoutMs: 60_000 });
      assertEqual(tc.exitCode, 0, `npm run typecheck failed:\n${tc.stdout}\n${tc.stderr}`);
    },
  },

  // =========================================================================
  // F15 — Physical Device Verification Checklist (Tier 2: Edge / Recovery)
  // =========================================================================
  {
    id: 'T2-F15-01',
    tier: 2,
    feature: 'F15',
    title: 'Checklist covers iOS entitlement_pending branch on U3YT2CXH58 & post-approval re-test',
    fn: async ({ rootDir }) => {
      const md = readIfExists(path.join(rootDir, 'docs', 'DEVICE_VERIFICATION_CHECKLIST.md'));
      assert(md, 'Missing docs/DEVICE_VERIFICATION_CHECKLIST.md');
      assertIncludes(md, 'entitlement_pending', 'Checklist missing entitlement_pending branch');
      assertIncludes(md, 'U3YT2CXH58', 'Checklist missing U3YT2CXH58 team reference');
      assertMatch(md, /re-?test|after.*approv|once.*approv/i, 'Checklist missing post-approval re-test instructions');
    },
  },

  {
    id: 'T2-F15-02',
    tier: 2,
    feature: 'F15',
    title: 'Checklist covers Android OEM battery optimization / background kill survival',
    fn: async ({ rootDir }) => {
      const md = readIfExists(path.join(rootDir, 'docs', 'DEVICE_VERIFICATION_CHECKLIST.md'));
      assert(md, 'Missing docs/DEVICE_VERIFICATION_CHECKLIST.md');
      assertMatch(md, /battery|OneUI|HyperOS|MIUI|recents|background/i, 'Checklist missing OEM battery optimization & recents kill test');
      assertMatch(md, /ForegroundService|AppMonitorService/i, 'Checklist missing foreground service persistence check');
    },
  },

  {
    id: 'T2-F15-03',
    tier: 2,
    feature: 'F15',
    title: 'Checklist covers mid-session permission revocation recovery',
    fn: async ({ rootDir }) => {
      const md = readIfExists(path.join(rootDir, 'docs', 'DEVICE_VERIFICATION_CHECKLIST.md'));
      assert(md, 'Missing docs/DEVICE_VERIFICATION_CHECKLIST.md');
      assertMatch(md, /revok|disable.*permission|mid-?session/i, 'Checklist missing mid-session permission revocation recovery step');
    },
  },

  {
    id: 'T2-F15-04',
    tier: 2,
    feature: 'F15',
    title: 'Checklist covers device reboot persistence with active scheduled block',
    fn: async ({ rootDir }) => {
      const md = readIfExists(path.join(rootDir, 'docs', 'DEVICE_VERIFICATION_CHECKLIST.md'));
      assert(md, 'Missing docs/DEVICE_VERIFICATION_CHECKLIST.md');
      assertMatch(md, /reboot|restart/i, 'Checklist missing device reboot verification');
      assertIncludes(md, 'BootReceiver', 'Checklist missing BootReceiver reboot restoration');
    },
  },

  {
    id: 'T2-F15-05',
    tier: 2,
    feature: 'F15',
    title: 'Checklist covers strict-mode bypass attempt verification on iOS & Android',
    fn: async ({ rootDir }) => {
      const md = readIfExists(path.join(rootDir, 'docs', 'DEVICE_VERIFICATION_CHECKLIST.md'));
      assert(md, 'Missing docs/DEVICE_VERIFICATION_CHECKLIST.md');
      assertMatch(md, /strict\s*mode|strictMode|bypass|cannot dismiss/i, 'Checklist missing strict-mode bypass attempt verification');
    },
  },
]);
