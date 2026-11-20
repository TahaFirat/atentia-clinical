import {
  goToDashboardTab,
  openCleanPage,
  seedBaselineAndOpenDashboard,
} from './harness.mjs';
import { assert } from './reporters.mjs';

export const RESUME_ARENA_RX =
  /(Return to Shield|Kalkan & Günlük|Open Daily Focus Arena|Odak Arenasını Aç|Günlük Antrenman Arenasına Dön)/i;

export function parseCssColorToRgb(cssColor) {
  if (!cssColor || typeof cssColor !== 'string') return null;
  const s = cssColor.trim().toLowerCase();
  if (s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  const hexMatch = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hexMatch) {
    let hex = hexMatch[1];
    if (hex.length === 3) {
      hex = hex
        .split('')
        .map((c) => c + c)
        .join('');
    }
    return {
      r: Number.parseInt(hex.slice(0, 2), 16),
      g: Number.parseInt(hex.slice(2, 4), 16),
      b: Number.parseInt(hex.slice(4, 6), 16),
      a: 1,
    };
  }
  const rgbMatch = s.match(
    /^rgba?\(\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)(?:\s*[,/]\s*(\d+(?:\.\d+)?))?\s*\)$/
  );
  if (rgbMatch) {
    return {
      r: Number.parseFloat(rgbMatch[1]),
      g: Number.parseFloat(rgbMatch[2]),
      b: Number.parseFloat(rgbMatch[3]),
      a: rgbMatch[4] !== undefined ? Number.parseFloat(rgbMatch[4]) : 1,
    };
  }
  return null;
}

export function relativeLuminance(rgb) {
  const channel = (v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

export function contrastRatio(fgCss, bgCss) {
  const fg = parseCssColorToRgb(fgCss);
  const bg = parseCssColorToRgb(bgCss);
  if (!fg || !bg) return null;
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export async function readIndexedDbCounts(page) {
  return page.evalJs(async () => {
    const dbName = 'AtentiaClinicalDB_v1';
    const dbs = typeof indexedDB.databases === 'function' ? await indexedDB.databases() : null;
    if (dbs && !dbs.some((d) => d.name === dbName)) {
      return {};
    }
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(dbName);
      req.onsuccess = () => {
        const db = req.result;
        const names = Array.from(db.objectStoreNames);
        if (names.length === 0) {
          db.close();
          resolve({});
          return;
        }
        const tx = db.transaction(names, 'readonly');
        const counts = {};
        for (const name of names) {
          const countReq = tx.objectStore(name).count();
          countReq.onsuccess = () => {
            counts[name] = countReq.result;
          };
        }
        tx.oncomplete = () => {
          db.close();
          resolve(counts);
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error);
        };
      };
      req.onerror = () => reject(req.error);
    });
  });
}

export async function readIndexedDbRecords(page, storeName) {
  return page.evalJs(async (targetStore) => {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('AtentiaClinicalDB_v1');
      req.onsuccess = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(targetStore)) {
          db.close();
          resolve([]);
          return;
        }
        const tx = db.transaction(targetStore, 'readonly');
        const getReq = tx.objectStore(targetStore).getAll();
        getReq.onsuccess = () => {
          db.close();
          resolve(getReq.result || []);
        };
        getReq.onerror = () => {
          db.close();
          reject(getReq.error);
        };
      };
      req.onerror = () => reject(req.error);
    });
  }, storeName);
}

export async function readStorageKeysSnapshot(page) {
  return page.evalJs(() => {
    const out = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k) out[k] = localStorage.getItem(k);
    }
    return out;
  });
}

