import { assert, assertEqual } from './reporters.mjs';

export const SHIELD_PLUGIN_METHODS = [
  'getCapabilities',
  'requestAuthorization',
  'openPermissionSettings',
  'presentAppPicker',
  'getInstalledApps',
  'startBlockingSession',
  'stopBlockingSession',
  'syncSchedules',
  'getBlockingStatus',
];

export const OPAL_AND_GAMIFICATION_MARKERS = [
  'Crystal Vault',
  'Odak Kristalleri',
  'Quartz Spark',
  'Emerald Will',
  'Sapphire Depth',
  'Obsidian Shield',
  'Diamond Mind',
  'Polaris Star',
  'Day Streak',
  'Günlük Seri',
  'Obsidian Night',
  'Obsidyen Gece',
  '+40 XP',
  '+150 XP',
  '+15 min saved',
  '+15 dk kazanım',
];

export function buildNavigatorLanguageInitScript(language = 'en-US') {
  return `
    (() => {
      try {
        Object.defineProperty(navigator, 'language', {
          get: () => ${JSON.stringify(language)},
          configurable: true,
        });
        Object.defineProperty(navigator, 'languages', {
          get: () => [${JSON.stringify(language)}],
          configurable: true,
        });
      } catch {}
    })();
  `;
}

export function buildOfflineInitScript() {
  return `
    (() => {
      try {
        Object.defineProperty(navigator, 'onLine', {
          get: () => false,
          configurable: true,
        });
      } catch {}
    })();
  `;
}

/**
 * Injects a simulated native Capacitor bridge BEFORE @capacitor/core initializes.
 * Leaves Preferences / localStorage intact via CapacitorCustomPlatform web fallback.
 */
