import { Capacitor, registerPlugin } from '@capacitor/core';

export type ShieldPlatform = 'ios' | 'android' | 'web';

export type FamilyControlsEntitlementStatus =
  | 'approved'
  | 'entitlement_pending'
  | 'denied'
  | 'not_determined'
  | 'unsupported';

export type ShieldAuthorizationStatus =
  | 'approved'
  | 'denied'
  | 'not_determined'
  | 'entitlement_pending'
  | 'unsupported';

export type ShieldPermissionType =
  | 'usage_stats'
  | 'overlay'
  | 'accessibility'
  | 'notifications'
  | 'app_settings';

export interface ShieldCapabilities {
  platform: ShieldPlatform;
  familyControlsSupported: boolean;
  familyControlsEntitlementStatus: FamilyControlsEntitlementStatus;
  authorizationStatus: ShieldAuthorizationStatus;
  usageStatsGranted?: boolean;
  overlayGranted?: boolean;
  accessibilityEnabled?: boolean;
  notificationsGranted: boolean;
  detailMessage: string;
}

export interface ShieldAuthorizationResult {
  granted: boolean;
  status: string;
  detailMessage?: string;
}

export interface ShieldSelectedApp {
  id: string;
  label: string;
  category?: string;
}

export interface AppPickerResult {
  cancelled: boolean;
  selectionCount: number;
  selectedApps: ShieldSelectedApp[];
  selectionToken?: string;
}

export interface InstalledAppInfo {
  id: string;
  label: string;
  isRecommendedDistractor?: boolean;
}

export interface StartBlockingSessionOptions {
  sessionId: string;
  durationMinutes: number;
  endTimestampMs: number;
  strictMode: boolean;
  blockedAppIds: string[];
  label?: string;
}

export interface StartBlockingSessionResult {
  active: boolean;
  osEnforced: boolean;
  reason?: string;
}

export interface StopBlockingSessionResult {
  active: boolean;
  blockedAttemptCount?: number;
}

export interface NativeSchedulePayload {
  id: string;
  label: string;
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
  /** 0 = Sunday .. 6 = Saturday */
  daysOfWeek: number[];
  enabled: boolean;
  strictMode: boolean;
  blockedAppIds: string[];
}

export interface SyncSchedulesResult {
  synced: boolean;
  osScheduledCount: number;
}

export interface BlockingStatusResult {
  active: boolean;
  osEnforced: boolean;
  activeSessionId?: string;
  remainingSeconds?: number;
  blockedAttemptCount: number;
  lastBlockedTimestampMs?: number;
}

export interface AtentiaShieldPlugin {
  getCapabilities(): Promise<ShieldCapabilities>;
  requestAuthorization(): Promise<ShieldAuthorizationResult>;
  openPermissionSettings(options: { permission: ShieldPermissionType }): Promise<{ opened: boolean }>;
  presentAppPicker(options?: { selectedIds?: string[] }): Promise<AppPickerResult>;
  getInstalledApps(): Promise<{ apps: InstalledAppInfo[] }>;
  startBlockingSession(options: StartBlockingSessionOptions): Promise<StartBlockingSessionResult>;
  stopBlockingSession(options?: { sessionId?: string }): Promise<StopBlockingSessionResult>;
  syncSchedules(options: { schedules: NativeSchedulePayload[] }): Promise<SyncSchedulesResult>;
  getBlockingStatus(): Promise<BlockingStatusResult>;
}

export interface ShieldReadinessAssessment {
  canEnforceOsBlock: boolean;
  missingPermissions: ShieldPermissionType[];
  entitlementPending: boolean;
  userDenied: boolean;
  status: ShieldAuthorizationStatus;
}

function isValidSessionWindow(options: StartBlockingSessionOptions, nowMs: number): boolean {
  return (
    Number.isFinite(options.durationMinutes) &&
    options.durationMinutes > 0 &&
    Number.isFinite(options.endTimestampMs) &&
    options.endTimestampMs > nowMs
  );
}

function getSafeErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim().length > 0) {
      return msg.trim();
    }
  }
  if (typeof err === 'string' && err.trim().length > 0) {
    return err.trim();
  }
  return fallback;
}