export async function seedCustomDashboardState(
  page,
  {
    locale = 'en',
    theme = 'light',
    tab = 'SHIELD',
    hasProEntitlement = true,
    displayName = '',
    sessions = null,
    protocolDays = null,
    exerciseHistory = [],
    userProfilePatch = {},
    focusShieldState = null,
    entitlementCache = undefined,
    extraLocalStorage = {},
  } = {}
) {
  await page.evalJs(
    async ({
      locale: loc,
      theme: thm,
      hasProEntitlement: pro,
      displayName: dName,
      sessions: customSessions,
      protocolDays: customDays,
      exerciseHistory: customEx,
      userProfilePatch: profPatch,
      focusShieldState: shieldObj,
      entitlementCache: customEnt,
      extraLocalStorage: extraLs,
    }) => {
      const now = Date.now();
      const iso = new Date(now).toISOString();
      localStorage.setItem('CapacitorStorage.atentia_locale_v1', loc);
      localStorage.setItem('CapacitorStorage.atentia_theme_v1', thm);

      if (customEnt !== undefined) {
        if (customEnt === null) {
          localStorage.removeItem('CapacitorStorage.atentia_entitlement_cache_v1');
        } else {
          localStorage.setItem(
            'CapacitorStorage.atentia_entitlement_cache_v1',
            JSON.stringify(customEnt)
          );
        }
      } else if (pro) {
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

      if (shieldObj) {
        const serialized = JSON.stringify(shieldObj);
        localStorage.setItem('atentia_focus_shield_v1', serialized);
        localStorage.setItem('CapacitorStorage.atentia_focus_shield_v1', serialized);
      }

      for (const [k, v] of Object.entries(extraLs || {})) {
        localStorage.setItem(k, String(v));
      }

      const defaultSessionId = 'e2e-seed-ses-1';
      const makeSession = (id, cii, rt, createdOffsetMs = -3600_000, retestIdx = 0, rciObj = null) => ({
        sessionId: id,
        createdAtEpochMs: now + createdOffsetMs,
        createdAtIso: new Date(now + createdOffsetMs).toISOString(),
        weekIndex: retestIdx,
        retestIndex: retestIdx,
        ageBracket: '25-34',
        compositeCii: cii,
        primaryWeakAxis: 'IMPULSE_INHIBITION',
        telemetrySkipped: true,
        psychometricResponses: { Q1_CFQ: 2, Q2_MAAS: 2, Q3_MMI: 2, Q4_ASRS: 2, Q5_DISC: 2, Q6_RES: 2 },
        report: {
          sessionId: id,
          referenceCode: `ATN-E2E-0${retestIdx + 1}`,
          createdAtIso: new Date(now + createdOffsetMs).toISOString(),
          ageBracket: '25-34',
          compositeCii: cii,
          agePercentile: Math.min(99, Math.max(1, cii)),
          clinicalBand: cii >= 75 ? 'HIGH_INTEGRITY' : cii >= 55 ? 'MILD_FRICTION_LOSS' : 'SIGNIFICANT_FRAGMENTATION',
          primaryWeakAxis: 'IMPULSE_INHIBITION',
          axes: {
            inhib: { key: 'IMPULSE_INHIBITION', objectiveScore: cii - 6, psychometricScore: 64, finalScore: Math.max(5, cii - 4), isDeviated: cii < 65 },
            vigil: { key: 'VIGILANCE_STABILITY', objectiveScore: cii + 2, psychometricScore: 70, finalScore: Math.min(100, cii + 1), isDeviated: false },
            switchAxis: { key: 'COGNITIVE_FLEXIBILITY', objectiveScore: cii, psychometricScore: 68, finalScore: cii, isDeviated: false },
            memory: { key: 'INTENTION_WORKING_MEMORY', objectiveScore: cii + 4, psychometricScore: 72, finalScore: Math.min(100, cii + 3), isDeviated: false },
          },
          sart: {
            goTrials: 22,
            noGoTrials: 3,
            commissions: 1,
            omissions: 0,
            commissionRate: 0.33,
            meanGoRtMs: 360,
            medianGoRtMs: 350,
            postErrorSlowingMs: 28,
            pesStatus: 'ADAPTIVE',
          },
          pvt: {
            totalTrials: 8,
            validCount: 8,
            falseStarts: 0,
            lapsesCount: 0,
            medianRtMs: rt,
            meanRtMs: rt + 7,
            fastest10PctMs: rt - 45,
            slowest10PctMs: rt + 45,
          },
          taskSwitch: {
            totalTrials: 20,
            repeatCount: 10,
            switchCount: 10,
            repeatMeanRtMs: 520,
            switchMeanRtMs: 630,
            netSwitchCostMs: 110,
            accuracyPercent: 90,
          },
          prospectiveMemory: { status: 'PASS_DIRECT', encodingDurationMs: 2500, decisionLatencyMs: 920 },
          exGaussian: { meanMs: 360, sdMs: 58, skewness: 0.4, muMs: 310, sigmaMs: 36, tauMomMs: 42, ips85_15Ms: 85, tauEffectiveMs: 42, usedWprFallback: false, validCount: 20, cov: 0.16 },
          ezDiffusion: { driftRateV: 0.24, boundarySeparationA: 0.11, nonDecisionTimeTerSec: 0.21, adjustedAccuracyPc: 0.9, rawAccuracyPc: 0.9, trialCount: 20 },
          psychometrics: { inhib: 64, vigil: 70, switchAxis: 68, memory: 72 },
          telemetry: null,
          telemetryInput: null,
          displayRefreshHz: 60,
          rawMedianRtMs: rt,
          rci: rciObj,
        },
      });

      const sessionList =
        customSessions === null
          ? [makeSession(defaultSessionId, 68, 295)]
          : customSessions;

      const latest = sessionList[sessionList.length - 1] ?? null;
      const baseline = sessionList[0] ?? null;

      const profileRecord = {
        id: 'primary_user',
        ageBracket: '25-34',
        locale: loc,
        theme: thm,
        notificationsEnabled: false,
        protocolStartedAtEpochMs: now - 3600_000,
        primaryWeakAxis: baseline ? baseline.primaryWeakAxis : null,
        baselineSessionId: baseline ? baseline.sessionId : null,
        latestSessionId: latest ? latest.sessionId : null,
        createdAtIso: iso,
        displayName: dName,
        ...profPatch,
      };

      const defaultDays = [
        {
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
        },
      ];
      const dayList = customDays === null ? defaultDays : customDays;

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
          const stores = [
            'userProfile',
            'assessmentSessions',
            'protocolDays',
            'exerciseSessions',
            'entitlementCache',
          ];
          const tx = db.transaction(stores, 'readwrite');
          tx.objectStore('userProfile').put(profileRecord);
          tx.objectStore('assessmentSessions').clear();
          for (const s of sessionList) {
            tx.objectStore('assessmentSessions').put(s);
          }
          tx.objectStore('protocolDays').clear();
          for (const d of dayList) {
            tx.objectStore('protocolDays').put(d);
          }
          tx.objectStore('exerciseSessions').clear();
          for (const ex of customEx || []) {
            tx.objectStore('exerciseSessions').put(ex);
          }
          tx.objectStore('entitlementCache').clear();
          if (customEnt) {
            tx.objectStore('entitlementCache').put({
              id: 'primary_entitlement',
              ...customEnt,
            });
          } else if (pro && customEnt === undefined) {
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
    {
      locale,
      theme,
      hasProEntitlement,
      displayName,
      sessions,
      protocolDays,
      exerciseHistory,
      userProfilePatch,
      focusShieldState,
      entitlementCache,
      extraLocalStorage,
    }
  );

  await page.reload();
  await page.waitForText(RESUME_ARENA_RX, { timeoutMs: 10_000 });
  await page.clickText(RESUME_ARENA_RX);
  await page.waitForSelector('nav');
  if (tab && tab !== 'PROTOCOL') {
    await goToDashboardTab(page, tab);
  }
}

export async function openDashboardFresh(browser, baseUrl, options = {}) {
  const {
    viewport = { width: 390, height: 844, deviceScaleFactor: 2, mobile: true },
    initScripts = [],
    blockPatterns = [],
    offline = false,
    ...seedOpts
  } = options;
  const page = await openCleanPage(browser, baseUrl, {
    viewport,
    initScripts,
    blockPatterns,
    offline,
  });
  await seedBaselineAndOpenDashboard(page, seedOpts);
  return page;
}

export async function checkNoBottomNavOverlap(page) {
  const res = await page.evalJs(() => {
    const nav = document.querySelector('nav');
    if (!nav) return { hasNav: false, overlapped: [] };
    window.scrollTo(0, document.documentElement.scrollHeight);
    const navRect = nav.getBoundingClientRect();
    const overlapped = [];
    const items = Array.from(
      document.querySelectorAll('button, a, input, select, section')
    ).filter((el) => !nav.contains(el));

    for (const el of items) {
      const st = window.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const isInteractive = el.tagName === 'BUTTON' || el.tagName === 'A' || el.tagName === 'INPUT';
      if (isInteractive && r.bottom > navRect.top + 2 && r.top < navRect.bottom) {
        overlapped.push({
          tag: el.tagName,
          text: (el.innerText || '').trim().slice(0, 40),
          bottom: Math.round(r.bottom),
          navTop: Math.round(navRect.top),
        });
      }
    }
    window.scrollTo(0, 0);
    return { hasNav: true, overlapped, navTop: navRect.top };
  });
  assert(
    res.overlapped.length === 0,
    `Bottom nav overlapped interactive controls: ${JSON.stringify(res.overlapped)}`
  );
  return res;
}

export async function checkWcagContrastOnVisibleText(page, minRatio = 4.5) {
  const failures = await page.evalJs((minR) => {
    const parseColor = (str) => {
      if (!str) return null;
      const m = str.match(/rgba?\(\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)(?:\s*[,/]\s*(\d+(?:\.\d+)?))?\s*\)/i);
      if (!m) return null;
      return {
        r: Number.parseFloat(m[1]),
        g: Number.parseFloat(m[2]),
        b: Number.parseFloat(m[3]),
        a: m[4] !== undefined ? Number.parseFloat(m[4]) : 1,
      };
    };
    const lum = (rgb) => {
      const ch = (v) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * ch(rgb.r) + 0.7152 * ch(rgb.g) + 0.0722 * ch(rgb.b);
    };
    const findEffectiveBg = (el) => {
      let cur = el;
      while (cur) {
        const st = window.getComputedStyle(cur);
        const bgImg = st.backgroundImage || '';
        if (bgImg.includes('gradient')) {
          const gm = bgImg.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
          if (gm) {
            return { r: Number(gm[1]), g: Number(gm[2]), b: Number(gm[3]), a: 1 };
          }
        }
        const bg = parseColor(st.backgroundColor);
        if (bg && bg.a >= 0.85) return bg;
        cur = cur.parentElement;
      }
      const rootBg = parseColor(window.getComputedStyle(document.body).backgroundColor);
      return rootBg || { r: 255, g: 255, b: 255, a: 1 };
    };

    const issues = [];
    const candidates = Array.from(document.querySelectorAll('h1, h2, h3, p, button, span, div')).slice(0, 120);
    for (const el of candidates) {
      if (el.children.length > 0) continue;
      const txt = (el.innerText || '').trim();
      if (!txt || txt.length < 2) continue;
      const st = window.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || Number.parseFloat(st.opacity) < 0.5) continue;
      if (st.webkitBackgroundClip === 'text' || st.backgroundClip === 'text') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const fg = parseColor(st.color);
      if (!fg || fg.a < 0.5) continue;
      const bg = findEffectiveBg(el);
      const l1 = lum(fg);
      const l2 = lum(bg);
      const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      const fontSize = Number.parseFloat(st.fontSize) || 14;
      const required = fontSize >= 18 ? 3.0 : minR;
      if (ratio < required) {
        issues.push({
          text: txt.slice(0, 35),
          ratio: Number(ratio.toFixed(2)),
          required,
          fg: st.color,
          bg: `rgb(${bg.r},${bg.g},${bg.b})`,
        });
      }
    }
    return issues;
  }, minRatio);
  return failures;
}

export async function checkAllImagesAndSvgs(page) {
  const res = await page.evalJs(() => {
    const brokenImages = [];
    for (const img of document.querySelectorAll('img')) {
      const st = window.getComputedStyle(img);
      if (st.display === 'none') continue;
      if (!img.complete || img.naturalWidth === 0) {
        brokenImages.push(img.getAttribute('src') || 'img');
      }
    }
    const zeroSvgs = [];
    for (const svg of document.querySelectorAll('svg')) {
      const st = window.getComputedStyle(svg);
      if (st.display === 'none') continue;
      const r = svg.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) {
        zeroSvgs.push(svg.getAttribute('class') || 'svg');
      }
    }
    return { brokenImages, zeroSvgs };
  });
  assert(res.brokenImages.length === 0, `Broken images: ${res.brokenImages.join(', ')}`);
  assert(res.zeroSvgs.length === 0, `Collapsed 0x0 SVGs: ${res.zeroSvgs.join(', ')}`);
  return res;
}