export function buildAtentiaShieldInitScript({
  platform = 'ios',
  capabilities = null,
  requestAuthorizationResult = { granted: true, status: 'approved' },
  installedApps = [
    { id: 'com.burbn.instagram', label: 'Instagram', isRecommendedDistractor: true },
    { id: 'com.zhiliaoapp.musically', label: 'TikTok', isRecommendedDistractor: true },
  ],
  pickerResult = {
    cancelled: false,
    selectionCount: 2,
    selectedApps: [
      { id: 'app_1', label: 'Instagram', category: 'Social' },
      { id: 'app_2', label: 'TikTok', category: 'Social' },
    ],
    selectionToken: 'mock-family-selection-token-v1',
  },
  blockingStatus = {
    active: false,
    osEnforced: false,
    blockedAttemptCount: 0,
  },
  startBlockingResult = { active: true, osEnforced: true },
  stopBlockingResult = { active: false, blockedAttemptCount: 0 },
  syncSchedulesResult = { synced: true, osScheduledCount: 1 },
  nativePurchases = null,
} = {}) {
  const defaultCaps =
    platform === 'ios'
      ? {
          platform: 'ios',
          familyControlsSupported: true,
          familyControlsEntitlementStatus: 'approved',
          authorizationStatus: 'approved',
          notificationsGranted: true,
          detailMessage: 'FamilyControls authorized on Team U3YT2CXH58.',
        }
      : {
          platform: 'android',
          familyControlsSupported: false,
          familyControlsEntitlementStatus: 'unsupported',
          authorizationStatus: 'approved',
          usageStatsGranted: true,
          overlayGranted: true,
          accessibilityEnabled: false,
          notificationsGranted: true,
          detailMessage: 'Android UsageStats and Overlay permissions granted.',
        };

  const config = {
    platform,
    capabilities: capabilities ? { ...defaultCaps, ...capabilities } : defaultCaps,
    requestAuthorizationResult,
    installedApps,
    pickerResult,
    blockingStatus,
    startBlockingResult,
    stopBlockingResult,
    syncSchedulesResult,
    nativePurchases,
  };

  return `
    (() => {
      const cfg = ${JSON.stringify(config)};
      const calls = [];
      window.__ATENTIA_SHIELD_CALLS__ = calls;
      window.__ATENTIA_BILLING_CALLS__ = [];
      window.CapacitorCustomPlatform = { name: cfg.platform };

      const pluginHeaders = [
        {
          name: 'AtentiaShield',
          methods: ${JSON.stringify(
            SHIELD_PLUGIN_METHODS.map((name) => ({ name, rtype: 'promise' }))
          )},
        },
        {
          name: 'Browser',
          methods: [{ name: 'open', rtype: 'promise' }, { name: 'close', rtype: 'promise' }],
        },
        {
          name: 'SplashScreen',
          methods: [{ name: 'hide', rtype: 'promise' }, { name: 'show', rtype: 'promise' }],
        },
        {
          name: 'StatusBar',
          methods: [
            { name: 'setStyle', rtype: 'promise' },
            { name: 'setBackgroundColor', rtype: 'promise' },
          ],
        },
        {
          name: 'Haptics',
          methods: [
            { name: 'impact', rtype: 'promise' },
            { name: 'selectionStart', rtype: 'promise' },
            { name: 'selectionChanged', rtype: 'promise' },
            { name: 'selectionEnd', rtype: 'promise' },
          ],
        },
      ];

      pluginHeaders.push({
        name: 'NativePurchases',
        methods: [
          { name: 'getProducts', rtype: 'promise' },
          { name: 'getPurchases', rtype: 'promise' },
          { name: 'purchaseProduct', rtype: 'promise' },
          { name: 'restorePurchases', rtype: 'promise' },
          { name: 'manageSubscriptions', rtype: 'promise' },
          { name: 'isBillingSupported', rtype: 'promise' },
        ],
      });

      const cap = (window.Capacitor = window.Capacitor || {});
      cap.PluginHeaders = pluginHeaders;
      cap.nativeCallback = () => undefined;
      cap.nativePromise = async (pluginName, methodName, options) => {
        if (pluginName === 'AtentiaShield') {
          calls.push({ method: methodName, options: options ?? null, ts: Date.now() });
          switch (methodName) {
            case 'getCapabilities':
              return cfg.capabilities;
            case 'requestAuthorization':
              if (cfg.requestAuthorizationResult?.granted) {
                cfg.capabilities.authorizationStatus = 'approved';
              }
              return cfg.requestAuthorizationResult;
            case 'openPermissionSettings':
              return { opened: true };
            case 'presentAppPicker':
              return cfg.pickerResult;
            case 'getInstalledApps':
              return { apps: cfg.installedApps };
            case 'startBlockingSession':
              if (
                !options ||
                !Number.isFinite(options.durationMinutes) ||
                options.durationMinutes <= 0 ||
                !Array.isArray(options.blockedAppIds) ||
                options.blockedAppIds.length === 0
              ) {
                return { active: false, osEnforced: false, reason: 'invalid_session_params' };
              }
              if (cfg.capabilities.familyControlsEntitlementStatus === 'entitlement_pending') {
                return { active: false, osEnforced: false, reason: 'entitlement_pending' };
              }
              if (cfg.platform === 'android' && !cfg.capabilities.usageStatsGranted) {
                return { active: false, osEnforced: false, reason: 'usage_stats_missing' };
              }
              cfg.blockingStatus = {
                active: Boolean(cfg.startBlockingResult.active),
                osEnforced: Boolean(cfg.startBlockingResult.osEnforced),
                activeSessionId: options.sessionId,
                remainingSeconds: Math.round(options.durationMinutes * 60),
                blockedAttemptCount: cfg.blockingStatus.blockedAttemptCount || 0,
              };
              return cfg.startBlockingResult;
            case 'stopBlockingSession':
              cfg.blockingStatus = {
                active: false,
                osEnforced: false,
                blockedAttemptCount: cfg.blockingStatus.blockedAttemptCount || 0,
              };
              return cfg.stopBlockingResult;
            case 'syncSchedules': {
              const enabledCount = Array.isArray(options?.schedules)
                ? options.schedules.filter((s) => s && s.enabled).length
                : cfg.syncSchedulesResult.osScheduledCount;
              return { synced: true, osScheduledCount: enabledCount };
            }
            case 'getBlockingStatus':
              return cfg.blockingStatus;
            default:
              return {};
          }
        }
        if (pluginName === 'NativePurchases') {
          window.__ATENTIA_BILLING_CALLS__.push({ method: methodName, options: options ?? null });
          if (cfg.nativePurchases && methodName in cfg.nativePurchases) {
            const val = cfg.nativePurchases[methodName];
            if (val && val.__throw) {
              throw new Error(val.__throw);
            }
            return val;
          }
          if (methodName === 'getPurchases') return { purchases: [] };
          if (methodName === 'getProducts') return { products: [] };
          if (methodName === 'isBillingSupported') return { isBillingSupported: true };
          return {};
        }
        if (pluginName === 'Browser' && methodName === 'open') {
          window.__ATENTIA_OPENED_URLS__ = window.__ATENTIA_OPENED_URLS__ || [];
          window.__ATENTIA_OPENED_URLS__.push(options?.url || '');
          return {};
        }
        return {};
      };
    })();
  `;
}