function isEntitlementPendingText(text: string): boolean {
  const lower = text.toLowerCase();
  if (
    lower.includes('entitlement_pending') ||
    lower.includes('entitlement pending') ||
    lower.includes('pending approval') ||
    lower.includes('pending apple') ||
    lower.includes('pending distribution approval') ||
    lower.includes('missing entitlement') ||
    lower.includes('entitlement missing') ||
    lower.includes('not entitled') ||
    lower.includes('not approved') ||
    lower.includes('lacks family controls') ||
    lower.includes('family controls entitlement required') ||
    lower.includes('entitlement is pending') ||
    lower.includes('entitlement is not yet enabled') ||
    lower.includes('missing com.apple.developer.family-controls')
  ) {
    return true;
  }
  if (
    lower.includes('com.apple.developer.family-controls') &&
    (lower.includes('pending') ||
      lower.includes('missing') ||
      lower.includes('not ') ||
      lower.includes('lacks') ||
      lower.includes('required') ||
      lower.includes('error') ||
      lower.includes('unavailable'))
  ) {
    return true;
  }
  if (
    lower.includes('provisioning') &&
    (lower.includes('pending') ||
      lower.includes('missing') ||
      lower.includes('not ') ||
      lower.includes('lacks') ||
      lower.includes('required') ||
      lower.includes('error'))
  ) {
    return true;
  }
  if (
    lower.includes('familycontrols') &&
    (lower.includes('error 0') || lower.includes('error 2') || lower.includes('pending'))
  ) {
    return true;
  }
  return false;
}

export function normalizeEntitlementStatus(
  rawStatus: unknown,
  detailMessage?: string
): FamilyControlsEntitlementStatus {
  if (typeof rawStatus === 'string') {
    const normalized = rawStatus.trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (normalized === 'approved' || normalized === 'authorized' || normalized === 'granted') {
      return 'approved';
    }
    if (
      normalized === 'entitlement_pending' ||
      normalized === 'entitlementpending' ||
      normalized === 'pending_approval' ||
      normalized === 'missing_entitlement' ||
      normalized === 'pending'
    ) {
      return 'entitlement_pending';
    }
    if (normalized === 'denied' || normalized === 'restricted' || normalized === 'revoked') {
      return 'denied';
    }
    if (
      normalized === 'not_determined' ||
      normalized === 'notdetermined' ||
      normalized === 'undetermined'
    ) {
      return 'not_determined';
    }
    if (normalized === 'unsupported' || normalized === 'unavailable') {
      return 'unsupported';
    }
  }

  if (detailMessage && isEntitlementPendingText(detailMessage)) {
    return 'entitlement_pending';
  }

  return 'unsupported';
}

export function normalizeAuthorizationStatus(
  rawStatus: unknown,
  detailMessage?: string
): ShieldAuthorizationStatus {
  if (typeof rawStatus === 'string') {
    const normalized = rawStatus.trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (normalized === 'approved' || normalized === 'authorized' || normalized === 'granted') {
      return 'approved';
    }
    if (
      normalized === 'entitlement_pending' ||
      normalized === 'entitlementpending' ||
      normalized === 'pending_approval' ||
      normalized === 'missing_entitlement' ||
      normalized === 'pending'
    ) {
      return 'entitlement_pending';
    }
    if (normalized === 'denied' || normalized === 'restricted' || normalized === 'revoked') {
      return 'denied';
    }
    if (
      normalized === 'not_determined' ||
      normalized === 'notdetermined' ||
      normalized === 'undetermined'
    ) {
      return 'not_determined';
    }
    if (normalized === 'unsupported' || normalized === 'unavailable') {
      return 'unsupported';
    }
  }

  if (detailMessage && isEntitlementPendingText(detailMessage)) {
    return 'entitlement_pending';
  }

  return 'unsupported';
}

