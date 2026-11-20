import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  AppPickerResult,
  AtentiaShieldPlugin,
  BlockingStatusResult,
  InstalledAppInfo,
  NativeSchedulePayload,
  ShieldAuthorizationResult,
  ShieldCapabilities,
  ShieldPermissionType,
  ShieldPlatform,
  StartBlockingSessionOptions,
  StartBlockingSessionResult,
  StopBlockingSessionResult,
  SyncSchedulesResult,
} from '../nativeShieldService';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length(): number {
      return store.size;
    },
    clear(): void {
      store.clear();
    },
    getItem(key: string): string | null {
      return store.get(key) ?? null;
    },
    key(index: number): string | null {
      if (index < 0 || index >= store.size) return null;
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string): void {
      store.delete(key);
    },
    setItem(key: string, value: string): void {
      store.set(key, String(value));
    },
  };
}

const hoisted = vi.hoisted(() => {
  const platformState: { platform: ShieldPlatform; isNative: boolean } = {
    platform: 'ios',
    isNative: true,
  };

  const prefMap = new Map<string, string>();

  const nativeMock: {
    getCapabilities: ReturnType<typeof vi.fn<() => Promise<ShieldCapabilities>>>;
    requestAuthorization: ReturnType<typeof vi.fn<() => Promise<ShieldAuthorizationResult>>>;
    openPermissionSettings: ReturnType<
      typeof vi.fn<(options: { permission: ShieldPermissionType }) => Promise<{ opened: boolean }>>
    >;
    presentAppPicker: ReturnType<
      typeof vi.fn<(options?: { selectedIds?: string[] }) => Promise<AppPickerResult>>
    >;
    getInstalledApps: ReturnType<
      typeof vi.fn<() => Promise<{ apps: InstalledAppInfo[] }>>
    >;
    startBlockingSession: ReturnType<
      typeof vi.fn<(options: StartBlockingSessionOptions) => Promise<StartBlockingSessionResult>>
    >;
    stopBlockingSession: ReturnType<
      typeof vi.fn<(options?: { sessionId?: string }) => Promise<StopBlockingSessionResult>>
    >;
    syncSchedules: ReturnType<
      typeof vi.fn<(options: { schedules: NativeSchedulePayload[] }) => Promise<SyncSchedulesResult>>
    >;
    getBlockingStatus: ReturnType<typeof vi.fn<() => Promise<BlockingStatusResult>>>;
  } = {
    getCapabilities: vi.fn(),
    requestAuthorization: vi.fn(),
    openPermissionSettings: vi.fn(),
    presentAppPicker: vi.fn(),
    getInstalledApps: vi.fn(),
    startBlockingSession: vi.fn(),
    stopBlockingSession: vi.fn(),
    syncSchedules: vi.fn(),
    getBlockingStatus: vi.fn(),
  };

  const webHolder: {
    factory?: () => Promise<AtentiaShieldPlugin> | AtentiaShieldPlugin;
    instance?: AtentiaShieldPlugin;
  } = {};

  const localNotifMocks = {
    getPending: vi.fn<() => Promise<{ notifications: Array<{ id: number }> }>>(async () => ({
      notifications: [],
    })),
    cancel: vi.fn<(options: { notifications: Array<{ id: number }> }) => Promise<void>>(
      async () => undefined
    ),
  };

  const preferencesMock = {
    get: vi.fn(async ({ key }: { key: string }) => ({ value: prefMap.get(key) ?? null })),
    set: vi.fn(async ({ key, value }: { key: string; value: string }) => {
      prefMap.set(key, value);
    }),
    remove: vi.fn(async ({ key }: { key: string }) => {
      prefMap.delete(key);
    }),
    clear: vi.fn(async () => {
      prefMap.clear();
    }),
    keys: vi.fn(async () => ({ keys: Array.from(prefMap.keys()) })),
  };

  return {
    platformState,
    prefMap,
    nativeMock,
    webHolder,
    localNotifMocks,
    preferencesMock,
  };
});

vi.mock('@capacitor/core', () => {
  async function getWebImpl(): Promise<AtentiaShieldPlugin> {
    if (!hoisted.webHolder.instance && hoisted.webHolder.factory) {
      hoisted.webHolder.instance = await hoisted.webHolder.factory();
    }
    if (!hoisted.webHolder.instance) {
      throw new Error('Web implementation not registered');
    }
    return hoisted.webHolder.instance;
  }

  return {
    Capacitor: {
      isNativePlatform: () => hoisted.platformState.isNative,
      getPlatform: () => hoisted.platformState.platform,
      isPluginAvailable: () => hoisted.platformState.isNative,
    },
    registerPlugin: vi.fn(
      <T>(_pluginName: string, implementations?: { web?: () => Promise<T> | T }): T => {
        if (implementations?.web) {
          hoisted.webHolder.factory =
            implementations.web as unknown as () => Promise<AtentiaShieldPlugin> | AtentiaShieldPlugin;
        }
        const proxy: AtentiaShieldPlugin = {
          getCapabilities: async () =>
            hoisted.platformState.isNative
              ? hoisted.nativeMock.getCapabilities()
              : (await getWebImpl()).getCapabilities(),
          requestAuthorization: async () =>
            hoisted.platformState.isNative
              ? hoisted.nativeMock.requestAuthorization()
              : (await getWebImpl()).requestAuthorization(),
          openPermissionSettings: async (options) =>
            hoisted.platformState.isNative
              ? hoisted.nativeMock.openPermissionSettings(options)
              : (await getWebImpl()).openPermissionSettings(options),
          presentAppPicker: async (options) =>
            hoisted.platformState.isNative
              ? hoisted.nativeMock.presentAppPicker(options)
              : (await getWebImpl()).presentAppPicker(options),
          getInstalledApps: async () =>
            hoisted.platformState.isNative
              ? hoisted.nativeMock.getInstalledApps()
              : (await getWebImpl()).getInstalledApps(),
          startBlockingSession: async (options) =>
            hoisted.platformState.isNative
              ? hoisted.nativeMock.startBlockingSession(options)
              : (await getWebImpl()).startBlockingSession(options),
          stopBlockingSession: async (options) =>
            hoisted.platformState.isNative
              ? hoisted.nativeMock.stopBlockingSession(options)
              : (await getWebImpl()).stopBlockingSession(options),
          syncSchedules: async (options) =>
            hoisted.platformState.isNative
              ? hoisted.nativeMock.syncSchedules(options)
              : (await getWebImpl()).syncSchedules(options),
          getBlockingStatus: async () =>
            hoisted.platformState.isNative
              ? hoisted.nativeMock.getBlockingStatus()
              : (await getWebImpl()).getBlockingStatus(),
        };
        return proxy as unknown as T;
      }
    ),
  };
});

vi.mock('@capacitor/preferences', () => ({
  Preferences: hoisted.preferencesMock,
}));

vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    getPending: hoisted.localNotifMocks.getPending,
    cancel: hoisted.localNotifMocks.cancel,
  },
}));

import {
  AtentiaShieldWeb,
  createNativeShieldService,
  evaluateShieldReadiness,
  nativeShieldService,
  normalizeAuthorizationStatus,
  normalizeCapabilities,
  normalizeEntitlementStatus,
} from '../nativeShieldService';
import {
  FOCUS_SHIELD_STORAGE_KEY,
  LEGACY_OPAL_STORAGE_KEY,
  applyAppPickerSelection,
  clearFocusShieldStorage,
  computeFocusMetrics,
  createDefaultFocusShieldState,
  deleteFocusSchedule,
  hydrateFocusShieldState,
  isScheduleActiveAt,
  loadFocusShieldState,
  normalizeFocusShieldState,
  patchFocusShieldState,
  pauseFocusSession,
  reconcileActiveSessionWithNative,
  resumeFocusSession,
  saveAndSyncSchedules,
  saveFocusShieldState,
  setSelectedAppIds,
  startFocusSession,
  stopFocusSession,
  toggleFocusSchedule,
  upsertFocusSchedule,
} from '../../focus/focusShieldStore';
import { DISTRACTOR_APPS_CATALOG, type FocusSchedule } from '../../focus/focusTypes';
import { db, wipeAllUserData } from '../../db/database';

function setDefaultNativeMocks(): void {
  hoisted.nativeMock.getCapabilities.mockResolvedValue({
    platform: 'ios',
    familyControlsSupported: true,
    familyControlsEntitlementStatus: 'approved',
    authorizationStatus: 'approved',
    notificationsGranted: true,
    detailMessage: 'Family Controls ready',
  });
  hoisted.nativeMock.requestAuthorization.mockResolvedValue({
    granted: true,
    status: 'approved',
  });
  hoisted.nativeMock.openPermissionSettings.mockResolvedValue({ opened: true });
  hoisted.nativeMock.presentAppPicker.mockResolvedValue({
    cancelled: false,
    selectionCount: 1,
    selectedApps: [{ id: 'com.instagram.android', label: 'Instagram' }],
    selectionToken: 'tok_ios_instagram',
  });
  hoisted.nativeMock.getInstalledApps.mockResolvedValue({
    apps: [{ id: 'com.instagram.android', label: 'Instagram', isRecommendedDistractor: true }],
  });
  hoisted.nativeMock.startBlockingSession.mockResolvedValue({
    active: true,
    osEnforced: true,
  });
  hoisted.nativeMock.stopBlockingSession.mockResolvedValue({
    active: false,
    blockedAttemptCount: 0,
  });
  hoisted.nativeMock.syncSchedules.mockResolvedValue({
    synced: true,
    osScheduledCount: 1,
  });
  hoisted.nativeMock.getBlockingStatus.mockResolvedValue({
    active: false,
    osEnforced: false,
    blockedAttemptCount: 0,
  });
}