// ============================================================================
// Cognitive Battery Real-Time Opaque-Box Drivers (F9 & T4-01 / T4-05 / T4-07)
// ============================================================================

export async function waitAndAdvancePostureIntention(page) {
  await page.waitForText(/(One Simple Rule|Aklında Tutacağın Tek Kural)/i);
  await page.waitForFn(
    () => {
      const btn = Array.from(document.querySelectorAll('button')).find((b) =>
        /(I Will Remember|Aklımda Tutacağım)/i.test(b.innerText || '')
      );
      return Boolean(btn && !btn.disabled);
    },
    [],
    { timeoutMs: 5000, intervalMs: 50 }
  );
  await page.clickText(/(I Will Remember|Aklımda Tutacağım)/i);
}

export async function driveWarmupCanvas(page) {
  await page.waitForText(/(Thumb Warmup|Parmak Isınması)/i);
  await page.clickText(/(Got It, Start|Anladım, Başlat)/i);
  await page.waitForSelector('canvas.chronometry-surface');
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    const done = await page.evalJs(() =>
      /(Round 1:|1\. Oyun:)/i.test(document.body?.innerText || '')
    );
    if (done) return;
    const box = await page.getBoundingBox('canvas.chronometry-surface');
    if (box && box.height > 200) {
      await page.tapAt(box.left + box.width / 2, box.top + box.height - 92);
    }
    await new Promise((r) => setTimeout(r, 450));
  }
  throw new Error('Timed out waiting for WarmupCanvas to finish into SART_INTRO');
}

