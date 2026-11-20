import { describe, expect, it, vi } from 'vitest';
import {
  FOCUS_COMPLETION_NOTIFICATION_ID,
  createFocusNotificationCoordinator,
  deriveFocusSessionDisplayState,
  evaluatePlatformOnboardingState,
  formatShieldFallbackReason,
  type FocusNotificationAdapter,
} from '../focusHubLogic';
import { computeFocusMetrics, createDefaultFocusShieldState } from '../focusShieldStore';
import { evaluateShieldReadiness, type ShieldCapabilities } from '../../services/nativeShieldService';
import type { FocusSessionRecord } from '../focusTypes';

function makeSession(overrides: Partial<FocusSessionRecord> = {}): FocusSessionRecord {
  return {
    sessionId: 'sess-1',
    startTimestampMs: 1_700_000_000_000,
    plannedEndTimestampMs: 1_700_000_000_000 + 25 * 60_000,
    endTimestampMs: null,
    plannedMin: 25,
    verifiedFocusSeconds: 0,
    pausedAccumulatedMs: 0,
    pauseStartedAtMs: null,
    pausedUntilMs: null,
    strictMode: false,
    blockedAppIds: ['com.instagram.android'],
    soundscapeId: 'OFF',
    osEnforced: true,
    blockedAttemptCount: 2,
    lastBlockedTimestampMs: null,
    status: 'active',
    ...overrides,
  };
}