describe('NativeShieldService & FocusShieldStore', () => {
  beforeEach(() => {
    hoisted.platformState.platform = 'ios';
    hoisted.platformState.isNative = true;
    hoisted.prefMap.clear();
    hoisted.webHolder.instance = undefined;
    const memStorage = createMemoryStorage();
    vi.stubGlobal('localStorage', memStorage);
    vi.stubGlobal('window', {
      localStorage: memStorage,
      location: { search: '' },
    });
    vi.clearAllMocks();
    setDefaultNativeMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe('Suite 1: Blocking Session State Transitions & Clinical Metrics Integrity', () => {
    it('tracks start -> active -> cancelled with osEnforced=true and exact verifiedFocusSeconds', async () => {
      vi.useFakeTimers();
      const t0 = new Date('2026-11-20T09:00:00Z').getTime();
      vi.setSystemTime(t0);

      hoisted.nativeMock.startBlockingSession.mockResolvedValueOnce({
        active: true,
        osEnforced: true,
      });
      hoisted.nativeMock.stopBlockingSession.mockResolvedValueOnce({
        active: false,
        blockedAttemptCount: 3,
      });

      const startOutcome = await startFocusSession({
        durationMinutes: 45,
        strictMode: false,
        blockedAppIds: ['com.instagram.android'],
        label: 'Morning Deep Focus',
      });

      expect(startOutcome.started).toBe(true);
      expect(startOutcome.session).not.toBeNull();
      expect(startOutcome.session?.status).toBe('active');
      expect(startOutcome.session?.osEnforced).toBe(true);
      expect(startOutcome.session?.blockedAppIds).toEqual(['com.instagram.android']);
      expect(hoisted.nativeMock.startBlockingSession).toHaveBeenCalledWith({
        sessionId: startOutcome.session?.sessionId,
        durationMinutes: 45,
        endTimestampMs: t0 + 45 * 60_000,
        strictMode: false,
        blockedAppIds: ['com.instagram.android'],
        label: 'Morning Deep Focus',
      });

      // Advance 12 minutes (720 seconds)
      vi.setSystemTime(t0 + 12 * 60_000);
      const stopOutcome = await stopFocusSession('cancelled');

      expect(stopOutcome.stopped).toBe(true);
      expect(stopOutcome.state.activeSession).toBeNull();
      expect(stopOutcome.finalizedSession?.status).toBe('cancelled');
      expect(stopOutcome.finalizedSession?.osEnforced).toBe(true);
      expect(stopOutcome.finalizedSession?.verifiedFocusSeconds).toBe(720);
      expect(stopOutcome.finalizedSession?.blockedAttemptCount).toBe(3);
      expect(stopOutcome.state.sessions).toHaveLength(1);

      const metrics = computeFocusMetrics(stopOutcome.state, t0 + 12 * 60_000);
      expect(metrics.verifiedFocusSecondsToday).toBe(720);
      expect(metrics.blockedAttemptsToday).toBe(3);
      expect(metrics.completedSessionsTotal).toBe(0);
      expect(metrics.cancelledSessionsTotal).toBe(1);
      expect(metrics.completionRatePercent).toBe(0);
    });

    it('reconciles native blockedAttemptCount and auto-completes elapsed sessions cleanly', async () => {
      vi.useFakeTimers();
      const t0 = new Date('2026-11-20T10:00:00Z').getTime();
      vi.setSystemTime(t0);

      const startOutcome = await startFocusSession({
        durationMinutes: 45,
        strictMode: true,
        blockedAppIds: ['com.instagram.android'],
      });
      const sessionId = startOutcome.session!.sessionId;

      vi.setSystemTime(t0 + 40 * 60_000);
      hoisted.nativeMock.getBlockingStatus.mockResolvedValueOnce({
        active: true,
        osEnforced: true,
        activeSessionId: sessionId,
        remainingSeconds: 300,
        blockedAttemptCount: 4,
        lastBlockedTimestampMs: t0 + 38 * 60_000,
      });

      const midReconcile = await reconcileActiveSessionWithNative();
      expect(midReconcile.state.activeSession?.status).toBe('active');
      expect(midReconcile.state.activeSession?.blockedAttemptCount).toBe(4);
      expect(midReconcile.state.activeSession?.lastBlockedTimestampMs).toBe(t0 + 38 * 60_000);

      // Advance past plannedEndTimestampMs
      vi.setSystemTime(t0 + 46 * 60_000);
      hoisted.nativeMock.getBlockingStatus.mockResolvedValueOnce({
        active: false,
        osEnforced: false,
        blockedAttemptCount: 5,
      });
      hoisted.nativeMock.stopBlockingSession.mockResolvedValueOnce({
        active: false,
        blockedAttemptCount: 5,
      });

      const endReconcile = await reconcileActiveSessionWithNative();
      expect(endReconcile.state.activeSession).toBeNull();
      expect(endReconcile.state.sessions).toHaveLength(1);
      expect(endReconcile.state.sessions[0]?.status).toBe('completed');
      expect(endReconcile.state.sessions[0]?.verifiedFocusSeconds).toBe(2700);
      expect(endReconcile.state.sessions[0]?.blockedAttemptCount).toBe(5);
    });

    it('enforces strictMode against pausing and early user cancellation', async () => {
      vi.useFakeTimers();
      const t0 = new Date('2026-11-20T11:00:00Z').getTime();
      vi.setSystemTime(t0);

      await startFocusSession({ durationMinutes: 30, strictMode: true });

      const pauseRes = await pauseFocusSession(5);
      expect(pauseRes.paused).toBe(false);
      expect(pauseRes.reason).toBe('STRICT_MODE_ENABLED');
      expect(hoisted.nativeMock.stopBlockingSession).not.toHaveBeenCalled();

      const cancelRes = await stopFocusSession('cancelled');
      expect(cancelRes.stopped).toBe(false);
      expect(cancelRes.reason).toBe('STRICT_MODE_ENABLED');
      expect(cancelRes.state.activeSession?.status).toBe('active');

      // OS interruption (e.g. permission revoked) or completion still finalizes cleanly
      vi.setSystemTime(t0 + 10 * 60_000);
      const interruptedRes = await stopFocusSession('interrupted');
      expect(interruptedRes.stopped).toBe(true);
      expect(interruptedRes.finalizedSession?.status).toBe('interrupted');
      expect(interruptedRes.finalizedSession?.verifiedFocusSeconds).toBe(600);
    });

    it('excludes paused duration from verifiedFocusSeconds when strictMode=false', async () => {
      vi.useFakeTimers();
      const t0 = new Date('2026-11-20T12:00:00Z').getTime();
      vi.setSystemTime(t0);

      await startFocusSession({ durationMinutes: 25, strictMode: false });

      // Focus for 10 minutes
      vi.setSystemTime(t0 + 10 * 60_000);
      const pauseRes = await pauseFocusSession(5);
      expect(pauseRes.paused).toBe(true);
      expect(pauseRes.state.activeSession?.status).toBe('paused');

      // Resume after 3 minutes
      vi.setSystemTime(t0 + 13 * 60_000);
      const resumeRes = await resumeFocusSession();
      expect(resumeRes.resumed).toBe(true);
      expect(resumeRes.state.activeSession?.status).toBe('active');
      expect(resumeRes.state.activeSession?.pausedAccumulatedMs).toBe(3 * 60_000);

      // Complete at 28 minutes wall clock (25 minutes actual unpaused focus)
      vi.setSystemTime(t0 + 28 * 60_000);
      const completeRes = await stopFocusSession('completed');
      expect(completeRes.stopped).toBe(true);
      expect(completeRes.finalizedSession?.verifiedFocusSeconds).toBe(1500);
    });

    it('records osEnforced=false truthfully on web and iOS entitlement_pending fallbacks', async () => {
      vi.useFakeTimers();
      const t0 = new Date('2026-11-20T13:00:00Z').getTime();
      vi.setSystemTime(t0);

      // Web platform
      hoisted.platformState.platform = 'web';
      hoisted.platformState.isNative = false;

      const webStart = await startFocusSession({ durationMinutes: 20 });
      expect(webStart.started).toBe(true);
      expect(webStart.session?.osEnforced).toBe(false);
      expect(webStart.session?.fallbackReason).toBe('WEB_LOCAL_TIMER_ONLY');

      await stopFocusSession('cancelled');

      // iOS entitlement_pending fallback
      hoisted.platformState.platform = 'ios';
      hoisted.platformState.isNative = true;
      hoisted.nativeMock.startBlockingSession.mockResolvedValueOnce({
        active: false,
        osEnforced: false,
        reason: 'entitlement_pending',
      });

      const iosPendingStart = await startFocusSession({ durationMinutes: 20 });
      expect(iosPendingStart.started).toBe(true);
      expect(iosPendingStart.session?.osEnforced).toBe(false);
      expect(iosPendingStart.session?.fallbackReason).toBe('entitlement_pending');
    });

    it('contains zero XP, zero gems, zero fabricated scores, and zero-initialized fresh defaults', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(1_700_000_000_000);

      const fresh = createDefaultFocusShieldState();
      const metrics = computeFocusMetrics(fresh);

      expect(metrics.verifiedFocusSecondsToday).toBe(0);
      expect(metrics.verifiedFocusSeconds7d).toBe(0);
      expect(metrics.verifiedFocusSecondsTotal).toBe(0);
      expect(metrics.completedSessionsToday).toBe(0);
      expect(metrics.completedSessionsTotal).toBe(0);
      expect(metrics.blockedAttemptsToday).toBe(0);
      expect(metrics.blockedAttemptsTotal).toBe(0);
      expect(metrics.completionRatePercent).toBeNull();

      await saveFocusShieldState(fresh);
      const serialized = localStorage.getItem(FOCUS_SHIELD_STORAGE_KEY) ?? '';
      expect(serialized).not.toMatch(/CrystalGem|equippedGemId|totalXp|focusScorePercent|estimatedSavedMin|\b620\b|\b88\b/);
      expect(DISTRACTOR_APPS_CATALOG.some((a) => a.id === 'com.instagram.android')).toBe(true);
      const tiktok = DISTRACTOR_APPS_CATALOG.find((a) => a.id === 'com.zhiliaoapp.musically');
      expect(tiktok?.alternatePackageIds).toContain('com.ss.android.ugc.trill');
    });
  });

  describe('Suite 2: Schedule Persistence, Hydration & wipeAllUserData()', () => {
    it('creates, toggles, updates, and deletes schedules while syncing to native bridge', async () => {
      vi.useFakeTimers();
      // Saturday 10:00 local time (outside Monday-Friday [1..5] schedule window)
      vi.setSystemTime(new Date(2026, 10, 21, 10, 0, 0));

      const customSchedule: FocusSchedule = {
        id: 'clinical_morning',
        label: 'Clinical Morning Block',
        startHour: 9,
        startMinute: 0,
        endHour: 12,
        endMinute: 0,
        daysOfWeek: [1, 2, 3, 4, 5],
        enabled: true,
        strictMode: true,
        blockedAppIds: ['com.instagram.android'],
      };

      const created = await upsertFocusSchedule(customSchedule);
      expect(created.state.schedules.some((s) => s.id === 'clinical_morning')).toBe(true);
      expect(created.syncResult.synced).toBe(true);
      expect(hoisted.nativeMock.syncSchedules).toHaveBeenLastCalledWith({
        schedules: expect.arrayContaining([
          expect.objectContaining({
            id: 'clinical_morning',
            startHour: 9,
            endHour: 12,
            daysOfWeek: [1, 2, 3, 4, 5],
            enabled: true,
            strictMode: true,
            blockedAppIds: ['com.instagram.android'],
          }),
        ]),
      });

      // Verify persisted in both localStorage and Preferences
      expect(localStorage.getItem(FOCUS_SHIELD_STORAGE_KEY)).toContain('clinical_morning');
      expect(hoisted.prefMap.get(FOCUS_SHIELD_STORAGE_KEY)).toContain('clinical_morning');

      // Toggle off
      const toggled = await toggleFocusSchedule('clinical_morning', false);
      const foundToggled = toggled.state.schedules.find((s) => s.id === 'clinical_morning');
      expect(foundToggled?.enabled).toBe(false);

      // Update window
      const updated = await upsertFocusSchedule({
        ...customSchedule,
        startHour: 13,
        endHour: 15,
        enabled: true,
      });
      const foundUpdated = updated.state.schedules.find((s) => s.id === 'clinical_morning');
      expect(foundUpdated?.startHour).toBe(13);
      expect(foundUpdated?.endHour).toBe(15);

      // Delete
      const deleted = await deleteFocusSchedule('clinical_morning');
      expect(deleted.state.schedules.some((s) => s.id === 'clinical_morning')).toBe(false);
      expect(hoisted.nativeMock.syncSchedules).toHaveBeenCalledTimes(4);
    });

    it('hydrates from Preferences when localStorage is empty and recovers from corrupted JSON', async () => {
      const seed = createDefaultFocusShieldState(1_700_000_000_000);
      seed.selectedAppIds = ['com.instagram.android'];
      seed.strictMode = true;
      hoisted.prefMap.set(FOCUS_SHIELD_STORAGE_KEY, JSON.stringify(seed));

      // localStorage starts empty
      expect(localStorage.getItem(FOCUS_SHIELD_STORAGE_KEY)).toBeNull();

      const hydrated = await hydrateFocusShieldState(1_700_000_001_000);
      expect(hydrated.selectedAppIds).toEqual(['com.instagram.android']);
      expect(hydrated.strictMode).toBe(true);
      // Repopulated localStorage
      expect(localStorage.getItem(FOCUS_SHIELD_STORAGE_KEY)).toContain('com.instagram.android');

      // Corrupted JSON resilience
      localStorage.setItem(FOCUS_SHIELD_STORAGE_KEY, '{corrupt-json');
      hoisted.prefMap.set(FOCUS_SHIELD_STORAGE_KEY, 'not-valid-json');
      const syncFallback = loadFocusShieldState();
      expect(syncFallback.sessions).toEqual([]);
      expect(syncFallback.activeSession).toBeNull();
      const asyncFallback = await hydrateFocusShieldState();
      expect(asyncFallback.sessions).toEqual([]);
    });

    it('finalizes expired active session cleanly during normalization and supports overnight schedules', () => {
      const t0 = new Date('2026-11-20T08:00:00Z').getTime();
      const normalized = normalizeFocusShieldState(
        {
          version: 1,
          selectedAppIds: ['com.instagram.android'],
          activeSession: {
            sessionId: 'expired_sess_1',
            startTimestampMs: t0,
            plannedEndTimestampMs: t0 + 25 * 60_000,
            endTimestampMs: null,
            plannedMin: 25,
            verifiedFocusSeconds: 0,
            pausedAccumulatedMs: 0,
            pauseStartedAtMs: null,
            pausedUntilMs: null,
            strictMode: true,
            blockedAppIds: ['com.instagram.android'],
            soundscapeId: 'OFF',
            osEnforced: true,
            blockedAttemptCount: 2,
            lastBlockedTimestampMs: null,
            status: 'active',
          },
          sessions: [],
        },
        t0 + 40 * 60_000
      );

      expect(normalized.activeSession).toBeNull();
      expect(normalized.sessions).toHaveLength(1);
      expect(normalized.sessions[0]?.status).toBe('completed');
      expect(normalized.sessions[0]?.verifiedFocusSeconds).toBe(1500);

      // Overnight schedule check (Friday 23:00 and Saturday 02:00 for Friday-active schedule)
      const overnight: FocusSchedule = {
        id: 'sleep',
        label: 'Sleep',
        startHour: 22,
        startMinute: 30,
        endHour: 7,
        endMinute: 0,
        daysOfWeek: [5], // Friday
        enabled: true,
        strictMode: true,
        blockedAppIds: [],
      };
      expect(isScheduleActiveAt(overnight, new Date(2026, 10, 20, 23, 0))).toBe(true); // Friday 23:00
      expect(isScheduleActiveAt(overnight, new Date(2026, 10, 21, 2, 0))).toBe(true); // Saturday 02:00
      expect(isScheduleActiveAt(overnight, new Date(2026, 10, 21, 8, 0))).toBe(false); // Saturday 08:00
    });

    it('applies native app picker selection and handles Node/SSR environments without window', async () => {
      const applied = await applyAppPickerSelection({
        cancelled: false,
        selectionCount: 2,
        selectedApps: [
          { id: 'com.instagram.android', label: 'Instagram' },
          { id: 'com.zhiliaoapp.musically', label: 'TikTok' },
        ],
        selectionToken: 'tok_abc',
      });
      expect(applied.state.selectedAppIds).toEqual([
        'com.instagram.android',
        'com.zhiliaoapp.musically',
      ]);
      expect(applied.state.iosSelection.selectionToken).toBe('tok_abc');
      expect(applied.state.iosSelection.selectionCount).toBe(2);

      // SSR/Node safety (no window, no localStorage)
      vi.stubGlobal('window', undefined);
      vi.stubGlobal('localStorage', undefined);
      const ssrLoaded = loadFocusShieldState();
      expect(ssrLoaded.sessions).toEqual([]);
      await expect(saveAndSyncSchedules(ssrLoaded.schedules)).resolves.toBeDefined();
    });

    it('wipeAllUserData() clears all 7 Dexie tables, Preferences, localStorage keys, notifications, and disarms native shields', async () => {
      const clearSpies = [
        vi.spyOn(db.userProfile, 'clear').mockResolvedValue(undefined),
        vi.spyOn(db.assessmentSessions, 'clear').mockResolvedValue(undefined),
        vi.spyOn(db.rawTrials, 'clear').mockResolvedValue(undefined),
        vi.spyOn(db.telemetryLogs, 'clear').mockResolvedValue(undefined),
        vi.spyOn(db.protocolDays, 'clear').mockResolvedValue(undefined),
        vi.spyOn(db.exerciseSessions, 'clear').mockResolvedValue(undefined),
        vi.spyOn(db.entitlementCache, 'clear').mockResolvedValue(undefined),
      ];

      const txSpy = vi.spyOn(db, 'transaction').mockImplementation(((...args: unknown[]) => {
        const scope = args[args.length - 1] as () => Promise<unknown>;
        return Promise.resolve(scope());
      }) as unknown as typeof db.transaction);

      localStorage.setItem(FOCUS_SHIELD_STORAGE_KEY, '{"test":1}');
      localStorage.setItem(LEGACY_OPAL_STORAGE_KEY, '{"legacy":1}');
      localStorage.setItem('CapacitorStorage.atentia_locale_v1', 'tr');
      localStorage.setItem('other_app_key', 'keep-me');
      hoisted.prefMap.set(FOCUS_SHIELD_STORAGE_KEY, '{"test":1}');
      hoisted.prefMap.set('atentia_locale_v1', 'en');
      hoisted.localNotifMocks.getPending.mockResolvedValueOnce({
        notifications: [{ id: 601 }, { id: 701 }],
      });

      await wipeAllUserData();

      for (const spy of clearSpies) {
        expect(spy).toHaveBeenCalledTimes(1);
      }
      expect(hoisted.preferencesMock.clear).toHaveBeenCalledTimes(1);
      expect(hoisted.prefMap.size).toBe(0);
      expect(localStorage.getItem(FOCUS_SHIELD_STORAGE_KEY)).toBeNull();
      expect(localStorage.getItem(LEGACY_OPAL_STORAGE_KEY)).toBeNull();
      expect(localStorage.getItem('CapacitorStorage.atentia_locale_v1')).toBeNull();
      expect(localStorage.getItem('other_app_key')).toBe('keep-me');
      expect(hoisted.localNotifMocks.cancel).toHaveBeenCalledWith({
        notifications: [{ id: 601 }, { id: 701 }],
      });
      expect(hoisted.nativeMock.stopBlockingSession).toHaveBeenCalledTimes(1);
      expect(hoisted.nativeMock.syncSchedules).toHaveBeenCalledWith({ schedules: [] });

      // SecurityError in storage.key(i) still clears all EXPLICIT_LOCAL_STORAGE_KEYS
      const backing = new Map<string, string>([
        ['atentia_focus_shield_v1', '{"a":1}'],
        ['atentia_opal_focus_v1', '{"b":1}'],
        ['atentia_locale_v1', 'tr'],
        ['atentia_theme_v1', 'dark'],
        ['atentia_entitlement_cache_v1', '{"active":true}'],
        ['atentia_daily_save_goal_min_v1', '45'],
        ['non_atentia_keep', 'keep'],
      ]);
      const throwingKeyStorage: Storage = {
        get length() {
          return backing.size;
        },
        clear() {
          backing.clear();
        },
        getItem(k: string) {
          return backing.get(k) ?? null;
        },
        key() {
          throw new DOMException('Blocked frame access to key()', 'SecurityError');
        },
        removeItem(k: string) {
          backing.delete(k);
        },
        setItem(k: string, v: string) {
          backing.set(k, v);
        },
      };
      vi.stubGlobal('localStorage', throwingKeyStorage);
      vi.stubGlobal('window', { localStorage: throwingKeyStorage, location: { search: '' } });

      await wipeAllUserData();
      expect(Array.from(backing.keys())).toEqual(['non_atentia_keep']);

      // SSR/Node & Preferences/native error resilience when db.transaction succeeds
      vi.stubGlobal('window', undefined);
      vi.stubGlobal('localStorage', undefined);
      hoisted.preferencesMock.clear.mockRejectedValueOnce(new Error('No window'));
      hoisted.localNotifMocks.getPending.mockRejectedValueOnce(new Error('Unavailable'));
      hoisted.nativeMock.stopBlockingSession.mockRejectedValueOnce(new Error('Native unavailable'));
      hoisted.nativeMock.syncSchedules.mockRejectedValueOnce(new Error('Native unavailable'));
      await expect(wipeAllUserData()).resolves.toBeUndefined();

      // Real db.transaction failure (e.g. missing IndexedDB in Node) rejects cleanly without disarming shields
      txSpy.mockRestore();
      vi.clearAllMocks();
      await expect(wipeAllUserData()).rejects.toThrow();
      expect(hoisted.nativeMock.stopBlockingSession).not.toHaveBeenCalled();
      expect(hoisted.nativeMock.syncSchedules).not.toHaveBeenCalled();
    });
  });

  describe('Suite 3: Permission, Entitlement-Pending & Web Fallback Handling', () => {
    it('handles all 5 iOS authorization/entitlement states including defensive normalization', async () => {
      hoisted.platformState.platform = 'ios';
      hoisted.platformState.isNative = true;

      // 1. Approved
      hoisted.nativeMock.getCapabilities.mockResolvedValueOnce({
        platform: 'ios',
        familyControlsSupported: true,
        familyControlsEntitlementStatus: 'approved',
        authorizationStatus: 'approved',
        notificationsGranted: true,
        detailMessage: 'Ready',
      });
      const approved = await nativeShieldService.getCapabilities();
      expect(evaluateShieldReadiness(approved)).toEqual({
        canEnforceOsBlock: true,
        missingPermissions: [],
        entitlementPending: false,
        userDenied: false,
        status: 'approved',
      });

      // 2. entitlement_pending (including camelCase variant)
      hoisted.nativeMock.getCapabilities.mockResolvedValueOnce({
        platform: 'ios',
        familyControlsSupported: true,
        familyControlsEntitlementStatus: 'entitlementPending' as ShieldCapabilities['familyControlsEntitlementStatus'],
        authorizationStatus: 'notDetermined' as ShieldCapabilities['authorizationStatus'],
        notificationsGranted: true,
        detailMessage: 'Pending Apple approval for Team U3YT2CXH58',
      });
      const pending = await nativeShieldService.getCapabilities();
      expect(pending.familyControlsEntitlementStatus).toBe('entitlement_pending');
      expect(pending.authorizationStatus).toBe('entitlement_pending');
      expect(evaluateShieldReadiness(pending)).toEqual({
        canEnforceOsBlock: false,
        missingPermissions: [],
        entitlementPending: true,
        userDenied: false,
        status: 'entitlement_pending',
      });

      // 3. Denied
      hoisted.nativeMock.getCapabilities.mockResolvedValueOnce({
        platform: 'ios',
        familyControlsSupported: true,
        familyControlsEntitlementStatus: 'approved',
        authorizationStatus: 'denied',
        notificationsGranted: false,
        detailMessage: 'Screen Time access denied',
      });
      const denied = await nativeShieldService.getCapabilities();
      expect(evaluateShieldReadiness(denied).userDenied).toBe(true);
      expect(evaluateShieldReadiness(denied).canEnforceOsBlock).toBe(false);

      // 4. Not determined & requestAuthorization error-message normalization
      hoisted.nativeMock.getCapabilities.mockResolvedValueOnce({
        platform: 'ios',
        familyControlsSupported: true,
        familyControlsEntitlementStatus: 'approved',
        authorizationStatus: 'not_determined',
        notificationsGranted: true,
        detailMessage: 'Awaiting prompt',
      });
      const notDetermined = await nativeShieldService.getCapabilities();
      expect(notDetermined.authorizationStatus).toBe('not_determined');

      hoisted.nativeMock.requestAuthorization.mockRejectedValueOnce(
        new Error('Missing com.apple.developer.family-controls entitlement on provisioning profile')
      );
      const authErr = await nativeShieldService.requestAuthorization();
      expect(authErr.granted).toBe(false);
      expect(authErr.status).toBe('entitlement_pending');

      // 5. Unsupported (e.g. iOS 15)
      hoisted.nativeMock.getCapabilities.mockResolvedValueOnce({
        platform: 'ios',
        familyControlsSupported: false,
        familyControlsEntitlementStatus: 'unsupported',
        authorizationStatus: 'unsupported',
        notificationsGranted: true,
        detailMessage: 'Requires iOS 16+',
      });
      const unsupported = await nativeShieldService.getCapabilities();
      expect(evaluateShieldReadiness(unsupported).status).toBe('unsupported');
      expect(evaluateShieldReadiness(unsupported).canEnforceOsBlock).toBe(false);
    });

    it('detects Android partial permissions accurately and delegates permission settings', async () => {
      hoisted.platformState.platform = 'android';
      hoisted.platformState.isNative = true;

      // All false
      hoisted.nativeMock.getCapabilities.mockResolvedValueOnce({
        platform: 'android',
        familyControlsSupported: false,
        familyControlsEntitlementStatus: 'unsupported',
        authorizationStatus: 'not_determined',
        usageStatsGranted: false,
        overlayGranted: false,
        accessibilityEnabled: false,
        notificationsGranted: false,
        detailMessage: 'Permissions required',
      });
      const noneGranted = await nativeShieldService.getCapabilities();
      expect(evaluateShieldReadiness(noneGranted)).toEqual({
        canEnforceOsBlock: false,
        missingPermissions: ['usage_stats', 'overlay', 'notifications'],
        entitlementPending: false,
        userDenied: false,
        status: 'not_determined',
      });

      // Missing overlay only
      hoisted.nativeMock.getCapabilities.mockResolvedValueOnce({
        platform: 'android',
        familyControlsSupported: false,
        familyControlsEntitlementStatus: 'unsupported',
        authorizationStatus: 'approved', // Even if native sends stale approved, guard checks flags
        usageStatsGranted: true,
        overlayGranted: false,
        notificationsGranted: true,
        detailMessage: 'Overlay missing',
      });
      const missingOverlay = await nativeShieldService.getCapabilities();
      expect(missingOverlay.authorizationStatus).toBe('not_determined');
      expect(evaluateShieldReadiness(missingOverlay)).toEqual({
        canEnforceOsBlock: false,
        missingPermissions: ['overlay'],
        entitlementPending: false,
        userDenied: false,
        status: 'not_determined',
      });

      const openOverlay = await nativeShieldService.openPermissionSettings('overlay');
      expect(openOverlay.opened).toBe(true);
      expect(hoisted.nativeMock.openPermissionSettings).toHaveBeenCalledWith({
        permission: 'overlay',
      });

      // Missing usage_stats only
      hoisted.nativeMock.getCapabilities.mockResolvedValueOnce({
        platform: 'android',
        familyControlsSupported: false,
        familyControlsEntitlementStatus: 'unsupported',
        authorizationStatus: 'not_determined',
        usageStatsGranted: false,
        overlayGranted: true,
        notificationsGranted: true,
        detailMessage: 'Usage access missing',
      });
      const missingUsage = await nativeShieldService.getCapabilities();
      expect(evaluateShieldReadiness(missingUsage).missingPermissions).toEqual(['usage_stats']);

      // All granted
      hoisted.nativeMock.getCapabilities.mockResolvedValueOnce({
        platform: 'android',
        familyControlsSupported: false,
        familyControlsEntitlementStatus: 'unsupported',
        authorizationStatus: 'approved',
        usageStatsGranted: true,
        overlayGranted: true,
        notificationsGranted: true,
        detailMessage: 'Android shield ready',
      });
      const allGranted = await nativeShieldService.getCapabilities();
      expect(evaluateShieldReadiness(allGranted)).toEqual({
        canEnforceOsBlock: true,
        missingPermissions: [],
        entitlementPending: false,
        userDenied: false,
        status: 'approved',
      });

      const appsRes = await nativeShieldService.getInstalledApps();
      expect(appsRes.apps[0]?.id).toBe('com.instagram.android');
    });

    it('implements complete deterministic web fallback and survives native plugin exceptions', async () => {
      vi.useFakeTimers();
      const t0 = new Date('2026-11-20T14:00:00Z').getTime();
      vi.setSystemTime(t0);

      hoisted.platformState.platform = 'web';
      hoisted.platformState.isNative = false;

      const webCaps = await nativeShieldService.getCapabilities();
      expect(webCaps.platform).toBe('web');
      expect(webCaps.familyControlsSupported).toBe(false);
      expect(webCaps.familyControlsEntitlementStatus).toBe('unsupported');
      expect(webCaps.authorizationStatus).toBe('unsupported');

      expect(await nativeShieldService.getInstalledApps()).toEqual({ apps: [] });
      expect(await nativeShieldService.presentAppPicker({ selectedIds: ['a', 'b'] })).toEqual({
        cancelled: true,
        selectionCount: 2,
        selectedApps: [],
      });
      expect(await nativeShieldService.syncSchedules([])).toEqual({
        synced: false,
        osScheduledCount: 0,
      });

      // Direct AtentiaShieldWeb timer lifecycle
      const webPlugin = new AtentiaShieldWeb();
      const started = await webPlugin.startBlockingSession({
        sessionId: 'web_1',
        durationMinutes: 10,
        endTimestampMs: t0 + 10 * 60_000,
        strictMode: false,
        blockedAppIds: ['com.instagram.android'],
      });
      expect(started.active).toBe(true);
      expect(started.osEnforced).toBe(false);

      vi.setSystemTime(t0 + 4 * 60_000);
      const status = await webPlugin.getBlockingStatus();
      expect(status.active).toBe(true);
      expect(status.osEnforced).toBe(false);
      expect(status.activeSessionId).toBe('web_1');
      expect(status.remainingSeconds).toBe(360);

      const stopped = await webPlugin.stopBlockingSession({ sessionId: 'web_1' });
      expect(stopped.active).toBe(false);

      // Native plugin exception resilience
      const failingPlugin: AtentiaShieldPlugin = {
        getCapabilities: async () => {
          throw new Error('UNIMPLEMENTED');
        },
        requestAuthorization: async () => {
          throw new Error('UNIMPLEMENTED');
        },
        openPermissionSettings: async () => {
          throw new Error('UNIMPLEMENTED');
        },
        presentAppPicker: async () => {
          throw new Error('UNIMPLEMENTED');
        },
        getInstalledApps: async () => {
          throw new Error('UNIMPLEMENTED');
        },
        startBlockingSession: async () => {
          throw new Error('UNIMPLEMENTED');
        },
        stopBlockingSession: async () => {
          throw new Error('UNIMPLEMENTED');
        },
        syncSchedules: async () => {
          throw new Error('UNIMPLEMENTED');
        },
        getBlockingStatus: async () => {
          throw new Error('UNIMPLEMENTED');
        },
      };

      const resilient = createNativeShieldService(failingPlugin, () => 'android');
      expect((await resilient.getCapabilities()).authorizationStatus).toBe('unsupported');
      expect((await resilient.requestAuthorization()).granted).toBe(false);
      expect((await resilient.openPermissionSettings('usage_stats')).opened).toBe(false);
      expect((await resilient.presentAppPicker()).cancelled).toBe(true);
      expect((await resilient.getInstalledApps()).apps).toEqual([]);
      expect((await resilient.startBlockingSession({
        sessionId: 'x',
        durationMinutes: 10,
        endTimestampMs: t0 + 600_000,
        strictMode: false,
        blockedAppIds: [],
      })).active).toBe(false);
      expect((await resilient.stopBlockingSession()).active).toBe(false);
      expect((await resilient.syncSchedules([])).synced).toBe(false);
      expect((await resilient.getBlockingStatus()).active).toBe(false);
    });
  });

  describe('Suite 4: Regression Coverage (Strict Mode, NaN Windows, Normalization, Pause & Deduplication)', () => {
    it('blocks early stopFocusSession("completed") on strictMode=true and downgrades non-strict early completion to cancelled', async () => {
      vi.useFakeTimers();
      const t0 = new Date('2026-11-20T09:00:00Z').getTime();
      vi.setSystemTime(t0);

      // Strict session: early 'completed' must be rejected
      await startFocusSession({ durationMinutes: 60, strictMode: true });
      vi.setSystemTime(t0 + 60_000);

      const earlyStrict = await stopFocusSession('completed');
      expect(earlyStrict.stopped).toBe(false);
      expect(earlyStrict.reason).toBe('STRICT_MODE_ENABLED');
      expect(earlyStrict.finalizedSession).toBeNull();
      expect(earlyStrict.state.activeSession?.status).toBe('active');
      expect(hoisted.nativeMock.stopBlockingSession).not.toHaveBeenCalled();

      // Force or post-expiry completion works
      vi.setSystemTime(t0 + 60 * 60_000);
      const onTimeStrict = await stopFocusSession('completed');
      expect(onTimeStrict.stopped).toBe(true);
      expect(onTimeStrict.finalizedSession?.status).toBe('completed');
      expect(onTimeStrict.finalizedSession?.verifiedFocusSeconds).toBe(3600);

      // Non-strict session: early 'completed' downgrades to 'cancelled'
      vi.setSystemTime(t0 + 70 * 60_000);
      await startFocusSession({ durationMinutes: 60, strictMode: false });
      vi.setSystemTime(t0 + 75 * 60_000);

      const earlyNonStrict = await stopFocusSession('completed');
      expect(earlyNonStrict.stopped).toBe(true);
      expect(earlyNonStrict.finalizedSession?.status).toBe('cancelled');
      expect(earlyNonStrict.finalizedSession?.verifiedFocusSeconds).toBe(300);
    });

    it('guards active strictMode=true schedules and app selections against weakening mutations while allowing empty clear when unlocked', async () => {
      vi.useFakeTimers();
      // Friday 2026-11-20 23:00 local time (sleep_hygiene 22:30-07:00 is active)
      const activeLocalTime = new Date(2026, 10, 20, 23, 0, 0).getTime();
      vi.setSystemTime(activeLocalTime);

      const initial = createDefaultFocusShieldState(activeLocalTime);
      initial.selectedAppIds = ['com.instagram.android', 'com.google.android.youtube'];
      initial.schedules = initial.schedules.map((s) =>
        s.id === 'sleep_hygiene' ? { ...s, enabled: true, strictMode: true, blockedAppIds: [] } : s
      );
      await saveFocusShieldState(initial, activeLocalTime);

      // 1. Disabling active strict schedule -> blocked
      const toggled = await toggleFocusSchedule('sleep_hygiene', false);
      expect(toggled.blockedByStrictMode).toBe(true);
      expect(toggled.reason).toBe('STRICT_MODE_ENABLED');
      expect(toggled.state.schedules.find((s) => s.id === 'sleep_hygiene')?.enabled).toBe(true);

      // 2. Deleting active strict schedule -> blocked
      const deleted = await deleteFocusSchedule('sleep_hygiene');
      expect(deleted.blockedByStrictMode).toBe(true);
      expect(deleted.state.schedules.some((s) => s.id === 'sleep_hygiene')).toBe(true);

      // 3. Turning off strictMode -> blocked
      const activeSchedule = toggled.state.schedules.find((s) => s.id === 'sleep_hygiene')!;
      const turnedOffStrict = await upsertFocusSchedule({
        ...activeSchedule,
        strictMode: false,
      });
      expect(turnedOffStrict.blockedByStrictMode).toBe(true);

      // 4. Moving window off nowMs -> blocked
      const movedWindow = await upsertFocusSchedule({
        ...activeSchedule,
        startHour: 10,
        startMinute: 0,
        endHour: 11,
        endMinute: 0,
      });
      expect(movedWindow.blockedByStrictMode).toBe(true);

      // 5. Shrinking inherited blockedAppIds -> blocked
      const shrunkApps = await upsertFocusSchedule({
        ...activeSchedule,
        blockedAppIds: ['com.instagram.android'],
      });
      expect(shrunkApps.blockedByStrictMode).toBe(true);

      // 6. Bulk saveAndSyncSchedules dropping active strict schedule -> blocked
      const wipedSchedules = await saveAndSyncSchedules([]);
      expect(wipedSchedules.blockedByStrictMode).toBe(true);

      // 7. Clearing or shrinking selectedAppIds needed by inheriting active strict schedule -> blocked
      const clearedSelection = await setSelectedAppIds([]);
      expect(clearedSelection.blockedByStrictMode).toBe(true);
      const shrunkSelection = await setSelectedAppIds(['com.instagram.android']);
      expect(shrunkSelection.blockedByStrictMode).toBe(true);

      const pickerClearedWhileStrict = await applyAppPickerSelection({
        cancelled: false,
        selectionCount: 0,
        selectedApps: [],
      });
      expect(pickerClearedWhileStrict.blockedByStrictMode).toBe(true);
      expect(hoisted.nativeMock.syncSchedules).not.toHaveBeenCalled();

      // Non-weakening update (renaming label while active & strict) succeeds
      const renamed = await upsertFocusSchedule({
        ...activeSchedule,
        label: 'Sleep Hygiene Clinical Lock',
      });
      expect(renamed.blockedByStrictMode).toBeUndefined();
      expect(renamed.state.schedules.find((s) => s.id === 'sleep_hygiene')?.label).toBe(
        'Sleep Hygiene Clinical Lock'
      );

      // Move outside schedule window (08:00) -> empty picker selection clears selectedAppIds to []
      vi.setSystemTime(new Date(2026, 10, 21, 8, 0, 0).getTime());
      const pickerClearedWhenUnlocked = await applyAppPickerSelection({
        cancelled: false,
        selectionCount: 0,
        selectedApps: [],
      });
      expect(pickerClearedWhenUnlocked.blockedByStrictMode).toBeUndefined();
      expect(pickerClearedWhenUnlocked.state.selectedAppIds).toEqual([]);
    });

    it('rejects NaN and Infinity session windows in both AtentiaShieldWeb and NativeShieldService', async () => {
      vi.useFakeTimers();
      const t0 = new Date('2026-11-20T15:00:00Z').getTime();
      vi.setSystemTime(t0);

      const webPlugin = new AtentiaShieldWeb();
      const invalidCases = [
        { durationMinutes: Number.NaN, endTimestampMs: t0 + 600_000 },
        { durationMinutes: 10, endTimestampMs: Number.NaN },
        { durationMinutes: Number.POSITIVE_INFINITY, endTimestampMs: t0 + 600_000 },
        { durationMinutes: 10, endTimestampMs: Number.POSITIVE_INFINITY },
        { durationMinutes: 0, endTimestampMs: t0 + 600_000 },
        { durationMinutes: 10, endTimestampMs: t0 - 1 },
      ];

      for (const bad of invalidCases) {
        const webRes = await webPlugin.startBlockingSession({
          sessionId: 'bad_web',
          durationMinutes: bad.durationMinutes,
          endTimestampMs: bad.endTimestampMs,
          strictMode: false,
          blockedAppIds: ['com.instagram.android'],
        });
        expect(webRes).toEqual({
          active: false,
          osEnforced: false,
          reason: 'INVALID_SESSION_WINDOW',
        });

        const status = await webPlugin.getBlockingStatus();
        expect(status.active).toBe(false);
        expect(status.remainingSeconds).toBeUndefined();

        const svcRes = await nativeShieldService.startBlockingSession({
          sessionId: 'bad_native',
          durationMinutes: bad.durationMinutes,
          endTimestampMs: bad.endTimestampMs,
          strictMode: false,
          blockedAppIds: ['com.instagram.android'],
        });
        expect(svcRes).toEqual({
          active: false,
          osEnforced: false,
          reason: 'INVALID_SESSION_WINDOW',
        });
      }
      expect(hoisted.nativeMock.startBlockingSession).not.toHaveBeenCalled();
    });

    it('normalizes iOS approved entitlement, uppercase platform strings, and pending alignment accurately', () => {
      const caps = normalizeCapabilities(
        {
          platform: 'IOS' as ShieldPlatform,
          familyControlsSupported: true,
          familyControlsEntitlementStatus: 'approved',
          authorizationStatus: undefined,
          notificationsGranted: true,
          detailMessage: 'FamilyControls entitlement approved; Screen Time authorization missing',
        },
        'web'
      );

      expect(caps.platform).toBe('ios');
      expect(caps.familyControlsEntitlementStatus).toBe('approved');
      expect(caps.authorizationStatus).not.toBe('entitlement_pending');
      expect(evaluateShieldReadiness(caps).entitlementPending).toBe(false);
      expect(evaluateShieldReadiness(caps).canEnforceOsBlock).toBe(false);

      const androidUpper = normalizeCapabilities(
        {
          platform: ' ANDROID ' as ShieldPlatform,
          usageStatsGranted: true,
          overlayGranted: true,
          notificationsGranted: true,
        },
        'web'
      );
      expect(androidUpper.platform).toBe('android');
      expect(androidUpper.authorizationStatus).toBe('approved');

      expect(normalizeEntitlementStatus('pending')).toBe('entitlement_pending');
      expect(normalizeAuthorizationStatus('pending')).toBe('entitlement_pending');
    });

    it('rejects pauseFocusSession on expired sessions and finalizes un-resumed paused sessions as interrupted', async () => {
      vi.useFakeTimers();
      const t0 = new Date('2026-11-20T16:00:00Z').getTime();
      vi.setSystemTime(t0);

      // 1. Expired active session cannot be paused/extended
      await startFocusSession({ durationMinutes: 10, strictMode: false });
      vi.setSystemTime(t0 + 20 * 60_000);

      const expiredPause = await pauseFocusSession(5);
      expect(expiredPause.paused).toBe(false);
      expect(expiredPause.reason).toBe('SESSION_ALREADY_EXPIRED');
      expect(expiredPause.state.activeSession).toBeNull();
      expect(expiredPause.state.sessions[0]?.status).toBe('completed');
      expect(expiredPause.state.sessions[0]?.plannedEndTimestampMs).toBe(t0 + 10 * 60_000);

      // 2. Un-resumed paused session finalizes as 'interrupted' with pre-pause seconds (never 'completed')
      await clearAndStart(t0 + 30 * 60_000);
      async function clearAndStart(startMs: number): Promise<void> {
        vi.setSystemTime(startMs);
        await startFocusSession({ durationMinutes: 10, strictMode: false });
        vi.setSystemTime(startMs + 60_000);
        const paused = await pauseFocusSession(5);
        expect(paused.paused).toBe(true);

        // Never resume; hydrate well after plannedEndTimestampMs
        vi.setSystemTime(startMs + 25 * 60_000);
        const hydrated = await hydrateFocusShieldState(startMs + 25 * 60_000);
        expect(hydrated.activeSession).toBeNull();
        expect(hydrated.sessions[0]?.status).toBe('interrupted');
        expect(hydrated.sessions[0]?.endTimestampMs).toBe(startMs + 60_000);
        expect(hydrated.sessions[0]?.verifiedFocusSeconds).toBe(60);
        expect(hydrated.sessions[0]?.osEnforced).toBe(false);
      }
    });

    it('deduplicates sessionId in computeFocusMetrics, deduplicates schedules by id, and reconciles osEnforced & expired pauses', async () => {
      vi.useFakeTimers();
      const t0 = new Date('2026-11-20T18:00:00Z').getTime();
      vi.setSystemTime(t0);

      // 1. Deduplication in computeFocusMetrics & normalizeFocusShieldState
      const dupRecord = {
        sessionId: 'dup_1',
        startTimestampMs: t0,
        plannedEndTimestampMs: t0 + 15 * 60_000,
        endTimestampMs: t0 + 15 * 60_000,
        plannedMin: 15,
        verifiedFocusSeconds: 900,
        pausedAccumulatedMs: 0,
        pauseStartedAtMs: null,
        pausedUntilMs: null,
        strictMode: false,
        blockedAppIds: ['com.instagram.android'],
        soundscapeId: 'OFF' as const,
        osEnforced: true,
        blockedAttemptCount: 4,
        lastBlockedTimestampMs: null,
        status: 'completed' as const,
      };

      const rawState = createDefaultFocusShieldState(t0);
      rawState.activeSession = { ...dupRecord, status: 'active', endTimestampMs: null };
      rawState.sessions = [dupRecord, dupRecord];

      const metrics = computeFocusMetrics(rawState, t0 + 5 * 60_000);
      expect(metrics.verifiedFocusSecondsTotal).toBe(900);
      expect(metrics.blockedAttemptsTotal).toBe(4);
      expect(metrics.completedSessionsTotal).toBe(1);

      // Schedule deduplication (last-wins)
      const dedupedState = normalizeFocusShieldState(
        {
          version: 1,
          schedules: [
            {
              id: 's1',
              label: 'Old Label',
              startHour: 8,
              startMinute: 0,
              endHour: 9,
              endMinute: 0,
              daysOfWeek: [1],
              enabled: false,
              strictMode: false,
              blockedAppIds: [],
            },
            {
              id: 's1',
              label: 'New Label',
              startHour: 8,
              startMinute: 0,
              endHour: 9,
              endMinute: 0,
              daysOfWeek: [1],
              enabled: true,
              strictMode: false,
              blockedAppIds: [],
            },
          ],
          sessions: [dupRecord, dupRecord],
        },
        t0
      );
      expect(dedupedState.schedules).toHaveLength(1);
      expect(dedupedState.schedules[0]?.label).toBe('New Label');
      expect(dedupedState.sessions).toHaveLength(1);

      // 2. reconcileActiveSessionWithNative sets osEnforced=false when native reports active=false mid-session
      await saveFocusShieldState(createDefaultFocusShieldState(t0), t0);
      await startFocusSession({ durationMinutes: 25, strictMode: false });
      vi.setSystemTime(t0 + 5 * 60_000);
      hoisted.nativeMock.getBlockingStatus.mockResolvedValueOnce({
        active: false,
        osEnforced: false,
        blockedAttemptCount: 1,
      });

      const midLost = await reconcileActiveSessionWithNative();
      expect(midLost.state.activeSession?.status).toBe('active');
      expect(midLost.state.activeSession?.osEnforced).toBe(false);

      // 3. reconcileActiveSessionWithNative finalizes expired 'paused' sessions as 'interrupted'
      vi.setSystemTime(t0 + 6 * 60_000);
      await pauseFocusSession(5);
      vi.setSystemTime(t0 + 40 * 60_000);
      hoisted.nativeMock.getBlockingStatus.mockResolvedValueOnce({
        active: false,
        osEnforced: false,
        blockedAttemptCount: 2,
      });
      const expiredPausedReconcile = await reconcileActiveSessionWithNative();
      expect(expiredPausedReconcile.state.activeSession).toBeNull();
      expect(expiredPausedReconcile.state.sessions[0]?.status).toBe('interrupted');
      expect(expiredPausedReconcile.state.sessions[0]?.verifiedFocusSeconds).toBe(360);
    });

    it('refuses to resurrect expired paused sessions in resumeFocusSession and finalizes them as interrupted', async () => {
      vi.useFakeTimers();
      const t0 = new Date('2026-11-20T19:00:00Z').getTime();
      vi.setSystemTime(t0);

      await startFocusSession({ durationMinutes: 10, strictMode: false });
      expect(hoisted.nativeMock.startBlockingSession).toHaveBeenCalledTimes(1);

      // Focus 60s then pause for 5m (plannedEndTimestampMs becomes t0 + 15m)
      vi.setSystemTime(t0 + 60_000);
      const pauseRes = await pauseFocusSession(5);
      expect(pauseRes.paused).toBe(true);

      // Advance well past plannedEndTimestampMs (t0 + 60m) and try to resume
      vi.setSystemTime(t0 + 60 * 60_000);
      const resumeRes = await resumeFocusSession();
      expect(resumeRes.resumed).toBe(false);
      expect(resumeRes.reason).toBe('SESSION_ALREADY_EXPIRED');
      expect(hoisted.nativeMock.startBlockingSession).toHaveBeenCalledTimes(1);
      expect(resumeRes.state.activeSession).toBeNull();
      expect(resumeRes.state.sessions[0]?.status).toBe('interrupted');
      expect(resumeRes.state.sessions[0]?.endTimestampMs).toBe(t0 + 60_000);
      expect(resumeRes.state.sessions[0]?.osEnforced).toBe(false);
      expect(resumeRes.state.sessions[0]?.verifiedFocusSeconds).toBe(60);

      // Raw expired paused session with osEnforced=true stops native blocking cleanly
      const rawExpiredPaused = createDefaultFocusShieldState(t0);
      rawExpiredPaused.activeSession = {
        sessionId: 'raw_paused_os',
        startTimestampMs: t0,
        plannedEndTimestampMs: t0 + 15 * 60_000,
        endTimestampMs: null,
        plannedMin: 10,
        verifiedFocusSeconds: 0,
        pausedAccumulatedMs: 0,
        pauseStartedAtMs: t0 + 120_000,
        pausedUntilMs: t0 + 420_000,
        strictMode: false,
        blockedAppIds: ['com.instagram.android'],
        soundscapeId: 'OFF',
        osEnforced: true,
        blockedAttemptCount: 1,
        lastBlockedTimestampMs: null,
        status: 'paused',
      };
      hoisted.nativeMock.stopBlockingSession.mockResolvedValueOnce({
        active: false,
        blockedAttemptCount: 4,
      });
      const rawResumeRes = await resumeFocusSession(nativeShieldService, rawExpiredPaused);
      expect(rawResumeRes.resumed).toBe(false);
      expect(rawResumeRes.reason).toBe('SESSION_ALREADY_EXPIRED');
      expect(hoisted.nativeMock.startBlockingSession).toHaveBeenCalledTimes(1);
      expect(rawResumeRes.state.sessions[0]?.status).toBe('interrupted');
      expect(rawResumeRes.state.sessions[0]?.verifiedFocusSeconds).toBe(120);
      expect(rawResumeRes.state.sessions[0]?.blockedAttemptCount).toBe(4);
      expect(rawResumeRes.state.sessions[0]?.osEnforced).toBe(false);
    });

    it('finalizes expired un-resumed paused session in stopFocusSession("completed") as interrupted with pre-pause focus seconds', async () => {
      vi.useFakeTimers();
      const t0 = new Date('2026-11-20T20:00:00Z').getTime();
      vi.setSystemTime(t0);

      await startFocusSession({ durationMinutes: 10, strictMode: false });

      // Focus 60s then pause for 5m (plannedEndTimestampMs becomes t0 + 15m)
      vi.setSystemTime(t0 + 60_000);
      await pauseFocusSession(5);

      // Never resume; call stopFocusSession('completed') at t0 + 60m
      vi.setSystemTime(t0 + 60 * 60_000);
      hoisted.nativeMock.stopBlockingSession.mockResolvedValueOnce({
        active: false,
        blockedAttemptCount: 3,
      });

      const stopRes = await stopFocusSession('completed');
      expect(stopRes.stopped).toBe(true);
      expect(stopRes.state.activeSession).toBeNull();
      expect(stopRes.finalizedSession?.status).toBe('interrupted');
      expect(stopRes.finalizedSession?.endTimestampMs).toBe(t0 + 60_000);
      expect(stopRes.finalizedSession?.osEnforced).toBe(false);
      expect(stopRes.finalizedSession?.verifiedFocusSeconds).toBe(60);
      expect(stopRes.finalizedSession?.blockedAttemptCount).toBe(3);

      const metrics = computeFocusMetrics(stopRes.state, t0 + 60 * 60_000);
      expect(metrics.completedSessionsTotal).toBe(0);
      expect(metrics.interruptedSessionsTotal).toBe(1);
      expect(metrics.verifiedFocusSecondsTotal).toBe(60);
    });

    it('blocks clearing or shrinking opaque iOS iosSelection during active strictMode session or schedule', async () => {
      vi.useFakeTimers();
      // Friday 2026-11-20 23:00 local time (sleep_hygiene 22:30-07:00 window)
      const activeLocalTime = new Date(2026, 10, 20, 23, 0, 0).getTime();
      vi.setSystemTime(activeLocalTime);

      // 1. Active strictMode=true session with empty selectedAppIds and opaque iosSelection
      const sessionState = createDefaultFocusShieldState(activeLocalTime);
      sessionState.selectedAppIds = [];
      sessionState.iosSelection = {
        selectionToken: 'ios_opaque_token_1',
        selectionCount: 3,
        selectedApps: [],
      };
      await saveFocusShieldState(sessionState, activeLocalTime);
      await startFocusSession({ durationMinutes: 30, strictMode: true, blockedAppIds: [] });

      const clearedDuringSession = await applyAppPickerSelection({
        cancelled: false,
        selectionCount: 0,
        selectedApps: [],
      });
      expect(clearedDuringSession.blockedByStrictMode).toBe(true);
      expect(clearedDuringSession.reason).toBe('STRICT_MODE_ENABLED');
      expect(clearedDuringSession.state.iosSelection).toEqual({
        selectionToken: 'ios_opaque_token_1',
        selectionCount: 3,
        selectedApps: [],
      });

      const shrunkDuringSession = await applyAppPickerSelection({
        cancelled: false,
        selectionCount: 2,
        selectedApps: [],
        selectionToken: 'ios_opaque_token_2',
      });
      expect(shrunkDuringSession.blockedByStrictMode).toBe(true);
      expect(shrunkDuringSession.reason).toBe('STRICT_MODE_ENABLED');

      const tokenClearedDuringSession = await applyAppPickerSelection({
        cancelled: false,
        selectionCount: 3,
        selectedApps: [],
      });
      expect(tokenClearedDuringSession.blockedByStrictMode).toBe(true);
      expect(tokenClearedDuringSession.reason).toBe('STRICT_MODE_ENABLED');

      // Expanding opaque selection is permitted even under strict mode
      const expandedDuringSession = await applyAppPickerSelection({
        cancelled: false,
        selectionCount: 4,
        selectedApps: [],
        selectionToken: 'ios_opaque_token_4',
      });
      expect(expandedDuringSession.blockedByStrictMode).toBeUndefined();
      expect(expandedDuringSession.state.iosSelection.selectionCount).toBe(4);
      expect(expandedDuringSession.state.iosSelection.selectionToken).toBe('ios_opaque_token_4');

      // 2. Active strictMode=true schedule inheriting general selection (no active session)
      const scheduleState = createDefaultFocusShieldState(activeLocalTime);
      scheduleState.selectedAppIds = [];
      scheduleState.iosSelection = {
        selectionToken: 'ios_opaque_token_sched',
        selectionCount: 3,
        selectedApps: [],
      };
      scheduleState.schedules = scheduleState.schedules.map((s) =>
        s.id === 'sleep_hygiene' ? { ...s, enabled: true, strictMode: true, blockedAppIds: [] } : s
      );
      await saveFocusShieldState(scheduleState, activeLocalTime);

      const clearedDuringSchedule = await applyAppPickerSelection({
        cancelled: false,
        selectionCount: 0,
        selectedApps: [],
      });
      expect(clearedDuringSchedule.blockedByStrictMode).toBe(true);
      expect(clearedDuringSchedule.reason).toBe('STRICT_MODE_ENABLED');
      expect(clearedDuringSchedule.state.iosSelection.selectionToken).toBe('ios_opaque_token_sched');
      expect(clearedDuringSchedule.state.iosSelection.selectionCount).toBe(3);

      // Outside schedule window -> clearing succeeds
      vi.setSystemTime(new Date(2026, 10, 21, 8, 0, 0).getTime());
      const clearedOutsideSchedule = await applyAppPickerSelection({
        cancelled: false,
        selectionCount: 0,
        selectedApps: [],
      });
      expect(clearedOutsideSchedule.blockedByStrictMode).toBeUndefined();
      expect(clearedOutsideSchedule.state.iosSelection).toEqual({
        selectionToken: null,
        selectionCount: 0,
        selectedApps: [],
      });
    });

    it('preserves pre-pause verifiedFocusSeconds in computeFocusMetrics on raw un-hydrated expired paused sessions', () => {
      const t0 = new Date('2026-11-20T21:00:00Z').getTime();
      const rawState = createDefaultFocusShieldState(t0);
      rawState.activeSession = {
        sessionId: 'unhydrated_paused_1',
        startTimestampMs: t0,
        plannedEndTimestampMs: t0 + 15 * 60_000,
        endTimestampMs: null,
        plannedMin: 10,
        verifiedFocusSeconds: 0,
        pausedAccumulatedMs: 0,
        pauseStartedAtMs: t0 + 60_000,
        pausedUntilMs: t0 + 6 * 60_000,
        strictMode: false,
        blockedAppIds: ['com.instagram.android'],
        soundscapeId: 'OFF',
        osEnforced: false,
        blockedAttemptCount: 0,
        lastBlockedTimestampMs: null,
        status: 'paused',
      };

      // At 20m and 40m (past plannedEndTimestampMs of 15m), pre-pause 60s must remain 60s
      expect(computeFocusMetrics(rawState, t0 + 20 * 60_000).verifiedFocusSecondsTotal).toBe(60);
      expect(computeFocusMetrics(rawState, t0 + 40 * 60_000).verifiedFocusSecondsTotal).toBe(60);
    });

    it('allows first-time iOS applyAppPickerSelection during an active strict schedule while enforcing non-weakening thereafter', async () => {
      vi.useFakeTimers();
      // Friday 2026-11-20 23:00 local time (sleep_hygiene 22:30-07:00 is active)
      const activeLocalTime = new Date(2026, 10, 20, 23, 0, 0).getTime();
      vi.setSystemTime(activeLocalTime);

      // Default fresh state has Android DEFAULT_SELECTED_APP_IDS and uninitialized iosSelection (0 / null)
      const initial = createDefaultFocusShieldState(activeLocalTime);
      initial.schedules = initial.schedules.map((s) =>
        s.id === 'sleep_hygiene' ? { ...s, enabled: true, strictMode: true, blockedAppIds: [] } : s
      );
      await saveFocusShieldState(initial, activeLocalTime);

      // First-time iOS FamilyActivityPicker selection must NOT be blocked against Android defaults
      const firstIosPick = await applyAppPickerSelection({
        cancelled: false,
        selectionCount: 2,
        selectedApps: [
          { id: 'ios-app-111111111111', label: 'Instagram' },
          { id: 'ios-app-222222222222', label: 'TikTok' },
        ],
        selectionToken: 'tok_ios_first',
      });
      expect(firstIosPick.blockedByStrictMode).toBeUndefined();
      expect(firstIosPick.state.selectedAppIds).toEqual([
        'ios-app-111111111111',
        'ios-app-222222222222',
      ]);
      expect(firstIosPick.state.iosSelection.selectionCount).toBe(2);
      expect(firstIosPick.state.iosSelection.selectionToken).toBe('tok_ios_first');
      expect(hoisted.nativeMock.syncSchedules).toHaveBeenCalledTimes(1);

      // Subsequent weakening of populated iosSelection during active strict schedule MUST be blocked
      const weakenedPick = await applyAppPickerSelection({
        cancelled: false,
        selectionCount: 1,
        selectedApps: [{ id: 'ios-app-111111111111', label: 'Instagram' }],
        selectionToken: 'tok_ios_second',
      });
      expect(weakenedPick.blockedByStrictMode).toBe(true);
      expect(weakenedPick.reason).toBe('STRICT_MODE_ENABLED');
      expect(weakenedPick.state.iosSelection.selectionCount).toBe(2);

      // Expanding populated iosSelection during active strict schedule succeeds
      const expandedPick = await applyAppPickerSelection({
        cancelled: false,
        selectionCount: 3,
        selectedApps: [
          { id: 'ios-app-111111111111', label: 'Instagram' },
          { id: 'ios-app-222222222222', label: 'TikTok' },
          { id: 'ios-app-333333333333', label: 'YouTube' },
        ],
        selectionToken: 'tok_ios_third',
      });
      expect(expandedPick.blockedByStrictMode).toBeUndefined();
      expect(expandedPick.state.iosSelection.selectionCount).toBe(3);
    });

    it('preserves concurrent user mutations (soundscape, schedules) during in-flight reconcileActiveSessionWithNative and avoids resurrecting stopped sessions', async () => {
      vi.useFakeTimers();
      const t0 = new Date('2026-11-20T12:00:00Z').getTime();
      vi.setSystemTime(t0);

      const started = await startFocusSession({
        durationMinutes: 30,
        strictMode: false,
        soundscapeId: 'OFF',
      });
      expect(started.started).toBe(true);

      let resolveBlockingStatus!: (value: BlockingStatusResult) => void;
      hoisted.nativeMock.getBlockingStatus.mockImplementationOnce(
        () =>
          new Promise<BlockingStatusResult>((resolve) => {
            resolveBlockingStatus = resolve;
          })
      );

      // Start background reconcile (now awaiting getBlockingStatus)
      const reconcilePromise = reconcileActiveSessionWithNative();
      await Promise.resolve();

      // Concurrently mutate soundscape and schedules while getBlockingStatus is in-flight
      await patchFocusShieldState((latest) => ({
        ...latest,
        selectedSoundscape: 'BROWN_NOISE',
        activeSession: latest.activeSession
          ? { ...latest.activeSession, soundscapeId: 'BROWN_NOISE' }
          : null,
      }));
      await upsertFocusSchedule({
        id: 'concurrent_block',
        label: 'Concurrent Block',
        startHour: 14,
        startMinute: 0,
        endHour: 15,
        endMinute: 0,
        daysOfWeek: [1, 2, 3, 4, 5],
        enabled: true,
        strictMode: false,
        blockedAppIds: ['com.instagram.android'],
      });

      resolveBlockingStatus({
        active: true,
        osEnforced: true,
        activeSessionId: started.session!.sessionId,
        remainingSeconds: 1700,
        blockedAttemptCount: 4,
      });

      const reconciled = await reconcilePromise;
      expect(reconciled.state.selectedSoundscape).toBe('BROWN_NOISE');
      expect(reconciled.state.activeSession?.soundscapeId).toBe('BROWN_NOISE');
      expect(reconciled.state.activeSession?.blockedAttemptCount).toBe(4);
      expect(reconciled.state.schedules.some((s) => s.id === 'concurrent_block')).toBe(true);

      // Now test stopFocusSession winning over an in-flight reconcile without resurrecting activeSession
      let resolveSecondStatus!: (value: BlockingStatusResult) => void;
      hoisted.nativeMock.getBlockingStatus.mockImplementationOnce(
        () =>
          new Promise<BlockingStatusResult>((resolve) => {
            resolveSecondStatus = resolve;
          })
      );
      const secondReconcile = reconcileActiveSessionWithNative();
      await Promise.resolve();

      const stopped = await stopFocusSession('cancelled');
      expect(stopped.stopped).toBe(true);
      expect(stopped.state.activeSession).toBeNull();

      resolveSecondStatus({
        active: true,
        osEnforced: true,
        blockedAttemptCount: 9,
      });
      const afterStopReconcile = await secondReconcile;
      expect(afterStopReconcile.state.activeSession).toBeNull();
      expect(afterStopReconcile.state.sessions).toHaveLength(1);
    });

    it('Bug 3c: does not resurrect wiped activeSession when clearFocusShieldStorage() runs while getBlockingStatus() is in-flight', async () => {
      vi.useFakeTimers();
      const t0 = new Date('2026-11-20T12:30:00Z').getTime();
      vi.setSystemTime(t0);

      const started = await startFocusSession({
        durationMinutes: 25,
        strictMode: false,
      });
      expect(started.started).toBe(true);
      expect(started.session).not.toBeNull();

      const hydratedBeforeWipe = await hydrateFocusShieldState(t0);
      expect(hydratedBeforeWipe.activeSession?.sessionId).toBe(started.session!.sessionId);

      let resolveStatus!: (value: BlockingStatusResult) => void;
      hoisted.nativeMock.getBlockingStatus.mockImplementationOnce(
        () =>
          new Promise<BlockingStatusResult>((resolve) => {
            resolveStatus = resolve;
          })
      );

      const reconcilePromise = reconcileActiveSessionWithNative(
        nativeShieldService,
        hydratedBeforeWipe
      );
      await Promise.resolve();
      await Promise.resolve();

      await clearFocusShieldStorage();
      expect(localStorage.getItem(FOCUS_SHIELD_STORAGE_KEY)).toBeNull();
      expect(hoisted.prefMap.has(FOCUS_SHIELD_STORAGE_KEY)).toBe(false);

      resolveStatus({
        active: true,
        osEnforced: true,
        activeSessionId: started.session!.sessionId,
        remainingSeconds: 1200,
        blockedAttemptCount: 2,
      });

      const res = await reconcilePromise;
      expect(res.state.activeSession).toBeNull();
      expect(localStorage.getItem(FOCUS_SHIELD_STORAGE_KEY)).toBeNull();
      expect(hoisted.prefMap.has(FOCUS_SHIELD_STORAGE_KEY)).toBe(false);
    });

    function stubDexieClearForWipe(): void {
      vi.spyOn(db.userProfile, 'clear').mockResolvedValue(undefined);
      vi.spyOn(db.assessmentSessions, 'clear').mockResolvedValue(undefined);
      vi.spyOn(db.rawTrials, 'clear').mockResolvedValue(undefined);
      vi.spyOn(db.telemetryLogs, 'clear').mockResolvedValue(undefined);
      vi.spyOn(db.protocolDays, 'clear').mockResolvedValue(undefined);
      vi.spyOn(db.exerciseSessions, 'clear').mockResolvedValue(undefined);
      vi.spyOn(db.entitlementCache, 'clear').mockResolvedValue(undefined);
      vi.spyOn(db, 'transaction').mockImplementation(((...args: unknown[]) => {
        const scope = args[args.length - 1] as () => Promise<unknown>;
        return Promise.resolve(scope());
      }) as unknown as typeof db.transaction);
    }

    it('Bug 3c (1A): production wipeAllUserData() mid-flight during reconcileActiveSessionWithNative() does not resurrect activeSession', async () => {
      vi.useFakeTimers();
      const t0 = new Date('2026-11-20T12:40:00Z').getTime();
      vi.setSystemTime(t0);
      stubDexieClearForWipe();

      const started = await startFocusSession({
        durationMinutes: 25,
        strictMode: false,
      });
      expect(started.started).toBe(true);
      expect(started.session).not.toBeNull();

      let resolveStatus!: (value: BlockingStatusResult) => void;
      hoisted.nativeMock.getBlockingStatus.mockImplementationOnce(
        () =>
          new Promise<BlockingStatusResult>((resolve) => {
            resolveStatus = resolve;
          })
      );

      const reconcilePromise = reconcileActiveSessionWithNative();
      for (let i = 0; i < 10 && !resolveStatus; i += 1) {
        await Promise.resolve();
      }
      expect(typeof resolveStatus).toBe('function');

      await wipeAllUserData();
      expect(localStorage.getItem(FOCUS_SHIELD_STORAGE_KEY)).toBeNull();
      expect(hoisted.prefMap.has(FOCUS_SHIELD_STORAGE_KEY)).toBe(false);

      resolveStatus({
        active: true,
        osEnforced: true,
        activeSessionId: started.session!.sessionId,
        remainingSeconds: 1200,
        blockedAttemptCount: 3,
      });

      const res = await reconcilePromise;
      expect(res.state.activeSession).toBeNull();
      expect(res.state.sessions).toEqual([]);
      expect(localStorage.getItem(FOCUS_SHIELD_STORAGE_KEY)).toBeNull();
      expect(hoisted.prefMap.has(FOCUS_SHIELD_STORAGE_KEY)).toBe(false);
    });

    it('Bug 3c (1B): external storage clear bypassing clearFocusShieldStorage() mid-flight during reconcileActiveSessionWithNative() does not resurrect activeSession', async () => {
      vi.useFakeTimers();
      const t0 = new Date('2026-11-20T12:45:00Z').getTime();
      vi.setSystemTime(t0);

      const started = await startFocusSession({
        durationMinutes: 25,
        strictMode: false,
      });
      expect(started.started).toBe(true);
      expect(started.session).not.toBeNull();

      let resolveStatus!: (value: BlockingStatusResult) => void;
      hoisted.nativeMock.getBlockingStatus.mockImplementationOnce(
        () =>
          new Promise<BlockingStatusResult>((resolve) => {
            resolveStatus = resolve;
          })
      );

      const reconcilePromise = reconcileActiveSessionWithNative();
      for (let i = 0; i < 10 && !resolveStatus; i += 1) {
        await Promise.resolve();
      }
      expect(typeof resolveStatus).toBe('function');

      // External wipe bypassing clearFocusShieldStorage() (storageRevision unchanged)
      localStorage.removeItem(FOCUS_SHIELD_STORAGE_KEY);
      hoisted.prefMap.delete(FOCUS_SHIELD_STORAGE_KEY);

      resolveStatus({
        active: true,
        osEnforced: true,
        activeSessionId: started.session!.sessionId,
        remainingSeconds: 1200,
        blockedAttemptCount: 5,
      });

      const res = await reconcilePromise;
      expect(res.state.activeSession).toBeNull();
      expect(localStorage.getItem(FOCUS_SHIELD_STORAGE_KEY)).toBeNull();
      expect(hoisted.prefMap.has(FOCUS_SHIELD_STORAGE_KEY)).toBe(false);
    });

    it('Bug 3c (1C): clearFocusShieldStorage() and same-ms stopFocusSession() between hydrateFocusShieldState() and reconcileActiveSessionWithNative(shield, hydrated) do not resurrect activeSession', async () => {
      vi.useFakeTimers();
      const t0 = new Date('2026-11-20T12:50:00Z').getTime();
      vi.setSystemTime(t0);

      // Sub-case 1: clearFocusShieldStorage() between hydrate and reconcile
      await startFocusSession({
        durationMinutes: 25,
        strictMode: false,
      });
      const hydratedBeforeWipe = await hydrateFocusShieldState(t0);
      expect(hydratedBeforeWipe.activeSession).not.toBeNull();

      await clearFocusShieldStorage();
      const afterWipeReconcile = await reconcileActiveSessionWithNative(
        nativeShieldService,
        hydratedBeforeWipe
      );
      expect(afterWipeReconcile.state.activeSession).toBeNull();
      expect(localStorage.getItem(FOCUS_SHIELD_STORAGE_KEY)).toBeNull();
      expect(hoisted.prefMap.has(FOCUS_SHIELD_STORAGE_KEY)).toBe(false);

      // Sub-case 2: same-ms stopFocusSession('cancelled') between hydrate and reconcile
      const started2 = await startFocusSession({
        durationMinutes: 25,
        strictMode: false,
      });
      expect(started2.started).toBe(true);
      const hydratedBeforeStop = await hydrateFocusShieldState(t0);
      expect(hydratedBeforeStop.activeSession?.sessionId).toBe(started2.session!.sessionId);

      const stopped = await stopFocusSession('cancelled');
      expect(stopped.stopped).toBe(true);
      expect(stopped.state.activeSession).toBeNull();

      const afterStopReconcile = await reconcileActiveSessionWithNative(
        nativeShieldService,
        hydratedBeforeStop
      );
      expect(afterStopReconcile.state.activeSession).toBeNull();
      expect(afterStopReconcile.state.sessions).toHaveLength(1);
      expect(afterStopReconcile.state.sessions[0]?.sessionId).toBe(started2.session!.sessionId);
      expect(afterStopReconcile.state.sessions[0]?.status).toBe('cancelled');

      const persistedLocal = JSON.parse(localStorage.getItem(FOCUS_SHIELD_STORAGE_KEY)!) as {
        activeSession: unknown;
        sessions: Array<{ sessionId: string; status: string }>;
      };
      expect(persistedLocal.activeSession).toBeNull();
      expect(persistedLocal.sessions).toHaveLength(1);
      expect(
        JSON.parse(hoisted.prefMap.get(FOCUS_SHIELD_STORAGE_KEY)!).activeSession
      ).toBeNull();
    });

    it('Probe 2b: external clear + same-ms startFocusSession() with constant Math.random does not collide or merge pre-wipe nativeStatus', async () => {
      vi.useFakeTimers();
      const t0 = new Date('2026-11-20T12:55:00Z').getTime();
      vi.setSystemTime(t0);

      const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.123456);
      try {
        const started = await startFocusSession({
          durationMinutes: 25,
          strictMode: false,
        });
        expect(started.started).toBe(true);
        expect(started.session).not.toBeNull();

        let resolveStatus!: (value: BlockingStatusResult) => void;
        hoisted.nativeMock.getBlockingStatus.mockImplementationOnce(
          () =>
            new Promise<BlockingStatusResult>((resolve) => {
              resolveStatus = resolve;
            })
        );

        const reconcilePromise = reconcileActiveSessionWithNative();
        for (let i = 0; i < 10 && !resolveStatus; i += 1) {
          await Promise.resolve();
        }
        expect(typeof resolveStatus).toBe('function');

        // External storage clear bypassing clearFocusShieldStorage()
        localStorage.removeItem(FOCUS_SHIELD_STORAGE_KEY);
        hoisted.prefMap.delete(FOCUS_SHIELD_STORAGE_KEY);

        // Immediate same-ms restart when native returns osEnforced=false
        hoisted.nativeMock.startBlockingSession.mockResolvedValueOnce({
          active: false,
          osEnforced: false,
          reason: 'WEB_LOCAL_TIMER_ONLY',
        });
        const restarted = await startFocusSession({
          durationMinutes: 25,
          strictMode: false,
        });
        expect(restarted.started).toBe(true);
        expect(restarted.session).not.toBeNull();
        expect(restarted.session!.sessionId).not.toBe(started.session!.sessionId);
        expect(restarted.session!.osEnforced).toBe(false);

        // Pre-wipe nativeStatus resolves late with osEnforced: true and blockedAttemptCount: 99
        resolveStatus({
          active: true,
          osEnforced: true,
          activeSessionId: started.session!.sessionId,
          remainingSeconds: 1200,
          blockedAttemptCount: 99,
        });

        const res = await reconcilePromise;
        expect(res.state.activeSession).not.toBeNull();
        expect(res.state.activeSession!.sessionId).toBe(restarted.session!.sessionId);
        expect(res.state.activeSession!.osEnforced).toBe(false);
        expect(res.state.activeSession!.blockedAttemptCount).toBe(0);

        // Also verify timestamp guard blocks merge even if an external replacement shares sessionId
        const replaced = JSON.parse(localStorage.getItem(FOCUS_SHIELD_STORAGE_KEY)!) as {
          activeSession: {
            sessionId: string;
            startTimestampMs: number;
            plannedEndTimestampMs: number;
            osEnforced: boolean;
            blockedAttemptCount: number;
          };
          updatedAtMs: number;
        };
        let resolveStatus2!: (value: BlockingStatusResult) => void;
        hoisted.nativeMock.getBlockingStatus.mockImplementationOnce(
          () =>
            new Promise<BlockingStatusResult>((resolve) => {
              resolveStatus2 = resolve;
            })
        );
        const reconcilePromise2 = reconcileActiveSessionWithNative();
        for (let i = 0; i < 10 && !resolveStatus2; i += 1) {
          await Promise.resolve();
        }
        replaced.activeSession.plannedEndTimestampMs += 600_000;
        replaced.updatedAtMs = t0 + 1;
        localStorage.setItem(FOCUS_SHIELD_STORAGE_KEY, JSON.stringify(replaced));
        hoisted.prefMap.set(FOCUS_SHIELD_STORAGE_KEY, JSON.stringify(replaced));

        resolveStatus2({
          active: true,
          osEnforced: true,
          activeSessionId: replaced.activeSession.sessionId,
          remainingSeconds: 1200,
          blockedAttemptCount: 77,
        });
        const res2 = await reconcilePromise2;
        expect(res2.state.activeSession!.osEnforced).toBe(false);
        expect(res2.state.activeSession!.blockedAttemptCount).toBe(0);
      } finally {
        randomSpy.mockRestore();
      }
    });
  });
});
