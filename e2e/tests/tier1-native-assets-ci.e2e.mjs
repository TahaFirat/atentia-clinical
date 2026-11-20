import fs from 'node:fs';
import path from 'node:path';
import {
  BASELINE_OPAL_SHA256_PREFIXES,
  collectFilesRecursive,
  inspectGithubWorkflow,
  parseAndroidManifest,
  parsePbxproj,
  parsePngMetadata,
  parseSvgInfo,
  parseXmlPlist,
  runCliCommand,
  scanRepoForSecrets,
  sha256File,
} from '../lib/fsAssertions.mjs';
import {
  assertZeroRuntimeErrors,
  buildAtentiaShieldInitScript,
  openCleanPage,
  seedBaselineAndOpenDashboard,
  SHIELD_PLUGIN_METHODS,
} from '../lib/harness.mjs';
import {
  readStorageKeysSnapshot,
  seedCustomDashboardState,
} from '../lib/webHelpers.mjs';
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

function readIfExists(filePath) {
  return fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : null;
}

function collectSwiftFiles(rootDir) {
  return collectFilesRecursive(path.join(rootDir, 'ios', 'App'), (_, name) => name.endsWith('.swift'));
}

function collectAndroidJvmFiles(rootDir) {
  return collectFilesRecursive(
    path.join(rootDir, 'android', 'app', 'src', 'main', 'java'),
    (_, name) => name.endsWith('.kt') || name.endsWith('.java')
  );
}

function combinedText(filePaths) {
  return filePaths.map((p) => fs.readFileSync(p, 'utf8')).join('\n');
}