export async function openCleanPage(
  browser,
  baseUrl,
  {
    path = '/',
    viewport = { width: 390, height: 844, deviceScaleFactor: 2, mobile: true },
    initScripts = [],
    blockPatterns = [],
    offline = false,
    waitHydrated = true,
  } = {}
) {
  const page = await browser.newPageContext({
    viewport,
    initScripts,
    blockPatterns,
    offline,
  });
  await page.goto(`${baseUrl}${path}`);
  if (waitHydrated) {
    await page.waitForFn(() => {
      const root = document.getElementById('root');
      return Boolean(root && root.children.length > 0 && (document.body?.innerText || '').trim().length > 0);
    });
  }
  return page;
}

/**
 * Seeds a valid baseline AssessmentSession + UserProfile + ProtocolDays in IndexedDB
 * and Preferences, reloads, and navigates to the requested PROTOCOL_DASHBOARD tab.
 */
export async function seedBaselineAndOpenDashboard(
  page,
  {
    locale = 'en',
    theme = 'light',
    tab = 'SHIELD',
    hasProEntitlement = true,
    displayName = '',
  } = {}
) {
  await page.evalJs(
    async ({ locale: loc, theme: thm, hasProEntitlement: pro, displayName: dName }) => {
      const now = Date.now();
      const iso = new Date(now).toISOString();
      localStorage.setItem('CapacitorStorage.atentia_locale_v1', loc);
      localStorage.setItem('CapacitorStorage.atentia_theme_v1', thm);

      if (pro) {
        localStorage.setItem(
          'CapacitorStorage.atentia_entitlement_cache_v1',
          JSON.stringify({
            isActive: true,
            expirationDateIso: new Date(now + 10 * 86400000).toISOString(),
            lastVerifiedEpochMs: now,
            source: 'STOREKIT2_DIRECT',
          })
        );
      } else {
        localStorage.removeItem('CapacitorStorage.atentia_entitlement_cache_v1');
      }

      const sessionId = 'e2e-seed-ses-1';
      const baselineReport = {
        sessionId,
        referenceCode: 'ATN-E2E-01',
        createdAtIso: iso,
        ageBracket: '25-34',
        compositeCii: 68,
        agePercentile: 62,
        clinicalBand: 'MILD_FRICTION_LOSS',
        primaryWeakAxis: 'IMPULSE_INHIBITION',
        axes: {
          inhib: { key: 'IMPULSE_INHIBITION', objectiveScore: 60, psychometricScore: 64, finalScore: 61, isDeviated: true },
          vigil: { key: 'VIGILANCE_STABILITY', objectiveScore: 72, psychometricScore: 70, finalScore: 71, isDeviated: false },
          switchAxis: { key: 'COGNITIVE_FLEXIBILITY', objectiveScore: 70, psychometricScore: 68, finalScore: 69, isDeviated: false },
          memory: { key: 'INTENTION_WORKING_MEMORY', objectiveScore: 75, psychometricScore: 72, finalScore: 74, isDeviated: false },
        },
        sart: { goTrials: 20, noGoTrials: 5, commissions: 2, omissions: 0, commissionRate: 0.4, meanGoRtMs: 360, medianGoRtMs: 350, postErrorSlowingMs: 28, pesStatus: 'ADAPTIVE' },
        pvt: { totalTrials: 8, validCount: 8, falseStarts: 0, lapsesCount: 0, medianRtMs: 295, meanRtMs: 302, fastest10PctMs: 245, slowest10PctMs: 340 },
        taskSwitch: { totalTrials: 20, repeatCount: 10, switchCount: 10, repeatMeanRtMs: 520, switchMeanRtMs: 630, netSwitchCostMs: 110, accuracyPercent: 90 },
        prospectiveMemory: { status: 'PASS_DIRECT', encodingDurationMs: 2500, decisionLatencyMs: 920 },
        exGaussian: { meanMs: 360, sdMs: 58, skewness: 0.4, muMs: 310, sigmaMs: 36, tauMomMs: 42, ips85_15Ms: 85, tauEffectiveMs: 42, usedWprFallback: false, validCount: 20, cov: 0.16 },
        ezDiffusion: { driftRateV: 0.24, boundarySeparationA: 0.11, nonDecisionTimeTerSec: 0.21, adjustedAccuracyPc: 0.9, rawAccuracyPc: 0.9, trialCount: 20 },
        psychometrics: { inhib: 64, vigil: 70, switchAxis: 68, memory: 72 },
        telemetry: null,
        telemetryInput: null,
        displayRefreshHz: 60,
        rawMedianRtMs: 295,
        rci: null,
      };

      const sessionRecord = {
        sessionId,
        createdAtEpochMs: now - 3600_000,
        createdAtIso: iso,
        weekIndex: 0,
        retestIndex: 0,
        ageBracket: '25-34',
        compositeCii: 68,
        primaryWeakAxis: 'IMPULSE_INHIBITION',
        telemetrySkipped: true,
        psychometricResponses: { Q1_CFQ: 2, Q2_MAAS: 2, Q3_MMI: 2, Q4_ASRS: 2, Q5_DISC: 2, Q6_RES: 2 },
        report: baselineReport,
      };

      const profileRecord = {
        id: 'primary_user',
        ageBracket: '25-34',
        locale: loc,
        theme: thm,
        notificationsEnabled: false,
        protocolStartedAtEpochMs: now - 3600_000,
        primaryWeakAxis: 'IMPULSE_INHIBITION',
        baselineSessionId: sessionId,
        latestSessionId: sessionId,
        createdAtIso: iso,
        displayName: dName,
      };

      const day1 = {
        dayNumber: 1,
        weekPhase: 'FRICTION',
        assignedExerciseType: 'ANTI_SACCADE',
        baseDoseValue: 18,
        targetDoseValue: 22,
        targetDoseUnit: 'TRIALS',
        isBoostedByWeakAxis: true,
        citationShort: 'Hutton (2008)',
        requiresWeeklyRetest: false,
        exerciseCompleted: false,
        behavioralTaskCompleted: false,
        retestCompleted: false,
        isCompleted: false,
        completedAtEpochMs: null,
      };

      await new Promise((resolve, reject) => {
        const req = indexedDB.open('AtentiaClinicalDB_v1');
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('userProfile')) db.createObjectStore('userProfile', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('assessmentSessions')) db.createObjectStore('assessmentSessions', { keyPath: 'sessionId' });
          if (!db.objectStoreNames.contains('rawTrials')) db.createObjectStore('rawTrials', { keyPath: 'id', autoIncrement: true });
          if (!db.objectStoreNames.contains('telemetryLogs')) db.createObjectStore('telemetryLogs', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('protocolDays')) db.createObjectStore('protocolDays', { keyPath: 'dayNumber' });
          if (!db.objectStoreNames.contains('exerciseSessions')) db.createObjectStore('exerciseSessions', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('entitlementCache')) db.createObjectStore('entitlementCache', { keyPath: 'id' });
        };
        req.onsuccess = () => {
          const db = req.result;
          const stores = ['userProfile', 'assessmentSessions', 'protocolDays', ...(pro ? ['entitlementCache'] : [])];
          const tx = db.transaction(stores, 'readwrite');
          tx.objectStore('userProfile').put(profileRecord);
          tx.objectStore('assessmentSessions').put(sessionRecord);
          tx.objectStore('protocolDays').put(day1);
          if (pro) {
            tx.objectStore('entitlementCache').put({
              id: 'primary_entitlement',
              isActive: true,
              expirationDateIso: new Date(now + 10 * 86400000).toISOString(),
              lastVerifiedEpochMs: now,
              source: 'STOREKIT2_DIRECT',
            });
          }
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      });
    },
    { locale, theme, hasProEntitlement, displayName }
  );

  await page.reload();
  await page.waitForText(/(Return to Shield|Kalkan & Günlük|Open Daily Focus Arena|Odak Arenasını Aç)/i, { timeoutMs: 10_000 });
  await page.clickText(/(Return to Shield|Kalkan & Günlük|Open Daily Focus Arena|Odak Arenasını Aç)/i);
  await page.waitForSelector('nav');
  if (tab && tab !== 'PROTOCOL') {
    await goToDashboardTab(page, tab);
  }
}