export function normalizeCapabilities(
  raw: Partial<ShieldCapabilities> | null | undefined,
  fallbackPlatform: ShieldPlatform
): ShieldCapabilities {
  const rawPlatform =
    typeof raw?.platform === 'string' ? raw.platform.trim().toLowerCase() : '';
  const platform: ShieldPlatform =
    rawPlatform === 'ios' || rawPlatform === 'android' || rawPlatform === 'web'
      ? (rawPlatform as ShieldPlatform)
      : fallbackPlatform;

  const detailMessage =
    typeof raw?.detailMessage === 'string' && raw.detailMessage.trim().length > 0
      ? raw.detailMessage.trim()
      : platform === 'web'
        ? 'OS-level app blocking requires the native iOS or Android app.'
        : 'Shield capability status loaded.';

  const notificationsGranted = Boolean(raw?.notificationsGranted);

  if (platform === 'ios') {
    let entitlementStatus = normalizeEntitlementStatus(
      raw?.familyControlsEntitlementStatus,
      detailMessage
    );
    let authStatus = normalizeAuthorizationStatus(
      raw?.authorizationStatus,
      entitlementStatus === 'approved' ? undefined : detailMessage
    );

    if (authStatus === 'entitlement_pending' && entitlementStatus !== 'approved') {
      entitlementStatus = 'entitlement_pending';
    }
    if (entitlementStatus === 'entitlement_pending') {
      authStatus = 'entitlement_pending';
    }

    return {
      platform: 'ios',
      familyControlsSupported: Boolean(raw?.familyControlsSupported),
      familyControlsEntitlementStatus: entitlementStatus,
      authorizationStatus: authStatus,
      notificationsGranted,
      detailMessage,
    };
  }

  if (platform === 'android') {
    const hasUsageFlag = raw?.usageStatsGranted !== undefined;
    const hasOverlayFlag = raw?.overlayGranted !== undefined;
    const usageStatsGranted = hasUsageFlag ? Boolean(raw?.usageStatsGranted) : false;
    const overlayGranted = hasOverlayFlag ? Boolean(raw?.overlayGranted) : false;
    const accessibilityEnabled =
      raw?.accessibilityEnabled !== undefined ? Boolean(raw.accessibilityEnabled) : undefined;

    let authStatus = normalizeAuthorizationStatus(raw?.authorizationStatus, detailMessage);
    if (hasUsageFlag || hasOverlayFlag) {
      if (usageStatsGranted && overlayGranted) {
        if (authStatus !== 'denied') {
          authStatus = 'approved';
        }
      } else if (authStatus === 'approved' || authStatus === 'unsupported') {
        authStatus = 'not_determined';
      }
    }

    return {
      platform: 'android',
      familyControlsSupported: false,
      familyControlsEntitlementStatus: 'unsupported',
      authorizationStatus: authStatus,
      usageStatsGranted,
      overlayGranted,
      ...(accessibilityEnabled !== undefined ? { accessibilityEnabled } : {}),
      notificationsGranted,
      detailMessage,
    };
  }

  return {
    platform: 'web',
    familyControlsSupported: false,
    familyControlsEntitlementStatus: 'unsupported',
    authorizationStatus: 'unsupported',
    notificationsGranted,
    detailMessage,
  };
}

export function evaluateShieldReadiness(caps: ShieldCapabilities): ShieldReadinessAssessment {
  if (caps.platform === 'ios') {
    const entitlementPending =
      caps.familyControlsEntitlementStatus === 'entitlement_pending' ||
      caps.authorizationStatus === 'entitlement_pending';
    const userDenied = !entitlementPending && caps.authorizationStatus === 'denied';
    const canEnforceOsBlock =
      !entitlementPending &&
      caps.familyControlsSupported &&
      caps.familyControlsEntitlementStatus === 'approved' &&
      caps.authorizationStatus === 'approved';

    return {
      canEnforceOsBlock,
      missingPermissions: [],
      entitlementPending,
      userDenied,
      status: entitlementPending ? 'entitlement_pending' : caps.authorizationStatus,
    };
  }

  if (caps.platform === 'android') {
    const missingPermissions: ShieldPermissionType[] = [];
    if (!caps.usageStatsGranted) {
      missingPermissions.push('usage_stats');
    }
    if (!caps.overlayGranted) {
      missingPermissions.push('overlay');
    }
    if (!caps.notificationsGranted) {
      missingPermissions.push('notifications');
    }

    const corePermissionsReady = Boolean(caps.usageStatsGranted && caps.overlayGranted);
    const userDenied = !corePermissionsReady && caps.authorizationStatus === 'denied';

    return {
      canEnforceOsBlock: corePermissionsReady,
      missingPermissions,
      entitlementPending: false,
      userDenied,
      status: corePermissionsReady
        ? 'approved'
        : userDenied
          ? 'denied'
          : 'not_determined',
    };
  }

  return {
    canEnforceOsBlock: false,
    missingPermissions: [],
    entitlementPending: false,
    userDenied: false,
    status: 'unsupported',
  };
}