export async function driveSartRound(page, { tapIntervalMs = 950 } = {}) {
  await page.waitForText(/(Round 1:|1\. Oyun:)/i);
  await page.clickText(/(Got It, Start Round|Anladım, Oyunu Başlat)/i);
  await page.waitForSelector('canvas.chronometry-surface', { timeoutMs: 8000 });
  const deadline = Date.now() + 34_000;
  while (Date.now() < deadline) {
    const done = await page.evalJs(() =>
      /(Round 2:|2\. Oyun:)/i.test(document.body?.innerText || '')
    );
    if (done) return;
    const box = await page.getBoundingBox('canvas.chronometry-surface');
    if (box && box.height > 200) {
      await page.tapAt(box.left + box.width / 2, box.top + box.height - 96);
    }
    await new Promise((r) => setTimeout(r, tapIntervalMs));
  }
  throw new Error('Timed out waiting for SartCanvas 25s round to finish into PVT_INTRO');
}

export async function drivePvtRound(page, { triggerFalseStartFirst = false } = {}) {
  await page.waitForText(/(Round 2:|2\. Oyun:)/i);
  await page.clickText(/(Got It, Start Round|Anladım, Oyunu Başlat)/i);
  await page.waitForSelector('canvas.chronometry-surface', { timeoutMs: 8000 });

  if (triggerFalseStartFirst) {
    await new Promise((r) => setTimeout(r, 250));
    const box = await page.getBoundingBox('canvas.chronometry-surface');
    if (box) {
      await page.tapAt(box.left + box.width / 2, box.top + box.height - 96);
    }
    await new Promise((r) => setTimeout(r, 550));
  }

  let stimuliTapped = 0;
  let lastTapAt = 0;
  const deadline = Date.now() + 34_000;
  while (Date.now() < deadline) {
    const done = await page.evalJs(() =>
      /(Round 3:|3\. Oyun:)/i.test(document.body?.innerText || '')
    );
    if (done) return { stimuliTapped };

    const sample = await page.evalJs(() => {
      const canvas = document.querySelector('canvas.chronometry-surface');
      if (!canvas) return null;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      const dpr = canvas.width / Math.max(1, canvas.clientWidth);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      // Sample center PVT card background inside box (top-center inside card border)
      const px = Math.round((w / 2) * dpr);
      const py = Math.round((h * 0.44 - 50) * dpr);
      const data = ctx.getImageData(px, py, 1, 1).data;
      const rect = canvas.getBoundingClientRect();
      return {
        r: data[0],
        g: data[1],
        b: data[2],
        tapX: rect.left + rect.width / 2,
        tapY: rect.top + rect.height - 96,
      };
    });

    if (sample && Date.now() - lastTapAt > 500) {
      // COUNTER_ACTIVE uses signalOptimalSoft (#ECFDF5: g > r + 10) or signalDeviationSoft (#FFF1F2: r > g + 8)
      // whereas WAITING_ISI uses bgCard (#FFFFFF light or #131D31 dark where r~g~b or b>g)
      const isCounterGreen = sample.g > sample.r + 6 && sample.g > sample.b;
      const isCounterRed = sample.r > sample.g + 8 && sample.r > sample.b + 5;
      if (isCounterGreen || isCounterRed) {
        // Human-like reaction delay: taps <100ms after onset are (correctly) logged as FALSE_START
        await new Promise((r) => setTimeout(r, 180));
        await page.tapAt(sample.tapX, sample.tapY);
        stimuliTapped += 1;
        lastTapAt = Date.now();
      }
    }
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error('Timed out waiting for PvtCanvas 25s round to finish into SWITCH_INTRO');
}

export async function driveTaskSwitchRound(page) {
  await page.waitForText(/(Round 3:|3\. Oyun:)/i);
  await page.clickText(/(Got It, Start Round|Anladım, Oyunu Başlat)/i);
  await page.waitForSelector('canvas.chronometry-surface', { timeoutMs: 8000 });
  let step = 0;
  let leftTaps = 0;
  let rightTaps = 0;
  const deadline = Date.now() + 34_000;
  while (Date.now() < deadline) {
    const done = await page.evalJs(() =>
      /(Test Data Is Ready|Ölçüm Kayıtların Hazır)/i.test(document.body?.innerText || '')
    );
    if (done) return { leftTaps, rightTaps };

    const box = await page.getBoundingBox('canvas.chronometry-surface');
    if (box && box.height > 200) {
      const tapLeft = step % 2 === 0;
      const x = tapLeft ? box.left + box.width * 0.25 : box.left + box.width * 0.75;
      const y = box.top + box.height - 84;
      await page.tapAt(x, y);
      if (tapLeft) leftTaps += 1;
      else rightTaps += 1;
      step += 1;
    }
    await new Promise((r) => setTimeout(r, 450));
  }
  throw new Error('Timed out waiting for TaskSwitchCanvas 25s round to finish into PM_GATE');
}

export async function resolvePmGate(page, mode = 'SEAL_DIRECT') {
  await page.waitForText(/(Test Data Is Ready|Ölçüm Kayıtların Hazır)/i);
  if (mode === 'SEAL_DIRECT') {
    await page.click('header button[aria-label]');
    return;
  }
  if (mode === 'DECOY_ONLY') {
    await page.click('footer button');
    await page.waitForText(/(Over the Past Week|Son 1 Haftadaki)/i, { timeoutMs: 5000 });
    return;
  }
  if (mode === 'DECOY_SELF_CORRECT') {
    await page.click('footer button');
    await new Promise((r) => setTimeout(r, 350));
    await page.click('header button[aria-label]');
    await page.waitForText(/(Over the Past Week|Son 1 Haftadaki)/i, { timeoutMs: 5000 });
    return;
  }
  if (mode === 'TIMEOUT') {
    await page.waitForText(/(Over the Past Week|Son 1 Haftadaki)/i, { timeoutMs: 18_000 });
  }
}

export async function completePsychometricScale(page, optionIdx = 2) {
  for (let q = 0; q < 6; q++) {
    await page.waitForText(new RegExp(`${q + 1}\\s*/\\s*6`));
    const buttons = await page.evalJs((optIdx) => {
      const list = Array.from(document.querySelectorAll('main button'));
      const btn = list[optIdx] || list[0];
      if (!btn) return null;
      const r = btn.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, optionIdx);
    assert(buttons, `Psychometric question ${q + 1} option buttons missing`);
    await page.tapAt(buttons.x, buttons.y);
    await new Promise((r) => setTimeout(r, 240));
  }
}

export async function submitTelemetry(page, { skip = false } = {}) {
  await page.waitForText(/(Daily Screen Time|Günlük Ekran Süresi)/i);
  if (skip) {
    await page.clickText(/(Skip & See|Bu Adımı Atla)/i);
  } else {
    await page.clickText(/(Build My Focus Scorecard|Odak Karnemi Oluştur)/i);
  }
}

export async function driveCompleteBatteryToPaywall(
  page,
  {
    locale = 'en',
    pmMode = 'SEAL_DIRECT',
    skipTelemetry = false,
    answerOptionIdx = 2,
    startOnWelcome = true,
  } = {}
) {
  if (startOnWelcome) {
    if (locale === 'en') {
      await page.clickText('EN', { selector: 'header button', exact: true });
    } else {
      await page.clickText('TR', { selector: 'header button', exact: true });
    }
    await page.clickText(/(Start Initial Focus Test|İlk Odak Testine Başla)/i);
  }
  await waitAndAdvancePostureIntention(page);
  await driveWarmupCanvas(page);
  await driveSartRound(page);
  await drivePvtRound(page);
  await driveTaskSwitchRound(page);
  await resolvePmGate(page, pmMode);
  await completePsychometricScale(page, answerOptionIdx);
  await submitTelemetry(page, { skip: skipTelemetry });
}

// ============================================================================
// Attention Training Real Interactive Players (F10 & T4-04)
// ============================================================================

export async function playWaveGameToCompletion(page, gameId) {
  // Wait briefly for either the modal INTRO CTA or an already-active game HUD (zero delay when already playing)
  const INTRO_BTN_RX = /(Got It, Play Now|Got It, Start Training|Anladım, Başlat)/i;
  await page.waitForFn(
    () => {
      const txt = document.body?.innerText || '';
      return (
        /(Got It, Play Now|Got It, Start Training|Anladım, Başlat)/i.test(txt) ||
        /(Wave\s*\d+\s*\/\s*5|Tur\s*\d+\s*\/\s*5|Sweep\s*\d+\s*\/\s*8|Tarama\s*\d+\s*\/\s*8|Start Session|Seansı Başlat|TAP NOW:|ŞİMDİ DOKUN:|Trail Connected|Rota Tamamlandı)/i.test(
          txt
        ) ||
        document.querySelectorAll('div.grid button').length > 0
      );
    },
    [],
    { timeoutMs: 4000, intervalMs: 40 }
  );

  const onIntro = await page.evalJs(() =>
    /(Got It, Play Now|Got It, Start Training|Anladım, Başlat)/i.test(document.body?.innerText || '')
  );
  if (onIntro) {
    await page.clickText(INTRO_BTN_RX);
    await new Promise((r) => setTimeout(r, 120));
  }

  const isResultVisible = () =>
    page.evalJs(() =>
      /(Save & Continue|Kaydet ve Devam Et|Training Complete|Egzersiz Tamamlandı|Awesome Workout|Harika Antrenman)/i.test(
        document.body?.innerText || ''
      )
    );

  const deadline = Date.now() + 65_000;

  if (gameId === 'DIGIT_SPAN') {
    let lastWaveSolved = 0;
    while (Date.now() < deadline) {
      if (await isResultVisible()) return;
      const state = await page.evalJs(() => {
        const txt = document.body?.innerText || '';
        const waveMatch = txt.match(/(?:Wave|Tur)\s*(\d+)\s*\/\s*5/i);
        const wave = waveMatch ? Number.parseInt(waveMatch[1], 10) : 0;
        const isFlash = /(MEMORIZE VAULT|ŞİFREYİ AKLINDA)/i.test(txt);
        const isKeypad = /(KEY IN SECURITY|ŞİFREYİ TUŞLA|Retry Remaining|Son 1 Deneme)/i.test(txt);
        const rule = /(REVERSE|TERS SIRA)/i.test(txt)
          ? 'REVERSE'
          : /(ASCENDING|SIRALA)/i.test(txt)
            ? 'ASCENDING'
            : 'FORWARD';
        const digitEls = Array.from(document.querySelectorAll('div.clinical-metric'))
          .filter((el) => /^\d$/.test((el.innerText || '').trim()))
          .map((el) => Number.parseInt((el.innerText || '').trim(), 10));
        return { wave, isFlash, isKeypad, rule, digitEls };
      });
      if (state.isFlash && state.digitEls.length >= 4 && state.wave > lastWaveSolved) {
        const raw = state.digitEls;
        let expected = [...raw];
        if (state.rule === 'REVERSE') expected = [...raw].reverse();
        if (state.rule === 'ASCENDING') expected = [...raw].sort((a, b) => a - b);
        // Wait for keypad phase
        await page.waitForFn(
          () => /(KEY IN SECURITY|ŞİFREYİ TUŞLA|Retry Remaining|Son 1 Deneme)/i.test(document.body?.innerText || ''),
          [],
          { timeoutMs: 4000, intervalMs: 50 }
        );
        for (const d of expected) {
          await page.clickText(String(d), { selector: 'button', exact: true });
          await new Promise((r) => setTimeout(r, 40));
        }
        lastWaveSolved = state.wave;
      }
      await new Promise((r) => setTimeout(r, 120));
    }
    throw new Error('DIGIT_SPAN timed out');
  }

  if (gameId === 'MEMORY_MATRIX') {
    let lastWaveSolved = 0;
    while (Date.now() < deadline) {
      if (await isResultVisible()) return;
      const state = await page.evalJs(() => {
        const txt = document.body?.innerText || '';
        const waveMatch = txt.match(/(?:Wave|Tur)\s*(\d+)\s*\/\s*5/i);
        const wave = waveMatch ? Number.parseInt(waveMatch[1], 10) : 0;
        const isMemorize = /(Memorize|Ezberle)/i.test(txt);
        const grid = Array.from(document.querySelectorAll('div.grid button')).filter((b) =>
          b.className.includes('aspect-square')
        );
        const targetIndices = [];
        grid.forEach((b, idx) => {
          if (b.querySelector('svg') && b.className.includes('bg-optimal')) {
            targetIndices.push(idx);
          }
        });
        return { wave, isMemorize, targetIndices };
      });
      if (state.isMemorize && state.targetIndices.length >= 2 && state.wave > lastWaveSolved) {
        await page.waitForFn(
          () => /(Tap All|Dokun!)/i.test(document.body?.innerText || ''),
          [],
          { timeoutMs: 3500, intervalMs: 50 }
        );
        for (const idx of state.targetIndices) {
          const pos = await page.evalJs((i) => {
            const btns = Array.from(document.querySelectorAll('div.grid button')).filter((b) =>
              b.className.includes('aspect-square')
            );
            const r = btns[i]?.getBoundingClientRect();
            return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
          }, idx);
          if (pos) await page.tapAt(pos.x, pos.y);
          await new Promise((r) => setTimeout(r, 45));
        }
        lastWaveSolved = state.wave;
      }
      await new Promise((r) => setTimeout(r, 90));
    }
    throw new Error('MEMORY_MATRIX timed out');
  }

  if (gameId === 'SEQUENCE_TRAIL') {
    let currentWave = 0;
    let recordedSteps = [];
    while (Date.now() < deadline) {
      if (await isResultVisible()) return;
      const info = await page.evalJs(() => {
        const txt = document.body?.innerText || '';
        const waveMatch = txt.match(/(?:Wave|Tur)\s*(\d+)\s*\/\s*5/i);
        const wave = waveMatch ? Number.parseInt(waveMatch[1], 10) : 0;
        const isShowing = /(Watch the Sequence|Yanan Sırayı İzle)/i.test(txt);
        const isInput = /(Exact Same Order|REVERSE Order|SONDAN BAŞA|Yandığı Sırayla)/i.test(txt);
        const isReverse = /(REVERSE|TERS SIRA|SONDAN BAŞA)/i.test(txt);
        const btns = Array.from(document.querySelectorAll('div.grid button')).filter((b) =>
          b.className.includes('aspect-square')
        );
        let lit = null;
        btns.forEach((b, idx) => {
          const t = (b.innerText || '').trim();
          if (/^\d+$/.test(t)) lit = { step: Number.parseInt(t, 10), idx };
        });
        return { wave, isShowing, isInput, isReverse, lit };
      });

      if (info.wave !== currentWave) {
        currentWave = info.wave;
        recordedSteps = [];
      }
      if (info.isShowing && info.lit) {
        if (!recordedSteps.some((s) => s.step === info.lit.step)) {
          recordedSteps.push(info.lit);
        }
      } else if (info.isInput && recordedSteps.length > 0) {
        const order = info.isReverse
          ? [...recordedSteps].sort((a, b) => b.step - a.step)
          : [...recordedSteps].sort((a, b) => a.step - b.step);
        for (const s of order) {
          const pos = await page.evalJs((i) => {
            const btns = Array.from(document.querySelectorAll('div.grid button')).filter((b) =>
              b.className.includes('aspect-square')
            );
            const r = btns[i]?.getBoundingClientRect();
            return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
          }, s.idx);
          if (pos) await page.tapAt(pos.x, pos.y);
          await new Promise((r) => setTimeout(r, 60));
        }
        recordedSteps = [];
        await new Promise((r) => setTimeout(r, 650));
      }
      await new Promise((r) => setTimeout(r, 80));
    }
    throw new Error('SEQUENCE_TRAIL timed out');
  }

  if (gameId === 'PATH_FINDER') {
    let lastWaveSolved = 0;
    while (Date.now() < deadline) {
      if (await isResultVisible()) return;
      const waveInfo = await page.evalJs(() => {
        const txt = document.body?.innerText || '';
        const waveMatch = txt.match(/(?:Wave|Tur)\s*(\d+)\s*\/\s*5/i);
        const wave = waveMatch ? Number.parseInt(waveMatch[1], 10) : 0;
        const cleared = /(Trail Connected|Rota Tamamlandı)/i.test(txt);
        const btns = Array.from(document.querySelectorAll('div.grid button')).filter((b) =>
          b.className.includes('aspect-square')
        );
        const dim = Math.round(Math.sqrt(btns.length));
        const cells = btns.map((b, idx) => ({
          idx,
          text: (b.innerText || '').trim(),
          cls: b.className,
        }));
        return { wave, cleared, dim, cells };
      });
      if (!waveInfo.cleared && waveInfo.dim >= 4 && waveInfo.wave > lastWaveSolved) {
        // Compute shortest path through waypoints 1 -> 2 -> ... -> maxWp avoiding walls (#)
        const { dim, cells } = waveInfo;
        const walls = new Set(cells.filter((c) => c.text === '#').map((c) => c.idx));
        const wps = new Map();
        let maxWp = 1;
        for (const c of cells) {
          if (/^\d+$/.test(c.text)) {
            const num = Number.parseInt(c.text, 10);
            wps.set(num, c.idx);
            if (num > maxWp) maxWp = num;
          }
        }
        // DFS finding non-overlapping orthogonal path visiting 1..maxWp in order
        const start = wps.get(1);
        const forbiddenFuture = (idx, targetWp) => {
          for (let k = targetWp + 1; k <= maxWp; k++) {
            if (wps.get(k) === idx) return true;
          }
          return false;
        };
        const fullPath = [start];
        const visited = new Set([start]);
        const solveSegment = (curIdx, targetWp) => {
          if (targetWp > maxWp) return true;
          const goal = wps.get(targetWp);
          // Iterative-deepening / bounded DFS per segment so alternative non-blocking routes are explored
          const dfsSeg = (node, segPath, budget) => {
            if (node === goal) {
              return solveSegment(goal, targetWp + 1);
            }
            if (budget <= 0) return false;
            const r = Math.floor(node / dim);
            const c = node % dim;
            const nbs = [];
            if (r > 0) nbs.push((r - 1) * dim + c);
            if (r < dim - 1) nbs.push((r + 1) * dim + c);
            if (c > 0) nbs.push(r * dim + (c - 1));
            if (c < dim - 1) nbs.push(r * dim + (c + 1));
            // Sort neighbors by Manhattan distance to goal
            const gr = Math.floor(goal / dim);
            const gc = goal % dim;
            nbs.sort((a, b) => {
              const da = Math.abs(Math.floor(a / dim) - gr) + Math.abs((a % dim) - gc);
              const db = Math.abs(Math.floor(b / dim) - gr) + Math.abs((b % dim) - gc);
              return da - db;
            });
            for (const nb of nbs) {
              if (walls.has(nb) || visited.has(nb) || forbiddenFuture(nb, targetWp)) continue;
              visited.add(nb);
              fullPath.push(nb);
              if (dfsSeg(nb, segPath + 1, budget - 1)) return true;
              fullPath.pop();
              visited.delete(nb);
            }
            return false;
          };
          return dfsSeg(curIdx, 0, dim * dim);
        };
        if (solveSegment(start, 2)) {
          for (const stepIdx of fullPath.slice(1)) {
            const pos = await page.evalJs((i) => {
              const btns = Array.from(document.querySelectorAll('div.grid button')).filter((b) =>
                b.className.includes('aspect-square')
              );
              const r = btns[i]?.getBoundingClientRect();
              return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
            }, stepIdx);
            if (pos) await page.tapAt(pos.x, pos.y);
            await new Promise((r) => setTimeout(r, 40));
          }
          lastWaveSolved = waveInfo.wave;
          await new Promise((r) => setTimeout(r, 550));
        }
      }
      await new Promise((r) => setTimeout(r, 120));
    }
    throw new Error('PATH_FINDER timed out');
  }

  if (gameId === 'PERIPHERAL_RADAR') {
    let lastSweep = 0;
    let capturedSectorIdx = null;
    let capturedSymbol = null;
    while (Date.now() < deadline) {
      if (await isResultVisible()) return;
      const st = await page.evalJs(() => {
        const txt = document.body?.innerText || '';
        const swMatch = txt.match(/(?:Sweep|Tarama)\s*(\d+)\s*\/\s*8/i);
        const sweep = swMatch ? Number.parseInt(swMatch[1], 10) : 0;
        const isAskSector = /1\/2\s*·/.test(txt);
        const isAskSymbol = /2\/2\s*·/.test(txt);
        const sectorBtns = Array.from(document.querySelectorAll('button')).filter((b) =>
          b.className.includes('rounded-full') && b.className.includes('absolute')
        );
        let flashSectorIdx = null;
        sectorBtns.forEach((b, i) => {
          if ((b.innerText || '').includes('✦')) flashSectorIdx = i;
        });
        const centerText = (document.querySelector('div.h-16.w-16')?.innerText || '').trim();
        const flashSymbol = centerText === '★' ? 'STAR' : centerText === '◆' ? 'DIAMOND' : null;
        return { sweep, isAskSector, isAskSymbol, flashSectorIdx, flashSymbol };
      });

      if (st.sweep !== lastSweep && st.flashSectorIdx !== null) {
        capturedSectorIdx = st.flashSectorIdx;
        capturedSymbol = st.flashSymbol;
      }
      if (st.isAskSector && st.sweep > lastSweep) {
        const idx = capturedSectorIdx ?? 0;
        const pos = await page.evalJs((i) => {
          const btns = Array.from(document.querySelectorAll('button')).filter((b) =>
            b.className.includes('rounded-full') && b.className.includes('absolute')
          );
          const r = btns[i]?.getBoundingClientRect();
          return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
        }, idx);
        if (pos) await page.tapAt(pos.x, pos.y);
        await page.waitForFn(() => /2\/2\s*·/.test(document.body?.innerText || ''), [], { timeoutMs: 2500 });
        const symLabel = capturedSymbol === 'DIAMOND' ? /(Diamond|Elmas)/i : /(Star|Yıldız)/i;
        await page.clickText(symLabel);
        lastSweep = st.sweep;
        capturedSectorIdx = null;
        capturedSymbol = null;
      }
      await new Promise((r) => setTimeout(r, 45));
    }
    throw new Error('PERIPHERAL_RADAR timed out');
  }

  if (gameId === 'FOCUS_STUDIO') {
    await page.clickText(/(Start Session|Seansı Başlat)/i);
    await page.waitForText(/(Complete & Log Session|Seansı Tamamla & Kaydet)/i, { timeoutMs: 22_000 });
    await page.clickText(/(Complete & Log Session|Seansı Tamamla & Kaydet)/i);
    await page.waitForText(/(Save & Continue|Kaydet ve Devam Et|Awesome Workout|Harika Antrenman)/i, { timeoutMs: 5000 });
    return;
  }

  // 45s Timed Arcade Games (SCHULTE_GRID, COLOR_CASCADE, MIND_SCALE, RULE_SHIFTER, TWIN_FINDER, STROOP_CLASH, etc.)
  while (Date.now() < deadline) {
    if (await isResultVisible()) return;
    if (gameId === 'SCHULTE_GRID') {
      const pos = await page.evalJs(() => {
        const gridBtns = Array.from(document.querySelectorAll('div.grid button'));
        if (gridBtns.length === 0) return null;
        const btnEntries = gridBtns.map((b) => ({
          el: b,
          text: (b.innerText || '').trim(),
          done: b.className.includes('bg-optimalSoft') || b.className.includes('opacity-55'),
        }));

        const bannerEl = document.querySelector('div.border-accent.bg-accentSoft');
        const bannerText = bannerEl?.innerText || document.body?.innerText || '';

        const badgeEl =
          bannerEl?.querySelector('span.bg-accent') ||
          document.querySelector('div.border-accent.bg-accentSoft span.bg-accent');
        let target = (badgeEl?.innerText || '').trim();
        if (!target) {
          const m = bannerText.match(/(?:TAP NOW:|ŞİMDİ DOKUN:)\s*([A-Z0-9]+)/i);
          if (m) target = m[1].trim();
        }

        // Inspect rendered prompt/instruction in DOM to determine target order across all 4 variants:
        // Ascending (1..N), Countdown (N..1), Evens (2..2N), and Alphabet (A..P)
        const isCountdown = /(Countdown|Geriye\s+Doğru|\d+\s*→\s*1\b)/i.test(bannerText);
        const isAlpha =
          /(Alphabetical|Harf\s+Sırasıyla|A\s*→)/i.test(bannerText) ||
          btnEntries.some((e) => /^[A-Z]$/i.test(e.text));

        const ordered = [...btnEntries].sort((a, b) => {
          if (isAlpha) return a.text.localeCompare(b.text);
          const na = Number.parseFloat(a.text);
          const nb = Number.parseFloat(b.text);
          if (!Number.isNaN(na) && !Number.isNaN(nb)) {
            return isCountdown ? nb - na : na - nb;
          }
          return a.text.localeCompare(b.text);
        });

        let chosen = target ? btnEntries.find((e) => e.text === target) : null;
        if (!chosen) {
          chosen = ordered.find((e) => !e.done) || ordered[0];
        }
        if (!chosen) return null;
        const r = chosen.el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      if (pos) await page.tapAt(pos.x, pos.y);
    } else if (gameId === 'COLOR_CASCADE') {
      const pos = await page.evalJs(() => {
        const card = document.querySelector('div.w-56.rounded-3xl');
        const itemLabel = (card?.querySelector('span.rounded-full')?.innerText || '').trim();
        if (!itemLabel) return null;
        const btns = Array.from(document.querySelectorAll('div.grid.grid-cols-2 button'));
        const leftBtn = btns[0];
        const rightBtn = btns[1];
        if (!leftBtn || !rightBtn) return null;
        const chooseBtn = (leftBtn.innerText || '').includes(itemLabel) ? leftBtn : rightBtn;
        const r = chooseBtn.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      if (pos) await page.tapAt(pos.x, pos.y);
    } else if (gameId === 'MIND_SCALE') {
      const pos = await page.evalJs(() => {
        const exprBtns = Array.from(document.querySelectorAll('div.grid.grid-cols-2 button'));
        if (exprBtns.length < 2) return null;
        const evalExpr = (txt) => {
          const m = txt.match(/(\d+)\s*([+−\-×x])\s*(\d+)/);
          if (!m) return 0;
          const a = Number.parseInt(m[1], 10);
          const b = Number.parseInt(m[3], 10);
          if (m[2] === '+') return a + b;
          if (m[2] === '×' || m[2] === 'x') return a * b;
          return a - b;
        };
        const lv = evalExpr(exprBtns[0].innerText || '');
        const rv = evalExpr(exprBtns[1].innerText || '');
        const eqBtn = Array.from(document.querySelectorAll('button')).find((b) =>
          /(BOTH ARE EQUAL|İKİSİ EŞİT)/i.test(b.innerText || '')
        );
        const target = lv > rv ? exprBtns[0] : rv > lv ? exprBtns[1] : eqBtn || exprBtns[0];
        const r = target.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      if (pos) await page.tapAt(pos.x, pos.y);
    } else if (gameId === 'RULE_SHIFTER') {
      const pos = await page.evalJs(() => {
        const txt = document.body?.innerText || '';
        const card = document.querySelector('div.w-52');
        const spans = card ? Array.from(card.querySelectorAll('span')) : [];
        if (spans.length === 0) return null;
        const cardColor = spans[0].style.color;
        const cardShape = (spans[0].innerText || '').trim();
        const cardCount = spans.length;
        const bins = Array.from(document.querySelectorAll('div.grid.grid-cols-3 button'));
        let matchBin = bins[0];
        for (const b of bins) {
          const bSpans = Array.from(b.querySelectorAll('span'));
          if (bSpans.length === 0) continue;
          if (/(COLOR|RENGİNE)/i.test(txt) && bSpans[0].style.color === cardColor) matchBin = b;
          else if (/(SHAPE|ŞEKLİNE)/i.test(txt) && (bSpans[0].innerText || '').trim() === cardShape) matchBin = b;
          else if (/(COUNT|ADEDİNE)/i.test(txt) && bSpans.length === cardCount) matchBin = b;
        }
        const r = matchBin.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      if (pos) await page.tapAt(pos.x, pos.y);
    } else {
      // Generic click on first interactive grid button for other timed games
      const pos = await page.evalJs(() => {
        const btn = document.querySelector('div.grid button');
        if (!btn) return null;
        const r = btn.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      if (pos) await page.tapAt(pos.x, pos.y);
    }
    await new Promise((r) => setTimeout(r, 220));
  }
  throw new Error(`${gameId} timed out waiting for completion summary`);
}
