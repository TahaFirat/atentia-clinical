import type {
  ShieldCapabilities,
  ShieldPermissionType,
  ShieldPlatform,
  ShieldReadinessAssessment,
} from '../services/nativeShieldService';
import type { FocusSessionRecord } from './focusTypes';

export interface FocusSessionDisplayState {
  mode: 'idle' | 'active' | 'paused';
  remainingFocusSeconds: number;
  pauseRemainingSeconds: number;
  isPauseExpired: boolean;
  isSessionExpired: boolean;
  isStrictLocked: boolean;
  osEnforced: boolean;
  blockedAttemptCount: number;
}

/**
 * Pure display state derivation for an active/paused Focus Shield session.
 *
 * IMPORTANT (M1C invariant): `reconcileActiveSessionWithNative()` can propagate
 * `osEnforced === true` during a paused session when an overlapping native schedule
 * is active. Therefore, paused vs. active UI MUST branch strictly on
 * `activeSession.status === 'paused'` and NEVER on `!activeSession.osEnforced`.
 */
export function deriveFocusSessionDisplayState(
  activeSession: FocusSessionRecord | null,
  nowMs: number
): FocusSessionDisplayState {
  if (!activeSession) {
    return {
      mode: 'idle',
      remainingFocusSeconds: 0,
      pauseRemainingSeconds: 0,
      isPauseExpired: false,
      isSessionExpired: false,
      isStrictLocked: false,
      osEnforced: false,
      blockedAttemptCount: 0,
    };
  }

  const isPaused = activeSession.status === 'paused';
  const remainingFocusSeconds = Math.max(
    0,
    Math.ceil((activeSession.plannedEndTimestampMs - nowMs) / 1000)
  );
  const pauseRemainingSeconds =
    isPaused && activeSession.pausedUntilMs !== null
      ? Math.max(0, Math.ceil((activeSession.pausedUntilMs - nowMs) / 1000))
      : 0;

  const isPauseExpired =
    isPaused &&
    activeSession.pausedUntilMs !== null &&
    nowMs >= activeSession.pausedUntilMs;

  const isSessionExpired =
    activeSession.status === 'active' &&
    nowMs >= activeSession.plannedEndTimestampMs;

  return {
    mode: isPaused ? 'paused' : 'active',
    remainingFocusSeconds,
    pauseRemainingSeconds,
    isPauseExpired,
    isSessionExpired,
    isStrictLocked: Boolean(activeSession.strictMode),
    osEnforced: Boolean(activeSession.osEnforced),
    blockedAttemptCount: Math.max(0, activeSession.blockedAttemptCount),
  };
}

export interface PlatformOnboardingState {
  platform: ShieldPlatform;
  canEnforceOsBlock: boolean;
  showEntitlementPendingBanner: boolean;
  entitlementId: string;
  teamId: string;
  showIosAuthCta: boolean;
  iosAuthDenied: boolean;
  showIosAppPicker: boolean;
  showAndroidPermissionCards: boolean;
  missingAndroidPermissions: ShieldPermissionType[];
  showWebNotice: boolean;
  webFallbackReason: string;
}

export function evaluatePlatformOnboardingState(
  caps: ShieldCapabilities,
  readiness: ShieldReadinessAssessment
): PlatformOnboardingState {
  const isIos = caps.platform === 'ios';
  const isAndroid = caps.platform === 'android';
  const isWeb = caps.platform === 'web';

  const showEntitlementPendingBanner = isIos && readiness.entitlementPending;
  const showIosAuthCta =
    isIos &&
    !showEntitlementPendingBanner &&
    (caps.authorizationStatus === 'not_determined' || readiness.userDenied);

  return {
    platform: caps.platform,
    canEnforceOsBlock: readiness.canEnforceOsBlock,
    showEntitlementPendingBanner,
    entitlementId: 'com.apple.developer.family-controls',
    teamId: 'U3YT2CXH58',
    showIosAuthCta,
    iosAuthDenied: isIos && readiness.userDenied,
    showIosAppPicker: isIos && !showEntitlementPendingBanner && readiness.canEnforceOsBlock,
    showAndroidPermissionCards: isAndroid && readiness.missingPermissions.length > 0,
    missingAndroidPermissions: isAndroid ? [...readiness.missingPermissions] : [],
    showWebNotice: isWeb,
    webFallbackReason: 'WEB_LOCAL_TIMER_ONLY',
  };
}