export class AtentiaShieldWeb implements AtentiaShieldPlugin {
  private activeSessionId: string | undefined = undefined;
  private endTimestampMs = 0;
  private blockedAttemptCount = 0;
  private lastBlockedTimestampMs: number | undefined = undefined;

  public async getCapabilities(): Promise<ShieldCapabilities> {
    const notificationsGranted =
      typeof Notification !== 'undefined' && Notification.permission === 'granted';

    return {
      platform: 'web',
      familyControlsSupported: false,
      familyControlsEntitlementStatus: 'unsupported',
      authorizationStatus: 'unsupported',
      notificationsGranted,
      detailMessage:
        'OS-level app blocking requires the native iOS or Android app. Web mode tracks focus sessions locally.',
    };
  }

  public async requestAuthorization(): Promise<ShieldAuthorizationResult> {
    return {
      granted: false,
      status: 'unsupported',
      detailMessage: 'Native Screen Time / Usage Access authorization is unavailable on web.',
    };
  }

  public async openPermissionSettings(
    _options: { permission: ShieldPermissionType }
  ): Promise<{ opened: boolean }> {
    return { opened: false };
  }

  public async presentAppPicker(options?: { selectedIds?: string[] }): Promise<AppPickerResult> {
    return {
      cancelled: true,
      selectionCount: options?.selectedIds?.length ?? 0,
      selectedApps: [],
    };
  }

  public async getInstalledApps(): Promise<{ apps: InstalledAppInfo[] }> {
    return { apps: [] };
  }

  public async startBlockingSession(
    options: StartBlockingSessionOptions
  ): Promise<StartBlockingSessionResult> {
    const now = Date.now();
    if (!isValidSessionWindow(options, now)) {
      return {
        active: false,
        osEnforced: false,
        reason: 'INVALID_SESSION_WINDOW',
      };
    }

    this.activeSessionId = options.sessionId;
    this.endTimestampMs = options.endTimestampMs;
    this.blockedAttemptCount = 0;
    this.lastBlockedTimestampMs = undefined;

    return {
      active: true,
      osEnforced: false,
      reason: 'WEB_LOCAL_TIMER_ONLY',
    };
  }

  public async stopBlockingSession(
    options?: { sessionId?: string }
  ): Promise<StopBlockingSessionResult> {
    if (!options?.sessionId || options.sessionId === this.activeSessionId) {
      this.activeSessionId = undefined;
      this.endTimestampMs = 0;
    }

    return {
      active: Boolean(this.activeSessionId && this.endTimestampMs > Date.now()),
      blockedAttemptCount: this.blockedAttemptCount,
    };
  }

  public async syncSchedules(
    _options: { schedules: NativeSchedulePayload[] }
  ): Promise<SyncSchedulesResult> {
    return {
      synced: false,
      osScheduledCount: 0,
    };
  }