export default defineTests([
  // =========================================================================
  // F1 — iOS Native App Blocking (Tier 1)
  // =========================================================================
  {
    id: 'T1-F01-01',
    tier: 1,
    feature: 'F1',
    title: 'iOS entitlements, PrivacyInfo, JS bridge contract & AtentiaShield.getCapabilities()',
    fn: async ({ rootDir }) => {
      const entPath = path.join(rootDir, 'ios', 'App', 'App', 'App.entitlements');
      assert(fs.existsSync(entPath), `Missing ${entPath}`);
      const ent = parseXmlPlist(entPath);
      assertEqual(ent['com.apple.developer.family-controls'], true, 'App.entitlements missing FamilyControls=true');
      assert(
        Array.isArray(ent['com.apple.security.application-groups']) &&
          ent['com.apple.security.application-groups'].includes('group.ch.atentia.clinical'),
        'App.entitlements missing App Group group.ch.atentia.clinical'
      );

      const privacyPath = path.join(rootDir, 'ios', 'App', 'App', 'PrivacyInfo.xcprivacy');
      assert(fs.existsSync(privacyPath), `Missing ${privacyPath}`);
      const privacy = parseXmlPlist(privacyPath);
      assertEqual(privacy.NSPrivacyTracking, false, 'PrivacyInfo.xcprivacy NSPrivacyTracking must be false');

      const pbxPath = path.join(rootDir, 'ios', 'App', 'App.xcodeproj', 'project.pbxproj');
      const pbx = parsePbxproj(pbxPath);
      const appTarget = pbx.targets.find((t) => t.name === 'App');
      assert(appTarget, 'Main App target missing in project.pbxproj');
      for (const cfg of appTarget.configs) {
        assertEqual(cfg.settings.PRODUCT_BUNDLE_IDENTIFIER, 'ch.atentia.clinical', `Bundle ID mismatch in ${cfg.name}`);
        if (cfg.settings.DEVELOPMENT_TEAM) {
          assertEqual(cfg.settings.DEVELOPMENT_TEAM, 'U3YT2CXH58', `Development team mismatch in ${cfg.name}`);
        }
      }
      assert(
        appTarget.configs.some((c) => c.settings.DEVELOPMENT_TEAM === 'U3YT2CXH58') ||
          pbx.raw.includes('DevelopmentTeam = U3YT2CXH58'),
        'Main App target missing DEVELOPMENT_TEAM = U3YT2CXH58'
      );

      const swiftFiles = collectSwiftFiles(rootDir);
      const swiftSrc = combinedText(swiftFiles);
      assertMatch(swiftSrc, /import\s+FamilyControls/, 'Swift sources missing import FamilyControls');
      assertMatch(swiftSrc, /class\s+AtentiaShieldPlugin|CAPPlugin/, 'Missing Swift AtentiaShieldPlugin implementation');
      assertMatch(swiftSrc, /func\s+getCapabilities\b/, 'Swift plugin missing getCapabilities');
      assertIncludes(swiftSrc, 'familyControlsEntitlementStatus', 'Swift getCapabilities missing familyControlsEntitlementStatus');
      assertIncludes(swiftSrc, 'authorizationStatus', 'Swift getCapabilities missing authorizationStatus');

      const bridgePath = path.join(rootDir, 'src', 'services', 'nativeShieldService.ts');
      assert(fs.existsSync(bridgePath), `Missing TS bridge contract ${bridgePath}`);
      const bridgeSrc = fs.readFileSync(bridgePath, 'utf8');
      for (const method of SHIELD_PLUGIN_METHODS) {
        assertIncludes(bridgeSrc, method, `nativeShieldService.ts missing contract method ${method}`);
      }
    },
  },

  {
    id: 'T1-F01-02',
    tier: 1,
    feature: 'F1',
    title: 'iOS requestAuthorization() Swift contract & Shield UI authorization flow',
    needsBrowser: true,
    fn: async ({ rootDir, baseUrl, browser }) => {
      const swiftSrc = combinedText(collectSwiftFiles(rootDir));
      assertMatch(swiftSrc, /func\s+requestAuthorization\b/, 'Swift plugin missing requestAuthorization');
      assertMatch(swiftSrc, /AuthorizationCenter\.shared\.requestAuthorization/, 'Swift plugin missing AuthorizationCenter.shared.requestAuthorization');

      const page = await openCleanPage(browser, baseUrl, {
        initScripts: [
          buildAtentiaShieldInitScript({
            platform: 'ios',
            capabilities: {
              familyControlsSupported: true,
              familyControlsEntitlementStatus: 'approved',
              authorizationStatus: 'not_determined',
              detailMessage: 'Authorize Screen Time to block distracting apps.',
            },
            requestAuthorizationResult: { granted: true, status: 'approved' },
          }),
        ],
      });
      try {
        await seedBaselineAndOpenDashboard(page, { locale: 'en', tab: 'SHIELD' });
        await page.waitForText(/Request Screen Time Access/i, { timeoutMs: 5000 });
        await page.clickText(/Request Screen Time Access/i);
        await page.waitForFn(
          () => (window.__ATENTIA_SHIELD_CALLS__ || []).some((c) => c.method === 'requestAuthorization'),
          [],
          { timeoutMs: 5000 }
        );
        await page.waitForText(/Select Blocked Apps|OS Shield Ready/i, { timeoutMs: 5000 });
        const bodyText = await page.evalJs(() => document.body?.innerText || '');
        assert(bodyText.length > 0, 'Shield tab rendered empty');
        await assertZeroRuntimeErrors(page, 'T1-F01-02');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F01-03',
    tier: 1,
    feature: 'F1',
    title: 'iOS presentAppPicker() & getInstalledApps() selection token contract',
    fn: async ({ rootDir }) => {
      const swiftSrc = combinedText(collectSwiftFiles(rootDir));
      assertMatch(swiftSrc, /func\s+presentAppPicker\b/, 'Swift plugin missing presentAppPicker');
      assertMatch(swiftSrc, /func\s+getInstalledApps\b/, 'Swift plugin missing getInstalledApps');
      assertMatch(swiftSrc, /FamilyActivityPicker|FamilyActivitySelection/, 'Swift plugin missing FamilyActivityPicker/FamilyActivitySelection');
      assertIncludes(swiftSrc, 'selectionCount', 'Swift presentAppPicker missing selectionCount');
      assertIncludes(swiftSrc, 'selectionToken', 'Swift presentAppPicker missing selectionToken');
      assertIncludes(swiftSrc, 'selectedApps', 'Swift presentAppPicker missing selectedApps');
    },
  },

  {
    id: 'T1-F01-04',
    tier: 1,
    feature: 'F1',
    title: 'iOS ManagedSettingsStore startBlockingSession / stopBlockingSession / getBlockingStatus',
    fn: async ({ rootDir }) => {
      const swiftSrc = combinedText(collectSwiftFiles(rootDir));
      assertMatch(swiftSrc, /import\s+ManagedSettings/, 'Swift sources missing import ManagedSettings');
      assertMatch(swiftSrc, /ManagedSettingsStore/, 'Swift sources missing ManagedSettingsStore');
      assertMatch(swiftSrc, /func\s+startBlockingSession\b/, 'Swift plugin missing startBlockingSession');
      assertMatch(swiftSrc, /func\s+stopBlockingSession\b/, 'Swift plugin missing stopBlockingSession');
      assertMatch(swiftSrc, /func\s+getBlockingStatus\b/, 'Swift plugin missing getBlockingStatus');
      assertIncludes(swiftSrc, 'osEnforced', 'Swift blocking methods missing osEnforced');
      assertIncludes(swiftSrc, 'activeSessionId', 'Swift getBlockingStatus missing activeSessionId');
      assertIncludes(swiftSrc, 'remainingSeconds', 'Swift getBlockingStatus missing remainingSeconds');
    },
  },

  {
    id: 'T1-F01-05',
    tier: 1,
    feature: 'F1',
    title: 'iOS 3 extension targets (DeviceActivityMonitor, ShieldConfiguration, ShieldAction) & syncSchedules',
    fn: async ({ rootDir }) => {
      const pbx = parsePbxproj(path.join(rootDir, 'ios', 'App', 'App.xcodeproj', 'project.pbxproj'));
      const requiredExtensions = [
        {
          name: 'DeviceActivityMonitorExtension',
          point: 'com.apple.deviceactivity.monitor-extension',
        },
        {
          name: 'ShieldConfigurationExtension',
          point: 'com.apple.ManagedSettingsUI.shield-configuration-service',
        },
        {
          name: 'ShieldActionExtension',
          point: 'com.apple.ManagedSettings.shield-action-service',
        },
      ];

      for (const ext of requiredExtensions) {
        const target = pbx.targets.find((t) => t.name === ext.name);
        assert(target, `Missing iOS extension target "${ext.name}" in project.pbxproj`);
        assertEqual(target.productType, 'com.apple.product-type.app-extension', `${ext.name} wrong productType`);
        assert(target.configs.length > 0, `${ext.name} has no XCBuildConfiguration`);

        for (const cfg of target.configs) {
          assertMatch(
            cfg.settings.PRODUCT_BUNDLE_IDENTIFIER || '',
            /^ch\.atentia\.clinical\./,
            `${ext.name} bundle ID must start with ch.atentia.clinical.`
          );
          assertEqual(cfg.settings.DEVELOPMENT_TEAM, 'U3YT2CXH58', `${ext.name} team mismatch`);
          const entRel = cfg.settings.CODE_SIGN_ENTITLEMENTS;
          assert(entRel, `${ext.name} missing CODE_SIGN_ENTITLEMENTS`);
          const entAbs = path.join(rootDir, 'ios', 'App', entRel);
          assert(fs.existsSync(entAbs), `Missing extension entitlements file: ${entAbs}`);
          const ent = parseXmlPlist(entAbs);
          assert(
            Array.isArray(ent['com.apple.security.application-groups']) &&
              ent['com.apple.security.application-groups'].includes('group.ch.atentia.clinical'),
            `${ext.name} entitlements missing group.ch.atentia.clinical`
          );

          const plistRel = cfg.settings.INFOPLIST_FILE;
          assert(plistRel, `${ext.name} missing INFOPLIST_FILE`);
          const plistAbs = path.join(rootDir, 'ios', 'App', plistRel);
          assert(fs.existsSync(plistAbs), `Missing extension Info.plist: ${plistAbs}`);
          const plist = parseXmlPlist(plistAbs);
          assertEqual(
            plist?.NSExtension?.NSExtensionPointIdentifier,
            ext.point,
            `${ext.name} NSExtensionPointIdentifier mismatch`
          );
        }

        assertIncludes(pbx.copyPhases, `${ext.name}.appex`, `${ext.name}.appex not embedded in App CopyFiles phase`);
      }

      const swiftSrc = combinedText(collectSwiftFiles(rootDir));
      assertMatch(swiftSrc, /import\s+DeviceActivity/, 'Swift sources missing import DeviceActivity');
      assertMatch(swiftSrc, /DeviceActivityCenter/, 'Swift sources missing DeviceActivityCenter');
      assertMatch(swiftSrc, /func\s+syncSchedules\b/, 'Swift plugin missing syncSchedules');
      assertIncludes(swiftSrc, 'osScheduledCount', 'Swift syncSchedules missing osScheduledCount');
    },
  },

  // =========================================================================
  // F2 — Android Native App Blocking (Tier 1)
  // =========================================================================
  {
    id: 'T1-F02-01',
    tier: 1,
    feature: 'F2',
    title: 'Android Manifest permissions, Gradle config, MainActivity registration & getCapabilities()',
    fn: async ({ rootDir }) => {
      const gradle = readIfExists(path.join(rootDir, 'android', 'app', 'build.gradle')) || '';
      const vars = readIfExists(path.join(rootDir, 'android', 'variables.gradle')) || '';
      assertIncludes(gradle, 'ch.atentia.clinical', 'android/app/build.gradle missing ch.atentia.clinical');
      assertMatch(vars, /minSdkVersion\s*=\s*24/, 'minSdkVersion must be 24');
      assertMatch(vars, /targetSdkVersion\s*=\s*36/, 'targetSdkVersion must be 36');

      const manifest = parseAndroidManifest(path.join(rootDir, 'android', 'app', 'src', 'main', 'AndroidManifest.xml'));
      for (const perm of [
        'android.permission.PACKAGE_USAGE_STATS',
        'android.permission.SYSTEM_ALERT_WINDOW',
        'android.permission.FOREGROUND_SERVICE',
        'android.permission.RECEIVE_BOOT_COMPLETED',
        'android.permission.POST_NOTIFICATIONS',
      ]) {
        assertIncludes(manifest.permissions, perm, `AndroidManifest.xml missing ${perm}`);
      }

      const jvmFiles = collectAndroidJvmFiles(rootDir);
      const jvmSrc = combinedText(jvmFiles);
      const mainActivity =
        readIfExists(path.join(rootDir, 'android', 'app', 'src', 'main', 'java', 'ch', 'atentia', 'clinical', 'MainActivity.java')) ||
        readIfExists(path.join(rootDir, 'android', 'app', 'src', 'main', 'java', 'ch', 'atentia', 'clinical', 'MainActivity.kt')) ||
        '';
      assertMatch(mainActivity, /registerPlugin\(\s*AtentiaShieldPlugin/, 'MainActivity must register AtentiaShieldPlugin');
      assertMatch(jvmSrc, /@CapacitorPlugin\([\s\S]*?name\s*=\s*"AtentiaShield"/, 'Missing @CapacitorPlugin(name = "AtentiaShield")');
      assertMatch(jvmSrc, /fun\s+getCapabilities\b|void\s+getCapabilities\b/, 'Android plugin missing getCapabilities');
      assertIncludes(jvmSrc, 'usageStatsGranted', 'Android getCapabilities missing usageStatsGranted');
      assertIncludes(jvmSrc, 'overlayGranted', 'Android getCapabilities missing overlayGranted');
    },
  },

  {
    id: 'T1-F02-02',
    tier: 1,
    feature: 'F2',
    title: 'Android <queries>/QUERY_ALL_PACKAGES & getInstalledApps() distractor detection',
    fn: async ({ rootDir }) => {
      const manifest = parseAndroidManifest(path.join(rootDir, 'android', 'app', 'src', 'main', 'AndroidManifest.xml'));
      assert(
        manifest.hasQueries || manifest.permissions.includes('android.permission.QUERY_ALL_PACKAGES'),
        'AndroidManifest.xml must declare <queries> or QUERY_ALL_PACKAGES for app discovery'
      );
      const jvmSrc = combinedText(collectAndroidJvmFiles(rootDir));
      assertMatch(jvmSrc, /fun\s+getInstalledApps\b|void\s+getInstalledApps\b/, 'Android plugin missing getInstalledApps');
      assertMatch(jvmSrc, /packageManager|queryIntentActivities|getInstalledApplications/, 'Android getInstalledApps must query PackageManager');
      assertIncludes(jvmSrc, 'isRecommendedDistractor', 'Android getInstalledApps missing isRecommendedDistractor flag');
      assertIncludes(jvmSrc, 'com.instagram.android', 'Android distractor list should recognize com.instagram.android');
    },
  },

  {
    id: 'T1-F02-03',
    tier: 1,
    feature: 'F2',
    title: 'Android AppMonitorService ForegroundService declaration & startBlockingSession()',
    fn: async ({ rootDir }) => {
      const manifest = parseAndroidManifest(path.join(rootDir, 'android', 'app', 'src', 'main', 'AndroidManifest.xml'));
      const monitorSvc = manifest.services.find((s) => /AppMonitorService/i.test(s.attrs['android:name'] || ''));
      assert(monitorSvc, 'AndroidManifest.xml missing AppMonitorService <service>');
      assert(monitorSvc.attrs['android:foregroundServiceType'], 'AppMonitorService missing android:foregroundServiceType');

      const jvmSrc = combinedText(collectAndroidJvmFiles(rootDir));
      assertMatch(jvmSrc, /class\s+AppMonitorService\b/, 'Missing AppMonitorService class');
      assertMatch(jvmSrc, /fun\s+startBlockingSession\b|void\s+startBlockingSession\b/, 'Android plugin missing startBlockingSession');
      assertMatch(jvmSrc, /fun\s+getBlockingStatus\b|void\s+getBlockingStatus\b/, 'Android plugin missing getBlockingStatus');
      assertMatch(jvmSrc, /startForegroundService|startForeground/, 'AppMonitorService must run as foreground service');
    },
  },

  {
    id: 'T1-F02-04',
    tier: 1,
    feature: 'F2',
    title: 'Android UsageStatsManager interception & ShieldOverlayActivity declaration',
    fn: async ({ rootDir }) => {
      const manifest = parseAndroidManifest(path.join(rootDir, 'android', 'app', 'src', 'main', 'AndroidManifest.xml'));
      const overlayAct = manifest.activities.find((a) => /ShieldOverlayActivity/i.test(a.attrs['android:name'] || ''));
      assert(overlayAct, 'AndroidManifest.xml missing ShieldOverlayActivity <activity>');

      const jvmSrc = combinedText(collectAndroidJvmFiles(rootDir));
      assertMatch(jvmSrc, /class\s+ShieldOverlayActivity\b/, 'Missing ShieldOverlayActivity class');
      assertMatch(jvmSrc, /UsageStatsManager/, 'AppMonitorService must use UsageStatsManager');
      assertMatch(jvmSrc, /UsageEvents|queryEvents/, 'AppMonitorService must inspect foreground UsageEvents');
      assertIncludes(jvmSrc, 'blockedAttemptCount', 'Android monitor/plugin must track blockedAttemptCount');
    },
  },

  {
    id: 'T1-F02-05',
    tier: 1,
    feature: 'F2',
    title: 'Android BootReceiver (BOOT_COMPLETED) & syncSchedules() persistence',
    fn: async ({ rootDir }) => {
      const manifest = parseAndroidManifest(path.join(rootDir, 'android', 'app', 'src', 'main', 'AndroidManifest.xml'));
      const bootReceiver = manifest.receivers.find(
        (r) => /BootReceiver/i.test(r.attrs['android:name'] || '') || r.actions.includes('android.intent.action.BOOT_COMPLETED')
      );
      assert(bootReceiver, 'AndroidManifest.xml missing BootReceiver for BOOT_COMPLETED');
      assertIncludes(bootReceiver.actions, 'android.intent.action.BOOT_COMPLETED', 'BootReceiver missing BOOT_COMPLETED action');

      const jvmSrc = combinedText(collectAndroidJvmFiles(rootDir));
      assertMatch(jvmSrc, /class\s+BootReceiver\b/, 'Missing BootReceiver class');
      assertMatch(jvmSrc, /fun\s+syncSchedules\b|void\s+syncSchedules\b/, 'Android plugin missing syncSchedules');
      assertIncludes(jvmSrc, 'osScheduledCount', 'Android syncSchedules missing osScheduledCount');
    },
  },

  // =========================================================================
  // F5 — Platform App Icons & Splash Assets (Tier 1)
  // =========================================================================
  {
    id: 'T1-F05-01',
    tier: 1,
    feature: 'F5',
    title: 'Web /icon.svg & /app-icon-192.png HTTP 200, non-Opal SVG & WELCOME render',
    needsBrowser: true,
    fn: async ({ rootDir, baseUrl, browser }) => {
      const svgRes = await fetch(`${baseUrl}/icon.svg`);
      assertEqual(svgRes.status, 200, 'GET /icon.svg status');
      const pngRes = await fetch(`${baseUrl}/app-icon-192.png`);
      assertEqual(pngRes.status, 200, 'GET /app-icon-192.png status');

      const svgInfo = parseSvgInfo(path.join(rootDir, 'public', 'icon.svg'));
      assert(svgInfo.isValidSvg, 'public/icon.svg is not valid SVG');
      assertEqual(svgInfo.opalMarkers.length, 0, `public/icon.svg retains Opal markers: ${svgInfo.opalMarkers.join(', ')}`);

      const pngMeta = parsePngMetadata(path.join(rootDir, 'public', 'app-icon-192.png'));
      assertEqual(pngMeta.width, 192, 'public/app-icon-192.png width');
      assertEqual(pngMeta.height, 192, 'public/app-icon-192.png height');
      assert(
        !pngMeta.sha256.startsWith(BASELINE_OPAL_SHA256_PREFIXES.webAppIcon192),
        'public/app-icon-192.png still matches baseline Opal icon hash'
      );

      const page = await openCleanPage(browser, baseUrl);
      try {
        const imgCheck = await page.evalJs(() => {
          const img = document.querySelector('img[src="/app-icon-192.png"]');
          return img ? { complete: img.complete, naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight } : null;
        });
        assert(imgCheck, 'WELCOME missing <img src="/app-icon-192.png">');
        assert(imgCheck.complete && imgCheck.naturalWidth === 192, `App icon img failed to load: ${JSON.stringify(imgCheck)}`);
        await assertZeroRuntimeErrors(page, 'T1-F05-01');
      } finally {
        await page.close();
      }
    },
  },

  {
    id: 'T1-F05-02',
    tier: 1,
    feature: 'F5',
    title: 'iOS AppIcon-512@2x.png (1024x1024 RGB no-alpha) & Splash.imageset (2732x2732)',
    fn: async ({ rootDir }) => {
      const appIconDir = path.join(rootDir, 'ios', 'App', 'App', 'Assets.xcassets', 'AppIcon.appiconset');
      const appContents = JSON.parse(fs.readFileSync(path.join(appIconDir, 'Contents.json'), 'utf8'));
      assert(Array.isArray(appContents.images) && appContents.images.length >= 1, 'AppIcon Contents.json empty');

      for (const entry of appContents.images) {
        const iconPath = path.join(appIconDir, entry.filename);
        assert(fs.existsSync(iconPath), `Missing iOS icon file referenced in Contents.json: ${entry.filename}`);
      }

      const icon1024 = parsePngMetadata(path.join(appIconDir, 'AppIcon-512@2x.png'));
      assertEqual(icon1024.width, 1024, 'iOS AppIcon-512@2x.png width');
      assertEqual(icon1024.height, 1024, 'iOS AppIcon-512@2x.png height');
      assertEqual(icon1024.colorType, 2, 'iOS AppIcon-512@2x.png must be colorType 2 (RGB, no alpha)');
      assert(!icon1024.hasTrns, 'iOS AppIcon-512@2x.png must not have tRNS transparency chunk');
      assert(
        !icon1024.sha256.startsWith(BASELINE_OPAL_SHA256_PREFIXES.iosAppIcon1024),
        'iOS AppIcon-512@2x.png still matches baseline Opal icon hash'
      );

      const splashDir = path.join(rootDir, 'ios', 'App', 'App', 'Assets.xcassets', 'Splash.imageset');
      const splashContents = JSON.parse(fs.readFileSync(path.join(splashDir, 'Contents.json'), 'utf8'));
      for (const entry of splashContents.images) {
        const spPath = path.join(splashDir, entry.filename);
        assert(fs.existsSync(spPath), `Missing iOS splash file: ${entry.filename}`);
        const spMeta = parsePngMetadata(spPath);
        assertEqual(spMeta.width, 2732, `${entry.filename} width`);
        assertEqual(spMeta.height, 2732, `${entry.filename} height`);
        assert(
          !spMeta.sha256.startsWith(BASELINE_OPAL_SHA256_PREFIXES.iosSplash),
          `${entry.filename} still matches baseline splash hash`
        );
      }
    },
  },

  {
    id: 'T1-F05-03',
    tier: 1,
    feature: 'F5',
    title: 'Android mipmap-* launcher/foreground PNG dimensions & non-Opal replacement',
    fn: async ({ rootDir }) => {
      const resDir = path.join(rootDir, 'android', 'app', 'src', 'main', 'res');
      const densities = [
        { dir: 'mipmap-mdpi', launcher: 48, fg: 108 },
        { dir: 'mipmap-hdpi', launcher: 72, fg: 162 },
        { dir: 'mipmap-xhdpi', launcher: 96, fg: 216 },
        { dir: 'mipmap-xxhdpi', launcher: 144, fg: 324 },
        { dir: 'mipmap-xxxhdpi', launcher: 192, fg: 432 },
      ];

      for (const d of densities) {
        for (const name of ['ic_launcher.png', 'ic_launcher_round.png']) {
          const p = path.join(resDir, d.dir, name);
          assert(fs.existsSync(p), `Missing ${d.dir}/${name}`);
          const meta = parsePngMetadata(p);
          assertEqual(meta.width, d.launcher, `${d.dir}/${name} width`);
          assertEqual(meta.height, d.launcher, `${d.dir}/${name} height`);
          if (d.dir === 'mipmap-xxxhdpi' && name === 'ic_launcher.png') {
            assert(
              !meta.sha256.startsWith(BASELINE_OPAL_SHA256_PREFIXES.webAppIcon192),
              'Android mipmap-xxxhdpi/ic_launcher.png still matches baseline Opal hash'
            );
          }
        }
        const fgPath = path.join(resDir, d.dir, 'ic_launcher_foreground.png');
        assert(fs.existsSync(fgPath), `Missing ${d.dir}/ic_launcher_foreground.png`);
        const fgMeta = parsePngMetadata(fgPath);
        assertEqual(fgMeta.width, d.fg, `${d.dir}/ic_launcher_foreground.png width`);
        assertEqual(fgMeta.height, d.fg, `${d.dir}/ic_launcher_foreground.png height`);
        if (d.dir === 'mipmap-xxxhdpi') {
          assert(
            !fgMeta.sha256.startsWith(BASELINE_OPAL_SHA256_PREFIXES.androidForeground432),
            'Android mipmap-xxxhdpi/ic_launcher_foreground.png still matches baseline Opal hash'
          );
        }
      }

      assert(fs.existsSync(path.join(resDir, 'mipmap-anydpi-v26', 'ic_launcher.xml')), 'Missing mipmap-anydpi-v26/ic_launcher.xml');
      assert(fs.existsSync(path.join(resDir, 'mipmap-anydpi-v26', 'ic_launcher_round.xml')), 'Missing mipmap-anydpi-v26/ic_launcher_round.xml');
    },
  },

  {
    id: 'T1-F05-04',
    tier: 1,
    feature: 'F5',
    title: 'Cross-platform Atentia clinical palette consistency (Web, iOS, Android icons)',
    fn: async ({ rootDir }) => {
      const webSvg = parseSvgInfo(path.join(rootDir, 'public', 'icon.svg'));
      assertEqual(webSvg.opalMarkers.length, 0, 'Web icon.svg retains Opal markers');
      const hasClinicalColor = webSvg.hexColors.some((c) =>
        ['#2563EB', '#3B82F6', '#0D9488', '#1D4ED8', '#0F766E', '#F4F7FB', '#0B1220', '#1E3A8A', '#14B8A6'].includes(c)
      );
      assert(hasClinicalColor, `public/icon.svg colors (${webSvg.hexColors.join(', ')}) do not reflect Atentia clinical palette`);

      const webPng = parsePngMetadata(path.join(rootDir, 'public', 'app-icon-192.png'), { samplePixels: true });
      const iosPng = parsePngMetadata(
        path.join(rootDir, 'ios', 'App', 'App', 'Assets.xcassets', 'AppIcon.appiconset', 'AppIcon-512@2x.png'),
        { samplePixels: true }
      );
      const androidPng = parsePngMetadata(
        path.join(rootDir, 'android', 'app', 'src', 'main', 'res', 'mipmap-xxxhdpi', 'ic_launcher.png'),
        { samplePixels: true }
      );

      for (const [label, meta] of [
        ['Web 192', webPng],
        ['iOS 1024', iosPng],
        ['Android xxxhdpi', androidPng],
      ]) {
        assert(meta.paletteSample, `Failed to decode pixel palette for ${label}`);
        assert(
          meta.paletteSample.clinicalBlueTealRatio > 0,
          `${label} lacks Atentia clinical blue/teal palette (ratio=${JSON.stringify(meta.paletteSample)})`
        );
        assert(
          meta.paletteSample.darkObsidianRatio < 0.85,
          `${label} appears dark-obsidian dominated like Opal (${meta.paletteSample.darkObsidianRatio.toFixed(2)})`
        );
      }
    },
  },

  {
    id: 'T1-F05-05',
    tier: 1,
    feature: 'F5',
    title: 'Capacitor config & synced native public/ icon assets match public/',
    fn: async ({ rootDir, skipHeavyCli }) => {
      const capTs = fs.readFileSync(path.join(rootDir, 'capacitor.config.ts'), 'utf8');
      assertIncludes(capTs, "appId: 'ch.atentia.clinical'", 'capacitor.config.ts appId mismatch');
      assertIncludes(capTs, "appName: 'ATENTIA'", 'capacitor.config.ts appName mismatch');
      assertNotIncludes(capTs, '#F7F7F5', 'capacitor.config.ts still uses legacy #F7F7F5 instead of clinical palette');

      if (!skipHeavyCli) {
        const res = runCliCommand('npx', ['cap', 'sync'], { cwd: rootDir, timeoutMs: 120_000 });
        assertEqual(res.exitCode, 0, `npx cap sync failed:\n${res.stdout}\n${res.stderr}`);
      }

      const pubSvgHash = sha256File(path.join(rootDir, 'public', 'icon.svg'));
      const pubPngHash = sha256File(path.join(rootDir, 'public', 'app-icon-192.png'));

      const iosPubSvg = path.join(rootDir, 'ios', 'App', 'App', 'public', 'icon.svg');
      const iosPubPng = path.join(rootDir, 'ios', 'App', 'App', 'public', 'app-icon-192.png');
      const andPubSvg = path.join(rootDir, 'android', 'app', 'src', 'main', 'assets', 'public', 'icon.svg');
      const andPubPng = path.join(rootDir, 'android', 'app', 'src', 'main', 'assets', 'public', 'app-icon-192.png');

      for (const p of [iosPubSvg, iosPubPng, andPubSvg, andPubPng]) {
        assert(fs.existsSync(p), `Missing synced public asset: ${p}`);
      }
      assertEqual(sha256File(iosPubSvg), pubSvgHash, 'iOS public/icon.svg out of sync with public/icon.svg');
      assertEqual(sha256File(iosPubPng), pubPngHash, 'iOS public/app-icon-192.png out of sync');
      assertEqual(sha256File(andPubSvg), pubSvgHash, 'Android public/icon.svg out of sync with public/icon.svg');
      assertEqual(sha256File(andPubPng), pubPngHash, 'Android public/app-icon-192.png out of sync');
    },
  },

  // =========================================================================
  // F13 — Release Safety, CI & Local Builds (Tier 1)
  // =========================================================================
  {
    id: 'T1-F13-01',
    tier: 1,
    feature: 'F13',
    title: 'npm run typecheck, npm test, and web build readiness',
    fn: async ({ rootDir, skipHeavyCli }) => {
      const tc = runCliCommand('npm', ['run', 'typecheck'], { cwd: rootDir, timeoutMs: 60_000 });
      assertEqual(tc.exitCode, 0, `npm run typecheck failed:\n${tc.stdout}\n${tc.stderr}`);

      const tst = runCliCommand('npm', ['test'], { cwd: rootDir, timeoutMs: 60_000 });
      assertEqual(tst.exitCode, 0, `npm test failed:\n${tst.stdout}\n${tst.stderr}`);

      if (!skipHeavyCli) {
        const bld = runCliCommand('npm', ['run', 'build'], { cwd: rootDir, timeoutMs: 120_000 });
        assertEqual(bld.exitCode, 0, `npm run build failed:\n${bld.stdout}\n${bld.stderr}`);
      }
      assert(fs.existsSync(path.join(rootDir, 'dist', 'index.html')), 'dist/index.html missing');
    },
  },

  {
    id: 'T1-F13-02',
    tier: 1,
    feature: 'F13',
    title: 'npx cap sync & synchronized Capacitor plugin manifests',
    fn: async ({ rootDir, skipHeavyCli }) => {
      if (!skipHeavyCli) {
        const res = runCliCommand('npx', ['cap', 'sync'], { cwd: rootDir, timeoutMs: 120_000 });
        assertEqual(res.exitCode, 0, `npx cap sync failed:\n${res.stdout}\n${res.stderr}`);
      }

      const iosCapJson = path.join(rootDir, 'ios', 'App', 'App', 'capacitor.config.json');
      const andCapJson = path.join(rootDir, 'android', 'app', 'src', 'main', 'assets', 'capacitor.config.json');
      assert(fs.existsSync(iosCapJson), 'Missing ios/App/App/capacitor.config.json');
      assert(fs.existsSync(andCapJson), 'Missing android/app/src/main/assets/capacitor.config.json');

      const iosCfg = JSON.parse(fs.readFileSync(iosCapJson, 'utf8'));
      const andCfg = JSON.parse(fs.readFileSync(andCapJson, 'utf8'));
      assertEqual(iosCfg.appId, 'ch.atentia.clinical', 'iOS synced capacitor.config.json appId');
      assertEqual(andCfg.appId, 'ch.atentia.clinical', 'Android synced capacitor.config.json appId');
      assert(
        Array.isArray(iosCfg.packageClassList) && iosCfg.packageClassList.includes('PurchasesPlugin'),
        'iOS capacitor.config.json packageClassList missing PurchasesPlugin'
      );
      const swiftSrc = combinedText(collectSwiftFiles(rootDir));
      assertMatch(swiftSrc, /registerPluginInstance\(\s*AtentiaShieldPlugin/, 'iOS bridge missing registerPluginInstance(AtentiaShieldPlugin())');
      const mainAct =
        readIfExists(path.join(rootDir, 'android', 'app', 'src', 'main', 'java', 'ch', 'atentia', 'clinical', 'MainActivity.java')) || '';
      assertMatch(mainAct, /registerPlugin\(\s*AtentiaShieldPlugin/, 'Android MainActivity missing registerPlugin(AtentiaShieldPlugin)');
    },
  },

  {
    id: 'T1-F13-03',
    tier: 1,
    feature: 'F13',
    title: 'Android Gradle testDebugUnitTest & assembleDebug (JDK 21)',
    fn: async ({ rootDir, skipHeavyCli }) => {
      const gradlew = path.join(rootDir, 'android', process.platform === 'win32' ? 'gradlew.bat' : 'gradlew');
      assert(fs.existsSync(gradlew), `Missing Gradle wrapper: ${gradlew}`);

      const unitTests = collectFilesRecursive(
        path.join(rootDir, 'android', 'app', 'src', 'test'),
        (_, name) => name.endsWith('.kt') || name.endsWith('.java')
      );
      assertGreaterThan(unitTests.length, 0, 'No Android JVM unit test files found under android/app/src/test');

      if (!skipHeavyCli) {
        const cmd = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
        const res = runCliCommand(cmd, ['testDebugUnitTest', 'assembleDebug'], {
          cwd: path.join(rootDir, 'android'),
          timeoutMs: 240_000,
        });
        assertEqual(res.exitCode, 0, `Android Gradle build/test failed:\n${res.stdout}\n${res.stderr}`);
        const apkPath = path.join(rootDir, 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
        assert(fs.existsSync(apkPath), `Expected debug APK not produced: ${apkPath}`);
      }
    },
  },

  {
    id: 'T1-F13-04',
    tier: 1,
    feature: 'F13',
    title: 'Release safety: ios-build.yml protects ASC Build #7 & zero repo secrets',
    fn: async ({ rootDir }) => {
      const wfDir = path.join(rootDir, '.github', 'workflows');
      assert(fs.existsSync(wfDir), 'Missing .github/workflows');
      const workflows = fs.readdirSync(wfDir).filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'));
      assertGreaterThan(workflows.length, 0, 'No workflow YAML files found');

      for (const wfName of workflows) {
        const wf = inspectGithubWorkflow(path.join(wfDir, wfName));
        if (wf.hasAltoolUpload) {
          assert(
            !wf.triggersPushToMain && !wf.triggersPullRequest,
            `${wfName} runs App Store Connect upload on push/PR — threatens live Build #7!`
          );
          assert(
            wf.hasUploadGate,
            `${wfName} contains ASC upload without explicit opt-in input guard`
          );
          assert(
            wf.uploadDefaultSafe,
            `${wfName} ASC upload input must default to a safe non-uploading value`
          );
        }
      }

      const scan = scanRepoForSecrets(rootDir);
      assertEqual(scan.forbiddenFiles.length, 0, `Forbidden secret/cert files found: ${scan.forbiddenFiles.join(', ')}`);
      assertEqual(scan.secretHits.length, 0, `Hardcoded secret patterns found: ${JSON.stringify(scan.secretHits)}`);
    },
  },

  {
    id: 'T1-F13-05',
    tier: 1,
    feature: 'F13',
    title: 'iOS non-uploading CI verification workflow & Xcode/SPM target integrity',
    fn: async ({ rootDir }) => {
      const wfDir = path.join(rootDir, '.github', 'workflows');
      const workflows = fs
        .readdirSync(wfDir)
        .filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'))
        .map((f) => inspectGithubWorkflow(path.join(wfDir, f)));
      assert(
        workflows.some((wf) => wf.hasNonUploadCheck),
        'No non-uploading iOS verification job (CODE_SIGNING_ALLOWED=NO / Simulator) found in .github/workflows/'
      );

      const spmPath = path.join(rootDir, 'ios', 'App', 'CapApp-SPM', 'Package.swift');
      assert(fs.existsSync(spmPath), 'Missing ios/App/CapApp-SPM/Package.swift');
      const pbx = parsePbxproj(path.join(rootDir, 'ios', 'App', 'App.xcodeproj', 'project.pbxproj'));
      assert(pbx.targets.some((t) => t.name === 'App'), 'App target missing');
      assert(pbx.targets.some((t) => t.name === 'DeviceActivityMonitorExtension'), 'DeviceActivityMonitorExtension missing');
      assert(pbx.targets.some((t) => t.name === 'ShieldConfigurationExtension'), 'ShieldConfigurationExtension missing');
      assert(pbx.targets.some((t) => t.name === 'ShieldActionExtension'), 'ShieldActionExtension missing');
      assertIncludes(pbx.sourcesPhase, 'AtentiaShieldPlugin.swift', 'AtentiaShieldPlugin.swift not registered in PBXSourcesBuildPhase');
    },
  },

  // =========================================================================
  // F15 — Physical Device Verification Checklist (Tier 1)
  // =========================================================================
  {
    id: 'T1-F15-01',
    tier: 1,
    feature: 'F15',
    title: 'docs/DEVICE_VERIFICATION_CHECKLIST.md exists with iOS & Android sections',
    fn: async ({ rootDir }) => {
      const docPath = path.join(rootDir, 'docs', 'DEVICE_VERIFICATION_CHECKLIST.md');
      assert(fs.existsSync(docPath), `Missing ${docPath}`);
      const md = fs.readFileSync(docPath, 'utf8');
      assertGreaterThan(md.trim().length, 500, 'DEVICE_VERIFICATION_CHECKLIST.md is unexpectedly short');
      assertMatch(md, /##+[^\n]*(iPhone|iOS)/i, 'Checklist missing dedicated Physical iPhone / iOS section');
      assertMatch(md, /##+[^\n]*Android/i, 'Checklist missing dedicated Physical Android section');
      assertMatch(md, /(?:^|\n)\s*(?:1\.|-\s*\[\s*\])/m, 'Checklist missing numbered steps or checkboxes');
    },
  },

  {
    id: 'T1-F15-02',
    tier: 1,
    feature: 'F15',
    title: 'Checklist iOS section covers Team U3YT2CXH58, FamilyControls, picker, Instagram shield & schedules',
    fn: async ({ rootDir }) => {
      const md = readIfExists(path.join(rootDir, 'docs', 'DEVICE_VERIFICATION_CHECKLIST.md'));
      assert(md, 'Missing docs/DEVICE_VERIFICATION_CHECKLIST.md');
      assertIncludes(md, 'U3YT2CXH58', 'Checklist missing Team ID U3YT2CXH58');
      assertMatch(md, /Family\s*Controls|FamilyControls/i, 'Checklist missing FamilyControls');
      assertIncludes(md, 'entitlement_pending', 'Checklist missing entitlement_pending check');
      assertIncludes(md, 'FamilyActivityPicker', 'Checklist missing FamilyActivityPicker step');
      assertMatch(md, /Instagram/i, 'Checklist missing Instagram blocking test');
      assertMatch(md, /ManagedSettings|Shield/i, 'Checklist missing ManagedSettings / Shield verification');
      assertMatch(md, /schedule|DeviceActivity|strict/i, 'Checklist missing schedule / strict mode verification');
    },
  },

  {
    id: 'T1-F15-03',
    tier: 1,
    feature: 'F15',
    title: 'Checklist Android section covers UsageStats, Overlay, Notifications, Instagram overlay & BootReceiver',
    fn: async ({ rootDir }) => {
      const md = readIfExists(path.join(rootDir, 'docs', 'DEVICE_VERIFICATION_CHECKLIST.md'));
      assert(md, 'Missing docs/DEVICE_VERIFICATION_CHECKLIST.md');
      assertMatch(md, /PACKAGE_USAGE_STATS|Usage Access/i, 'Checklist missing Usage Access permission step');
      assertMatch(md, /SYSTEM_ALERT_WINDOW|Display over other apps/i, 'Checklist missing Overlay permission step');
      assertMatch(md, /POST_NOTIFICATIONS|Notification/i, 'Checklist missing Notification permission step');
      assertIncludes(md, 'ShieldOverlayActivity', 'Checklist missing ShieldOverlayActivity verification');
      assertIncludes(md, 'BootReceiver', 'Checklist missing BootReceiver verification');
    },
  },

  {
    id: 'T1-F15-04',
    tier: 1,
    feature: 'F15',
    title: 'Checklist covers ch.atentia.clinical Sandbox StoreKit/Play restore, Manage Subscription & ASC Build #7 safety',
    fn: async ({ rootDir }) => {
      const md = readIfExists(path.join(rootDir, 'docs', 'DEVICE_VERIFICATION_CHECKLIST.md'));
      assert(md, 'Missing docs/DEVICE_VERIFICATION_CHECKLIST.md');
      assertIncludes(md, 'ch.atentia.clinical', 'Checklist missing bundle/app ID ch.atentia.clinical');
      assertMatch(md, /StoreKit|Sandbox|Google Play/i, 'Checklist missing StoreKit/Play billing verification');
      assertMatch(md, /Restore/i, 'Checklist missing Restore Purchases check');
      assertMatch(md, /Manage Subscription|manageSubscriptions|cancel/i, 'Checklist missing 1-tap subscription management check');
      assertMatch(md, /Build\s*#?7|Waiting for Review|App Store Connect/i, 'Checklist missing ASC Build #7 release safety check');
    },
  },

  {
    id: 'T1-F15-05',
    tier: 1,
    feature: 'F15',
    title: 'Checklist includes Expected Result, Pass/Fail checkboxes, OS/device metadata & evidence capture',
    fn: async ({ rootDir }) => {
      const md = readIfExists(path.join(rootDir, 'docs', 'DEVICE_VERIFICATION_CHECKLIST.md'));
      assert(md, 'Missing docs/DEVICE_VERIFICATION_CHECKLIST.md');
      assertMatch(md, /- \[ \]/, 'Checklist missing interactive [ ] checkboxes');
      assertMatch(md, /Expected Result|Expected/i, 'Checklist missing Expected Result fields');
      assertMatch(md, /Pass\s*\/\s*Fail|Pass.*Fail/i, 'Checklist missing Pass/Fail sign-off fields');
      assertMatch(md, /OS Version|Device Model|iOS Version|Android Version/i, 'Checklist missing device OS/model metadata fields');
      assertMatch(md, /Screenshot|Log|Evidence/i, 'Checklist missing screenshot/log evidence criteria');
    },
  },
]);