export function formatShieldFallbackReason(reason: string, locale: 'tr' | 'en'): string {
  const isTr = locale === 'tr';
  switch (reason) {
    case 'WEB_LOCAL_TIMER_ONLY':
      return isTr
        ? 'Web yerel odak sayacı aktif. İşletim sistemi düzeyinde engelleme iOS/Android uygulamasında çalışır.'
        : 'Web local timer active. OS-level app blocking requires the iOS or Android app.';
    case 'entitlement_pending':
      return isTr
        ? 'Apple Family Controls dağıtım yetkisi onay bekliyor. Oturum yerel klinik zamanlayıcı olarak başlatıldı.'
        : 'Apple Family Controls entitlement is pending approval. Session started as a local clinical timer.';
    case 'SIMULATOR_UNSUPPORTED':
      return isTr
        ? 'iOS Simülatöründe Screen Time engellemesi desteklenmiyor. Oturum yerel zamanlayıcı olarak çalışıyor.'
        : 'Screen Time app blocking is unsupported on the iOS Simulator. Running as a local focus timer.';
    case 'NO_APPS_SELECTED':
    case 'no_blocked_apps':
      return isTr
        ? 'Engellenecek uygulama seçilmediği için oturum yerel zamanlayıcı modunda başlatıldı.'
        : 'No blocked apps selected; session started in local timer mode.';
    case 'usage_stats_required':
      return isTr
        ? 'Android Kullanım Erişimi (Usage Access) izni eksik. Oturum yerel zamanlayıcı olarak çalışıyor.'
        : 'Android Usage Access permission is required for OS blocking. Running as a local timer.';
    case 'overlay_permission_required':
      return isTr
        ? 'Diğer Uygulamaların Üzerinde Göster izni eksik. Oturum yerel zamanlayıcı olarak çalışıyor.'
        : 'Display Over Other Apps permission is required for OS blocking. Running as a local timer.';
    case 'AUTHORIZATION_REQUIRED':
      return isTr
        ? 'Ekran Süresi yetkilendirmesi gerekli. Oturum yerel zamanlayıcı olarak başlatıldı.'
        : 'Screen Time authorization is required for OS blocking. Session started as a local timer.';
    case 'IOS_VERSION_UNSUPPORTED':
      return isTr
        ? 'OS düzeyinde uygulama engelleme için iOS 16 veya üzeri gereklidir. Yerel zamanlayıcı aktif.'
        : 'OS-level app blocking requires iOS 16 or later. Local timer active.';
    case 'INVALID_SESSION_WINDOW':
    case 'INVALID_SESSION_ID':
      return isTr
        ? 'Geçersiz oturum süresi penceresi nedeniyle OS kalkanı başlatılamadı.'
        : 'Could not start OS shield due to an invalid session duration window.';
    case 'NATIVE_SHIELD_UNAVAILABLE':
      return isTr
        ? 'Yerel OS kalkan köprüsüne ulaşılamadı. Oturum yerel zamanlayıcı olarak başlatıldı.'
        : 'Native OS shield bridge unavailable. Session started as a local focus timer.';
    default:
      return reason;
  }
}

export const FOCUS_COMPLETION_NOTIFICATION_ID = 601;

export interface FocusNotificationAdapter {
  isNativePlatform(): boolean;
  requestPermissions(): Promise<{ display: string }>;
  cancel(options: { notifications: Array<{ id: number }> }): Promise<unknown>;
  schedule(options: {
    notifications: Array<{
      id: number;
      title: string;
      body: string;
      schedule: { at: Date; repeats: boolean; allowWhileIdle: boolean };
    }>;
  }): Promise<unknown>;
}

export class FocusNotificationCoordinator {
  private epoch = 0;
  private readonly adapter: FocusNotificationAdapter;

  public constructor(adapter: FocusNotificationAdapter) {
    this.adapter = adapter;
  }

  public getEpoch(): number {
    return this.epoch;
  }

  public invalidate(): number {
    this.epoch += 1;
    return this.epoch;
  }

  public async scheduleCompletionAlert(
    remainingSeconds: number,
    locale: 'tr' | 'en',
    isMounted: () => boolean = () => true
  ): Promise<boolean> {
    if (!this.adapter.isNativePlatform() || remainingSeconds <= 0) {
      return false;
    }

    const myEpoch = ++this.epoch;
    if (!isMounted() || myEpoch !== this.epoch) {
      return false;
    }

    try {
      const perm = await this.adapter.requestPermissions();
      if (!isMounted() || myEpoch !== this.epoch || perm.display !== 'granted') {
        return false;
      }

      await this.adapter
        .cancel({
          notifications: [{ id: FOCUS_COMPLETION_NOTIFICATION_ID }],
        })
        .catch(() => undefined);

      if (!isMounted() || myEpoch !== this.epoch) {
        return false;
      }

      await this.adapter.schedule({
        notifications: [
          {
            id: FOCUS_COMPLETION_NOTIFICATION_ID,
            title:
              locale === 'tr'
                ? 'Atentia Odak Kalkanı Tamamlandı'
                : 'Atentia Focus Shield Complete',
            body:
              locale === 'tr'
                ? 'Planlanan odak oturumun başarıyla tamamlandı ve süren kaydedildi.'
                : 'Your planned focus session is complete and your verified duration has been logged.',
            schedule: {
              at: new Date(Date.now() + remainingSeconds * 1000),
              repeats: false,
              allowWhileIdle: false,
            },
          },
        ],
      });
      return true;
    } catch {
      return false;
    }
  }

  public async cancelCompletionAlert(): Promise<void> {
    this.epoch += 1;
    if (!this.adapter.isNativePlatform()) {
      return;
    }
    try {
      await this.adapter.cancel({
        notifications: [{ id: FOCUS_COMPLETION_NOTIFICATION_ID }],
      });
    } catch {
      // Ignore
    }
  }
}

export function createFocusNotificationCoordinator(
  adapter: FocusNotificationAdapter
): FocusNotificationCoordinator {
  return new FocusNotificationCoordinator(adapter);
}