  public async getBlockingStatus(): Promise<BlockingStatusResult> {
    const now = Date.now();
    if (
      !this.activeSessionId ||
      !Number.isFinite(this.endTimestampMs) ||
      this.endTimestampMs <= now
    ) {
      this.activeSessionId = undefined;
      this.endTimestampMs = 0;
      return {
        active: false,
        osEnforced: false,
        blockedAttemptCount: this.blockedAttemptCount,
        ...(this.lastBlockedTimestampMs !== undefined
          ? { lastBlockedTimestampMs: this.lastBlockedTimestampMs }
          : {}),
      };
    }

    const remainingSeconds = Math.max(0, Math.ceil((this.endTimestampMs - now) / 1000));
    return {
      active: true,
      osEnforced: false,
      activeSessionId: this.activeSessionId,
      remainingSeconds,
      blockedAttemptCount: this.blockedAttemptCount,
      ...(this.lastBlockedTimestampMs !== undefined
        ? { lastBlockedTimestampMs: this.lastBlockedTimestampMs }
        : {}),
    };
  }
}

export const AtentiaShield = registerPlugin<AtentiaShieldPlugin>('AtentiaShield', {
  web: () => new AtentiaShieldWeb(),
});

function defaultPlatformResolver(): ShieldPlatform {
  const raw = Capacitor.getPlatform();
  if (raw === 'ios' || raw === 'android') {
    return raw;
  }
  return 'web';
}

export class NativeShieldService {
  private readonly plugin: AtentiaShieldPlugin;
  private readonly resolvePlatform: () => ShieldPlatform;

  public constructor(
    plugin: AtentiaShieldPlugin = AtentiaShield,
    platformResolver: () => ShieldPlatform = defaultPlatformResolver
  ) {
    this.plugin = plugin;
    this.resolvePlatform = platformResolver;
  }

  public getPlatform(): ShieldPlatform {
    return this.resolvePlatform();
  }

  public async getCapabilities(): Promise<ShieldCapabilities> {
    const platform = this.resolvePlatform();
    try {
      const raw = await this.plugin.getCapabilities();
      return normalizeCapabilities(raw, platform);
    } catch (err: unknown) {
      const msg = getSafeErrorMessage(err, 'Unable to read native shield capabilities.');
      const pending = platform === 'ios' && isEntitlementPendingText(msg);
      return {
        platform,
        familyControlsSupported: false,
        familyControlsEntitlementStatus: pending ? 'entitlement_pending' : 'unsupported',
        authorizationStatus: pending ? 'entitlement_pending' : 'unsupported',
        ...(platform === 'android'
          ? { usageStatsGranted: false, overlayGranted: false }
          : {}),
        notificationsGranted: false,
        detailMessage: msg,
      };
    }
  }

  public async requestAuthorization(): Promise<ShieldAuthorizationResult> {
    const platform = this.resolvePlatform();
    try {
      const res = await this.plugin.requestAuthorization();
      const status = normalizeAuthorizationStatus(res?.status, res?.detailMessage);
      return {
        granted: status === 'approved' && Boolean(res?.granted),
        status,
        ...(res?.detailMessage ? { detailMessage: res.detailMessage } : {}),
      };
    } catch (err: unknown) {
      const msg = getSafeErrorMessage(err, 'Authorization request failed.');
      const pending = platform === 'ios' && isEntitlementPendingText(msg);
      return {
        granted: false,
        status: pending ? 'entitlement_pending' : 'denied',
        detailMessage: msg,
      };
    }
  }

  public async openPermissionSettings(
    permission: ShieldPermissionType
  ): Promise<{ opened: boolean }> {
    try {
      const res = await this.plugin.openPermissionSettings({ permission });
      return { opened: Boolean(res?.opened) };
    } catch {
      return { opened: false };
    }
  }

  public async presentAppPicker(options?: { selectedIds?: string[] }): Promise<AppPickerResult> {
    try {
      const res = await this.plugin.presentAppPicker(options);
      const selectedApps = Array.isArray(res?.selectedApps)
        ? res.selectedApps.filter(
            (item): item is ShieldSelectedApp =>
              Boolean(item && typeof item.id === 'string' && typeof item.label === 'string')
          )
        : [];
      return {
        cancelled: Boolean(res?.cancelled),
        selectionCount:
          typeof res?.selectionCount === 'number' && Number.isFinite(res.selectionCount)
            ? Math.max(0, Math.round(res.selectionCount))
            : selectedApps.length,
        selectedApps,
        ...(typeof res?.selectionToken === 'string' ? { selectionToken: res.selectionToken } : {}),
      };
    } catch {
      return {
        cancelled: true,
        selectionCount: options?.selectedIds?.length ?? 0,
        selectedApps: [],
      };
    }
  }