describe('FocusShieldHub Pure UI Logic (F8)', () => {
  it('derives idle display state when activeSession is null', () => {
    const state = deriveFocusSessionDisplayState(null, 1_700_000_000_000);
    expect(state.mode).toBe('idle');
    expect(state.remainingFocusSeconds).toBe(0);
    expect(state.pauseRemainingSeconds).toBe(0);
  });

  it('keys paused UI strictly on activeSession.status even when osEnforced is true (M1C invariant)', () => {
    const t0 = 1_700_000_000_000;
    const pausedWithScheduleOverlap = makeSession({
      status: 'paused',
      osEnforced: true,
      pauseStartedAtMs: t0 + 600_000,
      pausedUntilMs: t0 + 900_000,
      plannedEndTimestampMs: t0 + 28 * 60_000,
      blockedAttemptCount: 4,
    });

    const display = deriveFocusSessionDisplayState(pausedWithScheduleOverlap, t0 + 660_000);
    expect(display.mode).toBe('paused');
    expect(display.pauseRemainingSeconds).toBe(240);
    expect(display.isPauseExpired).toBe(false);
    expect(display.osEnforced).toBe(true);
    expect(display.blockedAttemptCount).toBe(4);

    const expiredPause = deriveFocusSessionDisplayState(pausedWithScheduleOverlap, t0 + 905_000);
    expect(expiredPause.mode).toBe('paused');
    expect(expiredPause.pauseRemainingSeconds).toBe(0);
    expect(expiredPause.isPauseExpired).toBe(true);
  });

  it('derives active session countdown and strict lock flag accurately', () => {
    const t0 = 1_700_000_000_000;
    const active = makeSession({
      status: 'active',
      strictMode: true,
      plannedEndTimestampMs: t0 + 120_000,
    });

    const mid = deriveFocusSessionDisplayState(active, t0 + 30_000);
    expect(mid.mode).toBe('active');
    expect(mid.remainingFocusSeconds).toBe(90);
    expect(mid.isSessionExpired).toBe(false);
    expect(mid.isStrictLocked).toBe(true);

    const done = deriveFocusSessionDisplayState(active, t0 + 125_000);
    expect(done.remainingFocusSeconds).toBe(0);
    expect(done.isSessionExpired).toBe(true);
  });

  it('evaluates iOS entitlement_pending, authorization, and approved picker states', () => {
    const pendingCaps: ShieldCapabilities = {
      platform: 'ios',
      familyControlsSupported: true,
      familyControlsEntitlementStatus: 'entitlement_pending',
      authorizationStatus: 'entitlement_pending',
      notificationsGranted: true,
      detailMessage: 'Pending Apple distribution approval',
    };
    const pendingState = evaluatePlatformOnboardingState(
      pendingCaps,
      evaluateShieldReadiness(pendingCaps)
    );
    expect(pendingState.showEntitlementPendingBanner).toBe(true);
    expect(pendingState.teamId).toBe('U3YT2CXH58');
    expect(pendingState.entitlementId).toBe('com.apple.developer.family-controls');
    expect(pendingState.canEnforceOsBlock).toBe(false);
    expect(pendingState.showIosAuthCta).toBe(false);

    const deniedCaps: ShieldCapabilities = {
      platform: 'ios',
      familyControlsSupported: true,
      familyControlsEntitlementStatus: 'approved',
      authorizationStatus: 'denied',
      notificationsGranted: true,
      detailMessage: 'Denied',
    };
    const deniedState = evaluatePlatformOnboardingState(
      deniedCaps,
      evaluateShieldReadiness(deniedCaps)
    );
    expect(deniedState.showIosAuthCta).toBe(true);
    expect(deniedState.iosAuthDenied).toBe(true);
    expect(deniedState.showIosAppPicker).toBe(false);

    const approvedCaps: ShieldCapabilities = {
      platform: 'ios',
      familyControlsSupported: true,
      familyControlsEntitlementStatus: 'approved',
      authorizationStatus: 'approved',
      notificationsGranted: true,
      detailMessage: 'Approved',
    };
    const approvedState = evaluatePlatformOnboardingState(
      approvedCaps,
      evaluateShieldReadiness(approvedCaps)
    );
    expect(approvedState.canEnforceOsBlock).toBe(true);
    expect(approvedState.showIosAppPicker).toBe(true);
    expect(approvedState.showIosAuthCta).toBe(false);
  });

  it('evaluates Android permission onboarding cards and Web fallback notice', () => {
    const androidCaps: ShieldCapabilities = {
      platform: 'android',
      familyControlsSupported: false,
      familyControlsEntitlementStatus: 'unsupported',
      authorizationStatus: 'not_determined',
      usageStatsGranted: false,
      overlayGranted: false,
      notificationsGranted: false,
      detailMessage: 'Permissions missing',
    };
    const androidState = evaluatePlatformOnboardingState(
      androidCaps,
      evaluateShieldReadiness(androidCaps)
    );
    expect(androidState.showAndroidPermissionCards).toBe(true);
    expect(androidState.missingAndroidPermissions).toEqual([
      'usage_stats',
      'overlay',
      'notifications',
    ]);
    expect(androidState.canEnforceOsBlock).toBe(false);

    const webCaps: ShieldCapabilities = {
      platform: 'web',
      familyControlsSupported: false,
      familyControlsEntitlementStatus: 'unsupported',
      authorizationStatus: 'unsupported',
      notificationsGranted: false,
      detailMessage: 'Web fallback',
    };
    const webState = evaluatePlatformOnboardingState(
      webCaps,
      evaluateShieldReadiness(webCaps)
    );
    expect(webState.showWebNotice).toBe(true);
    expect(webState.webFallbackReason).toBe('WEB_LOCAL_TIMER_ONLY');
    expect(webState.canEnforceOsBlock).toBe(false);
  });

  it('computes 7-day rolling focus metrics and null completion rate when empty', () => {
    const baseNow = new Date('2026-11-20T12:00:00Z').getTime();
    const emptyState = createDefaultFocusShieldState(baseNow);
    const emptyMetrics = computeFocusMetrics(emptyState, baseNow);
    expect(emptyMetrics.completionRatePercent).toBeNull();
    expect(emptyMetrics.verifiedFocusSecondsToday).toBe(0);

    const withSessions = {
      ...emptyState,
      sessions: [
        makeSession({
          sessionId: 'today-completed',
          startTimestampMs: baseNow - 3600_000,
          endTimestampMs: baseNow - 1800_000,
          verifiedFocusSeconds: 1500,
          blockedAttemptCount: 3,
          status: 'completed',
        }),
        makeSession({
          sessionId: 'day5-completed',
          startTimestampMs: baseNow - 5 * 86_400_000,
          endTimestampMs: baseNow - 5 * 86_400_000 + 1200_000,
          verifiedFocusSeconds: 1200,
          blockedAttemptCount: 1,
          status: 'completed',
        }),
        makeSession({
          sessionId: 'day10-old',
          startTimestampMs: baseNow - 10 * 86_400_000,
          endTimestampMs: baseNow - 10 * 86_400_000 + 900_000,
          verifiedFocusSeconds: 900,
          blockedAttemptCount: 2,
          status: 'cancelled',
        }),
      ],
    };

    const metrics = computeFocusMetrics(withSessions, baseNow);
    expect(metrics.verifiedFocusSecondsToday).toBe(1500);
    expect(metrics.verifiedFocusSeconds7d).toBe(2700);
    expect(metrics.verifiedFocusSecondsTotal).toBe(3600);
    expect(metrics.blockedAttemptsToday).toBe(3);
    expect(metrics.blockedAttemptsTotal).toBe(6);
    expect(metrics.completionRatePercent).toBe(67);
  });

  it('maps all shield fallbackReason codes to localized EN/TR clinical messages', () => {
    const knownCodes = [
      'WEB_LOCAL_TIMER_ONLY',
      'entitlement_pending',
      'SIMULATOR_UNSUPPORTED',
      'NO_APPS_SELECTED',
      'no_blocked_apps',
      'usage_stats_required',
      'overlay_permission_required',
      'AUTHORIZATION_REQUIRED',
      'IOS_VERSION_UNSUPPORTED',
      'INVALID_SESSION_WINDOW',
      'INVALID_SESSION_ID',
      'NATIVE_SHIELD_UNAVAILABLE',
    ];

    for (const code of knownCodes) {
      const en = formatShieldFallbackReason(code, 'en');
      const tr = formatShieldFallbackReason(code, 'tr');
      expect(en).not.toBe(code);
      expect(tr).not.toBe(code);
      expect(en.length).toBeGreaterThan(15);
      expect(tr.length).toBeGreaterThan(15);
    }

    expect(formatShieldFallbackReason('CUSTOM_UNKNOWN_CODE', 'en')).toBe('CUSTOM_UNKNOWN_CODE');
  });

  it('guards LocalNotifications (601) schedule against cancel/pause/stop and unmount races via monotonic epoch', async () => {
    let resolvePerms!: (val: { display: string }) => void;
    const cancelSpy = vi.fn(async () => undefined);
    const scheduleSpy = vi.fn(async () => undefined);
    const requestPermsSpy = vi.fn(
      () =>
        new Promise<{ display: string }>((resolve) => {
          resolvePerms = resolve;
        })
    );

    const adapter: FocusNotificationAdapter = {
      isNativePlatform: () => true,
      requestPermissions: requestPermsSpy,
      cancel: cancelSpy,
      schedule: scheduleSpy,
    };

    const coordinator = createFocusNotificationCoordinator(adapter);

    // 1. Race with cancelCompletionAlert (pause/stop) while requestPermissions is pending
    const pendingSchedule = coordinator.scheduleCompletionAlert(1500, 'en', () => true);
    expect(requestPermsSpy).toHaveBeenCalledTimes(1);

    await coordinator.cancelCompletionAlert();
    expect(cancelSpy).toHaveBeenCalledWith({
      notifications: [{ id: FOCUS_COMPLETION_NOTIFICATION_ID }],
    });

    resolvePerms({ display: 'granted' });
    const scheduledAfterCancel = await pendingSchedule;
    expect(scheduledAfterCancel).toBe(false);
    expect(scheduleSpy).not.toHaveBeenCalled();

    // 2. Race with unmount while requestPermissions is pending
    let mounted = true;
    const pendingUnmountSchedule = coordinator.scheduleCompletionAlert(1500, 'tr', () => mounted);
    mounted = false;
    coordinator.invalidate();
    resolvePerms({ display: 'granted' });
    const scheduledAfterUnmount = await pendingUnmountSchedule;
    expect(scheduledAfterUnmount).toBe(false);
    expect(scheduleSpy).not.toHaveBeenCalled();

    // 3. Uninterrupted schedule succeeds and targets notification id 601
    mounted = true;
    const okPromise = coordinator.scheduleCompletionAlert(900, 'en', () => mounted);
    resolvePerms({ display: 'granted' });
    const scheduledOk = await okPromise;
    expect(scheduledOk).toBe(true);
    expect(scheduleSpy).toHaveBeenCalledTimes(1);
    expect(scheduleSpy).toHaveBeenCalledWith({
      notifications: [
        expect.objectContaining({
          id: FOCUS_COMPLETION_NOTIFICATION_ID,
        }),
      ],
    });
  });
});