const TAB_PATTERNS = {
  SHIELD: /^(Shield|Kalkan)$/i,
  PROTOCOL: /^(Today|Bugün)$/i,
  EXERCISES: /^(Games|Oyunlar)$/i,
  RCI_CHART: /^(Stats|Gelişim)$/i,
  SETTINGS: /^(Profile|Profil)$/i,
};

export async function goToDashboardTab(page, tabId) {
  const pattern = TAB_PATTERNS[tabId] || new RegExp(tabId, 'i');
  await page.clickText(pattern, { selector: 'nav button' });
  await new Promise((r) => setTimeout(r, 120));
}

export async function toggleWelcomeLocale(page, targetLocale) {
  const label = targetLocale === 'tr' ? 'TR' : 'EN';
  await page.clickText(label, { selector: 'header button', exact: true });
  await page.waitForFn((loc) => document.documentElement.lang === loc, [targetLocale]);
}

export async function assertZeroRuntimeErrors(page, contextLabel = '') {
  const { consoleErrors, pageErrors, logErrors, failedRequests } = page.getErrors();
  const problems = [];
  if (consoleErrors.length > 0) problems.push(`consoleErrors: ${consoleErrors.join(' | ')}`);
  if (pageErrors.length > 0) problems.push(`pageErrors: ${pageErrors.join(' | ')}`);
  if (logErrors.length > 0) problems.push(`logErrors: ${logErrors.join(' | ')}`);
  if (failedRequests.length > 0) problems.push(`failedRequests: ${JSON.stringify(failedRequests)}`);
  assert(
    problems.length === 0,
    `Runtime errors detected${contextLabel ? ` (${contextLabel})` : ''}:\n${problems.join('\n')}`
  );
}