  public async getInstalledApps(): Promise<{ apps: InstalledAppInfo[] }> {
    try {
      const res = await this.plugin.getInstalledApps();
      const apps = Array.isArray(res?.apps)
        ? res.apps.filter(
            (item): item is InstalledAppInfo =>
              Boolean(item && typeof item.id === 'string' && typeof item.label === 'string')
          )
        : [];
      return { apps };
    } catch {
      return { apps: [] };
    }
  }

  public async startBlockingSession(
    options: StartBlockingSessionOptions
  ): Promise<StartBlockingSessionResult> {
    const now = Date.now();
    if (!isValidSessionWindow(options, now)) {
      return {
        active: false,
        osEnforced: false,
        reason: 'INVALID_SESSION_WINDOW',
      };
    }

    try {
      const res = await this.plugin.startBlockingSession(options);
      return {
        active: Boolean(res?.active),
        osEnforced: Boolean(res?.osEnforced),
        ...(typeof res?.reason === 'string' ? { reason: res.reason } : {}),
      };
    } catch (err: unknown) {
      const msg = getSafeErrorMessage(err, 'NATIVE_SHIELD_UNAVAILABLE');
      const status =
        this.resolvePlatform() === 'ios' && isEntitlementPendingText(msg)
          ? 'entitlement_pending'
          : msg;
      return {
        active: false,
        osEnforced: false,
        reason: status,
      };
    }
  }

  public async stopBlockingSession(
    options?: { sessionId?: string }
  ): Promise<StopBlockingSessionResult> {
    try {
      const res = await this.plugin.stopBlockingSession(options);
      return {
        active: Boolean(res?.active),
        ...(typeof res?.blockedAttemptCount === 'number' && Number.isFinite(res.blockedAttemptCount)
          ? { blockedAttemptCount: Math.max(0, Math.round(res.blockedAttemptCount)) }
          : {}),
      };
    } catch {
      return {
        active: false,
      };
    }
  }

  public async syncSchedules(
    schedules: NativeSchedulePayload[]
  ): Promise<SyncSchedulesResult> {
    try {
      const res = await this.plugin.syncSchedules({ schedules });
      return {
        synced: Boolean(res?.synced),
        osScheduledCount:
          typeof res?.osScheduledCount === 'number' && Number.isFinite(res.osScheduledCount)
            ? Math.max(0, Math.round(res.osScheduledCount))
            : 0,
      };
    } catch {
      return {
        synced: false,
        osScheduledCount: 0,
      };
    }
  }

  public async getBlockingStatus(): Promise<BlockingStatusResult> {
    try {
      const res = await this.plugin.getBlockingStatus();
      return {
        active: Boolean(res?.active),
        osEnforced: Boolean(res?.osEnforced),
        ...(typeof res?.activeSessionId === 'string' ? { activeSessionId: res.activeSessionId } : {}),
        ...(typeof res?.remainingSeconds === 'number' && Number.isFinite(res.remainingSeconds)
          ? { remainingSeconds: Math.max(0, Math.round(res.remainingSeconds)) }
          : {}),
        blockedAttemptCount:
          typeof res?.blockedAttemptCount === 'number' && Number.isFinite(res.blockedAttemptCount)
            ? Math.max(0, Math.round(res.blockedAttemptCount))
            : 0,
        ...(typeof res?.lastBlockedTimestampMs === 'number' &&
        Number.isFinite(res.lastBlockedTimestampMs)
          ? { lastBlockedTimestampMs: res.lastBlockedTimestampMs }
          : {}),
      };
    } catch {
      return {
        active: false,
        osEnforced: false,
        blockedAttemptCount: 0,
      };
    }
  }
}

export function createNativeShieldService(
  plugin: AtentiaShieldPlugin = AtentiaShield,
  platformResolver: () => ShieldPlatform = defaultPlatformResolver
): NativeShieldService {
  return new NativeShieldService(plugin, platformResolver);
}

export const nativeShieldService = new NativeShieldService();