export async function assertZeroOpalOrGamificationInDom(page) {
  const audit = await page.evalJs((markers) => {
    const opalCards = document.querySelectorAll('.opal-obsidian-card, .opal-cta').length;
    const text = document.body?.innerText || '';
    const hits = [];
    for (const m of markers) {
      if (text.includes(m)) hits.push(m);
    }
    const patterns = [
      { label: 'XP counter/label', rx: /\bXP\b|\+\d+\s*XP\b|\b\d+\s*XP\b/i },
      { label: 'Sv./Level/Seviye', rx: /\bSv\.\s*\d+\b|\bLevel\s+\d+\b|\bLevel\s*:|\bSeviye(?:\s+\d+|\s*:)?\b/i },
      { label: 'Rank/Ünvan', rx: /\bRank\b(?!ing)|\bÜnvan\b/i },
      { label: 'Opal branding', rx: /\bOpal\b/i },
      { label: 'Crystal/Gem/Badge', rx: /\bCrystal\b|\bKristal|\bGems?\b|\bCollectible\s+Badges?\b|\bBadges\b|\bRozet/i },
      { label: 'Flame/Gem emoji', rx: /🔥|💎/u },
    ];
    for (const p of patterns) {
      if (p.rx.test(text)) hits.push(p.label);
    }
    return { opalCards, hits };
  }, OPAL_AND_GAMIFICATION_MARKERS);

  assertEqual(audit.opalCards, 0, 'Opal CSS classes (.opal-obsidian-card / .opal-cta) found in DOM');
  assertEqual(audit.hits.length, 0, `Gamification/Opal markers found in DOM: ${audit.hits.join(', ')}`);
}

export async function checkLayoutGeometry(page) {
  const geo = await page.evalJs(() => {
    const docOverflow = document.documentElement.scrollWidth > window.innerWidth + 1;
    const nav = document.querySelector('nav');
    const navRect = nav ? nav.getBoundingClientRect() : null;
    const brokenImages = [];
    for (const img of document.querySelectorAll('img')) {
      if (!img.complete || img.naturalWidth === 0) {
        brokenImages.push(img.getAttribute('src') || 'img');
      }
    }
    const zeroSvgs = [];
    for (const svg of document.querySelectorAll('svg')) {
      const r = svg.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) {
        zeroSvgs.push(svg.getAttribute('class') || 'svg');
      }
    }
    return {
      docOverflow,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      navHeight: navRect ? navRect.height : 0,
      brokenImages,
      zeroSvgs,
    };
  });

  assert(!geo.docOverflow, `Horizontal overflow detected: scrollWidth=${geo.scrollWidth} > innerWidth=${geo.innerWidth}`);
  assertEqual(geo.brokenImages.length, 0, `Broken images: ${geo.brokenImages.join(', ')}`);
  assertEqual(geo.zeroSvgs.length, 0, `Collapsed 0x0 SVGs found: ${geo.zeroSvgs.length}`);
  return geo;
}
