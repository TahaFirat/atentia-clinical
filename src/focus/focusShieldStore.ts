import { Preferences } from '@capacitor/preferences';
import {
  DEFAULT_FOCUS_SCHEDULES,
  DEFAULT_SELECTED_APP_IDS,
  type FocusMetricsSummary,
  type FocusSchedule,
  type FocusSessionRecord,
  type FocusSessionStatus,
  type FocusShieldState,
  type IosAppSelectionMeta,
  type SoundscapeId,
} from './focusTypes';
import {
  type AppPickerResult,
  type BlockingStatusResult,
  type NativeSchedulePayload,
  type NativeShieldService,
  type StartBlockingSessionResult,
  type SyncSchedulesResult,
  nativeShieldService,
} from '../services/nativeShieldService';

export const FOCUS_SHIELD_STORAGE_KEY = 'atentia_focus_shield_v1';
export const LEGACY_OPAL_STORAGE_KEY = 'atentia_opal_focus_v1';

const MAX_STORED_SESSIONS = 500;
const VALID_SOUNDSCAPES: ReadonlySet<SoundscapeId> = new Set<SoundscapeId>([
  'OFF',
  'BROWN_NOISE',
  'RAIN_VELVET',
  'GAMMA_40HZ',
  'ALPHA_CALM',
]);
const VALID_SESSION_STATUSES: ReadonlySet<FocusSessionStatus> = new Set<FocusSessionStatus>([
  'active',
  'paused',
  'completed',
  'cancelled',
  'interrupted',
]);

function getSafeLocalStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (
      typeof globalThis !== 'undefined' &&
      'localStorage' in globalThis &&
      globalThis.localStorage
    ) {
      return globalThis.localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted or SSR environments
  }
  return null;
}

let sessionIdSeq = 0;

function generateSessionId(nowMs: number): string {
  const uuid =
    typeof globalThis !== 'undefined' &&
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : null;
  if (uuid) {
    return `focus_${nowMs}_${uuid}`;
  }
  sessionIdSeq += 1;
  const rand = Math.random().toString(36).slice(2, 8);
  return `focus_${nowMs}_${sessionIdSeq.toString(36)}_${rand}`;
}

function sanitizeStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    return fallback;
  }
  const rounded = Math.round(val);
  return Math.min(max, Math.max(min, rounded));
}

function sanitizeDaysOfWeek(raw: unknown, fallback: number[]): number[] {
  if (!Array.isArray(raw)) {
    return [...fallback];
  }
  const days = new Set<number>();
  for (const item of raw) {
    if (typeof item === 'number' && Number.isInteger(item) && item >= 0 && item <= 6) {
      days.add(item);
    }
  }
  return Array.from(days).sort((a, b) => a - b);
}

export function normalizeSchedule(raw: Partial<FocusSchedule> & { id?: unknown }): FocusSchedule | null {
  if (!raw || typeof raw.id !== 'string' || raw.id.trim().length === 0) {
    return null;
  }
  const label =
    typeof raw.label === 'string' && raw.label.trim().length > 0
      ? raw.label.trim()
      : 'Focus Schedule';
  return {
    id: raw.id.trim(),
    label,
    startHour: clampInt(raw.startHour, 0, 23, 9),
    startMinute: clampInt(raw.startMinute, 0, 59, 0),
    endHour: clampInt(raw.endHour, 0, 23, 17),
    endMinute: clampInt(raw.endMinute, 0, 59, 0),
    daysOfWeek: sanitizeDaysOfWeek(raw.daysOfWeek, [1, 2, 3, 4, 5]),
    enabled: Boolean(raw.enabled),
    strictMode: Boolean(raw.strictMode),
    blockedAppIds: sanitizeStringArray(raw.blockedAppIds),
  };
}

function normalizeIosSelection(raw: unknown): IosAppSelectionMeta {
  if (!raw || typeof raw !== 'object') {
    return {
      selectionToken: null,
      selectionCount: 0,
      selectedApps: [],
    };
  }
  const obj = raw as Record<string, unknown>;
  const selectedApps = Array.isArray(obj.selectedApps)
    ? obj.selectedApps
        .filter(
          (item): item is { id: string; label: string; category?: string } =>
            Boolean(
              item &&
                typeof item === 'object' &&
                typeof (item as Record<string, unknown>).id === 'string' &&
                typeof (item as Record<string, unknown>).label === 'string'
            )
        )
        .map((item) => ({
          id: item.id,
          label: item.label,
          ...(typeof item.category === 'string' ? { category: item.category } : {}),
        }))
    : [];
  const selectionToken =
    typeof obj.selectionToken === 'string' && obj.selectionToken.trim().length > 0
      ? obj.selectionToken.trim()
      : null;
  const selectionCount =
    typeof obj.selectionCount === 'number' && Number.isFinite(obj.selectionCount)
      ? Math.max(0, Math.round(obj.selectionCount))
      : selectedApps.length;

  return {
    selectionToken,
    selectionCount,
    selectedApps,
  };
}

function normalizeSessionRecord(raw: unknown): FocusSessionRecord | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.sessionId !== 'string' || obj.sessionId.trim().length === 0) {
    return null;
  }
  if (
    typeof obj.startTimestampMs !== 'number' ||
    !Number.isFinite(obj.startTimestampMs) ||
    typeof obj.plannedEndTimestampMs !== 'number' ||
    !Number.isFinite(obj.plannedEndTimestampMs)
  ) {
    return null;
  }

  const plannedMin = clampInt(obj.plannedMin, 1, 720, 25);
  const status: FocusSessionStatus =
    typeof obj.status === 'string' && VALID_SESSION_STATUSES.has(obj.status as FocusSessionStatus)
      ? (obj.status as FocusSessionStatus)
      : 'cancelled';

  const soundscapeId: SoundscapeId =
    typeof obj.soundscapeId === 'string' && VALID_SOUNDSCAPES.has(obj.soundscapeId as SoundscapeId)
      ? (obj.soundscapeId as SoundscapeId)
      : 'OFF';

  const pausedAccumulatedMs =
    typeof obj.pausedAccumulatedMs === 'number' && Number.isFinite(obj.pausedAccumulatedMs)
      ? Math.max(0, obj.pausedAccumulatedMs)
      : 0;

  const pauseStartedAtMs =
    typeof obj.pauseStartedAtMs === 'number' && Number.isFinite(obj.pauseStartedAtMs)
      ? obj.pauseStartedAtMs
      : null;

  const pausedUntilMs =
    typeof obj.pausedUntilMs === 'number' && Number.isFinite(obj.pausedUntilMs)
      ? obj.pausedUntilMs
      : null;

  const endTimestampMs =
    typeof obj.endTimestampMs === 'number' && Number.isFinite(obj.endTimestampMs)
      ? obj.endTimestampMs
      : null;

  const lastBlockedTimestampMs =
    typeof obj.lastBlockedTimestampMs === 'number' && Number.isFinite(obj.lastBlockedTimestampMs)
      ? obj.lastBlockedTimestampMs
      : null;

  const maxSeconds = plannedMin * 60;
  const verifiedFocusSeconds =
    typeof obj.verifiedFocusSeconds === 'number' && Number.isFinite(obj.verifiedFocusSeconds)
      ? Math.min(maxSeconds, Math.max(0, Math.round(obj.verifiedFocusSeconds)))
      : 0;

  return {
    sessionId: obj.sessionId.trim(),
    ...(typeof obj.label === 'string' && obj.label.trim().length > 0
      ? { label: obj.label.trim() }
      : {}),
    startTimestampMs: obj.startTimestampMs,
    plannedEndTimestampMs: obj.plannedEndTimestampMs,
    endTimestampMs,
    plannedMin,
    verifiedFocusSeconds,
    pausedAccumulatedMs,
    pauseStartedAtMs,
    pausedUntilMs,
    strictMode: Boolean(obj.strictMode),
    blockedAppIds: sanitizeStringArray(obj.blockedAppIds),
    soundscapeId,
    osEnforced: Boolean(obj.osEnforced),
    ...(typeof obj.fallbackReason === 'string' && obj.fallbackReason.trim().length > 0
      ? { fallbackReason: obj.fallbackReason.trim() }
      : {}),
    blockedAttemptCount:
      typeof obj.blockedAttemptCount === 'number' && Number.isFinite(obj.blockedAttemptCount)
        ? Math.max(0, Math.round(obj.blockedAttemptCount))
        : 0,
    lastBlockedTimestampMs,
    status,
  };
}

function cloneDefaultSchedules(): FocusSchedule[] {
  return DEFAULT_FOCUS_SCHEDULES.map((item) => ({
    ...item,
    daysOfWeek: [...item.daysOfWeek],
    blockedAppIds: [...item.blockedAppIds],
  }));
}

export function createDefaultFocusShieldState(nowMs = Date.now()): FocusShieldState {
  return {
    version: 1,
    selectedAppIds: [...DEFAULT_SELECTED_APP_IDS],
    iosSelection: {
      selectionToken: null,
      selectionCount: 0,
      selectedApps: [],
    },
    selectedDurationMin: 45,
    strictMode: false,
    selectedSoundscape: 'OFF',
    schedules: cloneDefaultSchedules(),
    activeSession: null,
    sessions: [],
    updatedAtMs: nowMs,
  };
}

function deduplicateSchedulesLastWins(schedules: FocusSchedule[]): FocusSchedule[] {
  const byId = new Map<string, FocusSchedule>();
  for (const schedule of schedules) {
    byId.set(schedule.id, schedule);
  }
  return Array.from(byId.values());
}

function deduplicateSessionsFirstWins(sessions: FocusSessionRecord[]): FocusSessionRecord[] {
  const seen = new Set<string>();
  const out: FocusSessionRecord[] = [];
  for (const session of sessions) {
    if (seen.has(session.sessionId)) continue;
    seen.add(session.sessionId);
    out.push(session);
  }
  return out;
}

function finalizeExpiredSession(
  session: FocusSessionRecord,
  nowMs: number
): { finalized: FocusSessionRecord | null; updatedActive: FocusSessionRecord | null } {
  const working = { ...session };

  if (working.status === 'paused') {
    if (working.plannedEndTimestampMs <= nowMs) {
      if (working.pauseStartedAtMs !== null) {
        const endMs = working.pauseStartedAtMs;
        const activeMs = Math.max(
          0,
          endMs - working.startTimestampMs - working.pausedAccumulatedMs
        );
        const verifiedFocusSeconds = Math.min(
          working.plannedMin * 60,
          Math.max(0, Math.round(activeMs / 1000))
        );
        return {
          finalized: {
            ...working,
            status: 'interrupted',
            osEnforced: false,
            endTimestampMs: endMs,
            verifiedFocusSeconds,
            pauseStartedAtMs: null,
            pausedUntilMs: null,
          },
          updatedActive: null,
        };
      }

      return {
        finalized: {
          ...working,
          status: 'interrupted',
          osEnforced: false,
          endTimestampMs: Math.min(nowMs, working.plannedEndTimestampMs),
          verifiedFocusSeconds: 0,
          pauseStartedAtMs: null,
          pausedUntilMs: null,
        },
        updatedActive: null,
      };
    }

    return {
      finalized: null,
      updatedActive: working,
    };
  }

  if (working.status === 'active' && working.plannedEndTimestampMs <= nowMs) {
    const activeMs = Math.max(
      0,
      working.plannedEndTimestampMs - working.startTimestampMs - working.pausedAccumulatedMs
    );
    const verifiedFocusSeconds = Math.min(
      working.plannedMin * 60,
      Math.max(0, Math.round(activeMs / 1000))
    );
    return {
      finalized: {
        ...working,
        status: 'completed',
        endTimestampMs: working.plannedEndTimestampMs,
        verifiedFocusSeconds,
        pauseStartedAtMs: null,
        pausedUntilMs: null,
      },
      updatedActive: null,
    };
  }

  if (working.status !== 'active') {
    return {
      finalized: working,
      updatedActive: null,
    };
  }

  return {
    finalized: null,
    updatedActive: working,
  };
}

export interface NormalizeOptions {
  autoFinalizeExpired?: boolean;
}

export function normalizeFocusShieldState(
  raw: unknown,
  nowMs = Date.now(),
  options: NormalizeOptions = {}
): FocusShieldState {
  const autoFinalizeExpired = options.autoFinalizeExpired ?? true;
  if (!raw || typeof raw !== 'object') {
    return createDefaultFocusShieldState(nowMs);
  }

  const obj = raw as Record<string, unknown>;
  const defaults = createDefaultFocusShieldState(nowMs);

  const selectedAppIds = Array.isArray(obj.selectedAppIds)
    ? sanitizeStringArray(obj.selectedAppIds)
    : defaults.selectedAppIds;

  const selectedSoundscape: SoundscapeId =
    typeof obj.selectedSoundscape === 'string' &&
    VALID_SOUNDSCAPES.has(obj.selectedSoundscape as SoundscapeId)
      ? (obj.selectedSoundscape as SoundscapeId)
      : defaults.selectedSoundscape;

  const schedules = Array.isArray(obj.schedules)
    ? deduplicateSchedulesLastWins(
        obj.schedules
          .map((item) => normalizeSchedule(item as Partial<FocusSchedule>))
          .filter((item): item is FocusSchedule => item !== null)
      )
    : defaults.schedules;

  const sessions: FocusSessionRecord[] = Array.isArray(obj.sessions)
    ? deduplicateSessionsFirstWins(
        obj.sessions
          .map((item) => normalizeSessionRecord(item))
          .filter((item): item is FocusSessionRecord => item !== null)
      ).slice(0, MAX_STORED_SESSIONS)
    : [];

  let activeSession = obj.activeSession ? normalizeSessionRecord(obj.activeSession) : null;
  if (activeSession && autoFinalizeExpired) {
    const { finalized, updatedActive } = finalizeExpiredSession(activeSession, nowMs);
    activeSession = updatedActive;
    if (finalized) {
      const alreadyStored = sessions.some((s) => s.sessionId === finalized.sessionId);
      if (!alreadyStored) {
        sessions.unshift(finalized);
      }
    }
  }

  const updatedAtMs =
    typeof obj.updatedAtMs === 'number' && Number.isFinite(obj.updatedAtMs)
      ? obj.updatedAtMs
      : nowMs;

  return {
    version: 1,
    selectedAppIds,
    iosSelection: normalizeIosSelection(obj.iosSelection),
    selectedDurationMin: clampInt(obj.selectedDurationMin, 5, 720, defaults.selectedDurationMin),
    strictMode: Boolean(obj.strictMode),
    selectedSoundscape,
    schedules,
    activeSession,
    sessions: sessions.slice(0, MAX_STORED_SESSIONS),
    updatedAtMs,
  };
}

function tryParseJsonObject(raw: string | null | undefined): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'string') {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Corrupted JSON falls back cleanly
  }
  return null;
}

export function loadFocusShieldState(nowMs = Date.now()): FocusShieldState {
  const storage = getSafeLocalStorage();
  if (!storage) {
    return createDefaultFocusShieldState(nowMs);
  }
  try {
    const parsed = tryParseJsonObject(storage.getItem(FOCUS_SHIELD_STORAGE_KEY));
    return parsed ? normalizeFocusShieldState(parsed, nowMs) : createDefaultFocusShieldState(nowMs);
  } catch {
    return createDefaultFocusShieldState(nowMs);
  }
}

let storeLockQueue: Promise<void> = Promise.resolve();
let storageRevision = 0;
let wipeEpoch = 0;

function withStoreLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = storeLockQueue.then(fn, fn);
  storeLockQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

async function writeFocusShieldStateUnlocked(
  state: FocusShieldState,
  nowMs = Date.now()
): Promise<FocusShieldState> {
  const nextState: FocusShieldState = {
    ...normalizeFocusShieldState(state, nowMs, { autoFinalizeExpired: false }),
    updatedAtMs: nowMs,
  };
  const serialized = JSON.stringify(nextState);
  storageRevision += 1;

  const storage = getSafeLocalStorage();
  if (storage) {
    try {
      storage.setItem(FOCUS_SHIELD_STORAGE_KEY, serialized);
    } catch {
      // Ignore quota / security errors
    }
  }

  try {
    await Preferences.set({
      key: FOCUS_SHIELD_STORAGE_KEY,
      value: serialized,
    });
  } catch {
    // Ignore Preferences failures in restricted Node/SSR environments
  }

  return nextState;
}

export async function saveFocusShieldState(
  state: FocusShieldState,
  nowMs = Date.now()
): Promise<FocusShieldState> {
  return withStoreLock(() => writeFocusShieldStateUnlocked(state, nowMs));
}

export async function patchFocusShieldState(
  updater: (latest: FocusShieldState) => FocusShieldState,
  nowMs = Date.now()
): Promise<FocusShieldState> {
  return withStoreLock(async () => {
    const latest = await hydrateFocusShieldStateUnlocked(nowMs, { autoFinalizeExpired: false });
    const next = updater(latest);
    return writeFocusShieldStateUnlocked(next, nowMs);
  });
}

async function readPersistedStateIfExistsUnlocked(
  nowMs = Date.now(),
  options: NormalizeOptions = {}
): Promise<FocusShieldState | null> {
  let prefParsed: Record<string, unknown> | null = null;
  let localParsed: Record<string, unknown> | null = null;

  try {
    const res = await Preferences.get({ key: FOCUS_SHIELD_STORAGE_KEY });
    prefParsed = tryParseJsonObject(res?.value);
  } catch {
    prefParsed = null;
  }

  const storage = getSafeLocalStorage();
  if (storage) {
    try {
      localParsed = tryParseJsonObject(storage.getItem(FOCUS_SHIELD_STORAGE_KEY));
    } catch {
      localParsed = null;
    }
  }

  const prefState = prefParsed ? normalizeFocusShieldState(prefParsed, nowMs, options) : null;
  const localState = localParsed ? normalizeFocusShieldState(localParsed, nowMs, options) : null;

  if (prefState && localState) {
    return prefState.updatedAtMs >= localState.updatedAtMs ? prefState : localState;
  }
  return prefState ?? localState;
}

async function hydrateFocusShieldStateWithPresenceUnlocked(
  nowMs = Date.now(),
  options: NormalizeOptions = {}
): Promise<{ state: FocusShieldState; hasPersisted: boolean }> {
  let prefParsed: Record<string, unknown> | null = null;
  let localParsed: Record<string, unknown> | null = null;

  try {
    const res = await Preferences.get({ key: FOCUS_SHIELD_STORAGE_KEY });
    prefParsed = tryParseJsonObject(res?.value);
  } catch {
    prefParsed = null;
  }

  const storage = getSafeLocalStorage();
  if (storage) {
    try {
      localParsed = tryParseJsonObject(storage.getItem(FOCUS_SHIELD_STORAGE_KEY));
    } catch {
      localParsed = null;
    }
  }

  const prefState = prefParsed ? normalizeFocusShieldState(prefParsed, nowMs, options) : null;
  const localState = localParsed ? normalizeFocusShieldState(localParsed, nowMs, options) : null;
  const hasPersisted = Boolean(prefState || localState);

  let chosen: FocusShieldState;
  if (prefState && localState) {
    chosen = prefState.updatedAtMs >= localState.updatedAtMs ? prefState : localState;
  } else if (prefState) {
    chosen = prefState;
  } else if (localState) {
    chosen = localState;
  } else {
    chosen = createDefaultFocusShieldState(nowMs);
  }

  // Keep both storage layers synchronized if one was missing or stale
  if (hasPersisted) {
    const serialized = JSON.stringify(chosen);
    storageRevision += 1;
    if (storage) {
      try {
        storage.setItem(FOCUS_SHIELD_STORAGE_KEY, serialized);
      } catch {
        // Ignore
      }
    }
    try {
      await Preferences.set({ key: FOCUS_SHIELD_STORAGE_KEY, value: serialized });
    } catch {
      // Ignore
    }
  }

  return { state: chosen, hasPersisted };
}

async function hydrateFocusShieldStateUnlocked(
  nowMs = Date.now(),
  options: NormalizeOptions = {}
): Promise<FocusShieldState> {
  const { state } = await hydrateFocusShieldStateWithPresenceUnlocked(nowMs, options);
  return state;
}

export async function hydrateFocusShieldState(
  nowMs = Date.now(),
  options: NormalizeOptions = {}
): Promise<FocusShieldState> {
  return withStoreLock(() => hydrateFocusShieldStateUnlocked(nowMs, options));
}

export async function clearFocusShieldStorage(): Promise<void> {
  return withStoreLock(async () => {
    storageRevision += 1;
    wipeEpoch += 1;
    const storage = getSafeLocalStorage();
    if (storage) {
      try {
        storage.removeItem(FOCUS_SHIELD_STORAGE_KEY);
        storage.removeItem(LEGACY_OPAL_STORAGE_KEY);
      } catch {
        // Ignore
      }
    }

    for (const key of [FOCUS_SHIELD_STORAGE_KEY, LEGACY_OPAL_STORAGE_KEY]) {
      try {
        await Preferences.remove({ key });
      } catch {
        // Ignore
      }
    }
  });
}

function toNativeSchedulePayloads(state: FocusShieldState): NativeSchedulePayload[] {
  return state.schedules.map((schedule) => ({
    id: schedule.id,
    label: schedule.label,
    startHour: schedule.startHour,
    startMinute: schedule.startMinute,
    endHour: schedule.endHour,
    endMinute: schedule.endMinute,
    daysOfWeek: [...schedule.daysOfWeek],
    enabled: schedule.enabled,
    strictMode: schedule.strictMode,
    blockedAppIds:
      schedule.blockedAppIds.length > 0
        ? [...schedule.blockedAppIds]
        : [...state.selectedAppIds],
  }));
}

export interface ScheduleMutationOutcome {
  state: FocusShieldState;
  syncResult: SyncSchedulesResult;
  blockedByStrictMode?: boolean;
  reason?: string;
}

function isStrictScheduleActive(schedule: FocusSchedule, now: Date): boolean {
  return schedule.enabled && schedule.strictMode && isScheduleActiveAt(schedule, now);
}

function violatesActiveStrictSchedule(
  base: FocusShieldState,
  nextSchedules: FocusSchedule[],
  nowMs: number
): boolean {
  const now = new Date(nowMs);
  const nextById = new Map<string, FocusSchedule>(nextSchedules.map((s) => [s.id, s]));

  for (const existing of base.schedules) {
    if (!isStrictScheduleActive(existing, now)) {
      continue;
    }
    const updated = nextById.get(existing.id);
    if (!updated || !updated.enabled || !updated.strictMode) {
      return true;
    }
    if (!isScheduleActiveAt(updated, now)) {
      return true;
    }

    const updatedSet = new Set(updated.blockedAppIds);
    if (existing.blockedAppIds.length > 0) {
      if (updated.blockedAppIds.length === 0) {
        return true;
      }
      if (existing.blockedAppIds.some((id) => !updatedSet.has(id))) {
        return true;
      }
    } else if (updated.blockedAppIds.length > 0) {
      if (base.selectedAppIds.some((id) => !updatedSet.has(id))) {
        return true;
      }
    }
  }
  return false;
}

function violatesStrictIosSelectionChange(
  baseIos: IosAppSelectionMeta,
  nextIos?: IosAppSelectionMeta
): boolean {
  if (!nextIos) {
    return false;
  }
  const hadSelection = baseIos.selectionCount > 0 || Boolean(baseIos.selectionToken);
  if (!hadSelection) {
    return false;
  }
  if (nextIos.selectionCount < baseIos.selectionCount) {
    return true;
  }
  if (Boolean(baseIos.selectionToken) && !nextIos.selectionToken) {
    return true;
  }
  return false;
}

function violatesStrictAppSelectionChange(
  base: FocusShieldState,
  nextSelectedAppIds: string[],
  nowMs: number,
  nextIosSelection?: IosAppSelectionMeta
): boolean {
  const now = new Date(nowMs);
  const nextSet = new Set(nextSelectedAppIds);

  const isUninitializedIosSelection =
    base.iosSelection.selectionCount === 0 && !base.iosSelection.selectionToken;
  const isPopulatedNextIosSelection =
    Boolean(nextIosSelection) &&
    (nextIosSelection!.selectionCount > 0 || Boolean(nextIosSelection!.selectionToken)) &&
    (Boolean(nextIosSelection!.selectionToken) ||
      nextIosSelection!.selectedApps.some((a) => a.id.startsWith('ios-')));
  const skipAndroidDefaultComparison =
    isUninitializedIosSelection && isPopulatedNextIosSelection;

  const hasActiveStrictInheritingSchedule = base.schedules.some(
    (s) => isStrictScheduleActive(s, now) && s.blockedAppIds.length === 0
  );
  if (hasActiveStrictInheritingSchedule) {
    if (!skipAndroidDefaultComparison) {
      if (nextSelectedAppIds.length === 0 && base.selectedAppIds.length > 0) {
        return true;
      }
      if (base.selectedAppIds.some((id) => !nextSet.has(id))) {
        return true;
      }
    }
    if (violatesStrictIosSelectionChange(base.iosSelection, nextIosSelection)) {
      return true;
    }
  }

  const active = base.activeSession;
  if (
    active &&
    active.strictMode &&
    (active.status === 'active' || active.status === 'paused') &&
    nowMs < active.plannedEndTimestampMs
  ) {
    if (!skipAndroidDefaultComparison) {
      if (
        nextSelectedAppIds.length === 0 &&
        (base.selectedAppIds.length > 0 || active.blockedAppIds.length > 0)
      ) {
        return true;
      }
      if (active.blockedAppIds.some((id) => !nextSet.has(id))) {
        return true;
      }
    }
    if (violatesStrictIosSelectionChange(base.iosSelection, nextIosSelection)) {
      return true;
    }
  }

  return false;
}

async function saveAndSyncSchedulesUnlocked(
  nextSchedules: FocusSchedule[],
  shield: NativeShieldService = nativeShieldService,
  currentState?: FocusShieldState
): Promise<ScheduleMutationOutcome> {
  const nowMs = Date.now();
  const base = currentState ?? (await hydrateFocusShieldStateUnlocked(nowMs));
  const normalizedSchedules = deduplicateSchedulesLastWins(
    nextSchedules
      .map((item) => normalizeSchedule(item))
      .filter((item): item is FocusSchedule => item !== null)
  );

  if (violatesActiveStrictSchedule(base, normalizedSchedules, nowMs)) {
    return {
      state: base,
      syncResult: { synced: false, osScheduledCount: 0 },
      blockedByStrictMode: true,
      reason: 'STRICT_MODE_ENABLED',
    };
  }

  const saved = await writeFocusShieldStateUnlocked(
    {
      ...base,
      schedules: normalizedSchedules,
    },
    nowMs
  );

  const syncResult = await shield.syncSchedules(toNativeSchedulePayloads(saved));
  return { state: saved, syncResult };
}

export async function saveAndSyncSchedules(
  nextSchedules: FocusSchedule[],
  shield: NativeShieldService = nativeShieldService,
  currentState?: FocusShieldState
): Promise<ScheduleMutationOutcome> {
  return withStoreLock(() => saveAndSyncSchedulesUnlocked(nextSchedules, shield, currentState));
}

export async function upsertFocusSchedule(
  schedule: FocusSchedule,
  shield: NativeShieldService = nativeShieldService,
  currentState?: FocusShieldState,
  options?: { preserveExistingActivation?: boolean }
): Promise<ScheduleMutationOutcome> {
  return withStoreLock(async () => {
    const nowMs = Date.now();
    const base = currentState ?? (await hydrateFocusShieldStateUnlocked(nowMs));
    const normalized = normalizeSchedule(schedule);
    if (!normalized) {
      const syncResult = await shield.syncSchedules(toNativeSchedulePayloads(base));
      return { state: base, syncResult };
    }

    const existing = base.schedules.find((s) => s.id === normalized.id);
    const merged: FocusSchedule =
      existing && options?.preserveExistingActivation
        ? {
            ...normalized,
            enabled: existing.enabled,
            blockedAppIds: [...existing.blockedAppIds],
          }
        : normalized;

    const nextSchedules = existing
      ? base.schedules.map((s) => (s.id === merged.id ? merged : s))
      : [...base.schedules, merged];

    return saveAndSyncSchedulesUnlocked(nextSchedules, shield, base);
  });
}

export async function toggleFocusSchedule(
  scheduleId: string,
  enabled?: boolean,
  shield: NativeShieldService = nativeShieldService,
  currentState?: FocusShieldState
): Promise<ScheduleMutationOutcome> {
  return withStoreLock(async () => {
    const nowMs = Date.now();
    const base = currentState ?? (await hydrateFocusShieldStateUnlocked(nowMs));
    const nextSchedules = base.schedules.map((s) =>
      s.id === scheduleId
        ? {
            ...s,
            enabled: enabled !== undefined ? enabled : !s.enabled,
          }
        : s
    );
    return saveAndSyncSchedulesUnlocked(nextSchedules, shield, base);
  });
}

export async function deleteFocusSchedule(
  scheduleId: string,
  shield: NativeShieldService = nativeShieldService,
  currentState?: FocusShieldState
): Promise<ScheduleMutationOutcome> {
  return withStoreLock(async () => {
    const nowMs = Date.now();
    const base = currentState ?? (await hydrateFocusShieldStateUnlocked(nowMs));
    const nextSchedules = base.schedules.filter((s) => s.id !== scheduleId);
    return saveAndSyncSchedulesUnlocked(nextSchedules, shield, base);
  });
}

export async function setSelectedAppIds(
  appIds: string[],
  shield: NativeShieldService = nativeShieldService,
  currentState?: FocusShieldState
): Promise<ScheduleMutationOutcome> {
  return withStoreLock(async () => {
    const nowMs = Date.now();
    const base = currentState ?? (await hydrateFocusShieldStateUnlocked(nowMs));
    const nextSelectedAppIds = sanitizeStringArray(appIds);

    if (violatesStrictAppSelectionChange(base, nextSelectedAppIds, nowMs)) {
      return {
        state: base,
        syncResult: { synced: false, osScheduledCount: 0 },
        blockedByStrictMode: true,
        reason: 'STRICT_MODE_ENABLED',
      };
    }

    const saved = await writeFocusShieldStateUnlocked(
      {
        ...base,
        selectedAppIds: nextSelectedAppIds,
      },
      nowMs
    );
    const syncResult = await shield.syncSchedules(toNativeSchedulePayloads(saved));
    return { state: saved, syncResult };
  });
}

export async function toggleSelectedAppId(
  appId: string,
  shield: NativeShieldService = nativeShieldService,
  nowMs?: number
): Promise<ScheduleMutationOutcome> {
  return withStoreLock(async () => {
    const effectiveNowMs = nowMs ?? Date.now();
    const base = await hydrateFocusShieldStateUnlocked(effectiveNowMs);
    const trimmed = appId.trim();
    const exists = base.selectedAppIds.includes(trimmed);
    const nextSelectedAppIds = sanitizeStringArray(
      exists
        ? base.selectedAppIds.filter((id) => id !== trimmed)
        : trimmed
          ? [...base.selectedAppIds, trimmed]
          : base.selectedAppIds
    );

    if (violatesStrictAppSelectionChange(base, nextSelectedAppIds, effectiveNowMs)) {
      return {
        state: base,
        syncResult: { synced: false, osScheduledCount: 0 },
        blockedByStrictMode: true,
        reason: 'STRICT_MODE_ENABLED',
      };
    }

    const saved = await writeFocusShieldStateUnlocked(
      {
        ...base,
        selectedAppIds: nextSelectedAppIds,
      },
      effectiveNowMs
    );
    const syncResult = await shield.syncSchedules(toNativeSchedulePayloads(saved));
    return { state: saved, syncResult };
  });
}

export async function applyAppPickerSelection(
  pickerResult: AppPickerResult,
  shield: NativeShieldService = nativeShieldService,
  currentState?: FocusShieldState
): Promise<ScheduleMutationOutcome> {
  return withStoreLock(async () => {
    const nowMs = Date.now();
    const base = currentState ?? (await hydrateFocusShieldStateUnlocked(nowMs));

    if (pickerResult.cancelled) {
      return {
        state: base,
        syncResult: { synced: false, osScheduledCount: 0 },
      };
    }

    const pickedIds = pickerResult.selectedApps
      .map((app) => app.id.trim())
      .filter((id) => id.length > 0);

    const nextIosSelection: IosAppSelectionMeta = normalizeIosSelection({
      selectionToken: pickerResult.selectionToken ?? null,
      selectionCount: pickerResult.selectionCount,
      selectedApps: pickerResult.selectedApps,
    });

    const isExplicitEmptyClear =
      nextIosSelection.selectedApps.length === 0 &&
      nextIosSelection.selectionCount === 0 &&
      !nextIosSelection.selectionToken;

    const nextSelectedIds =
      pickedIds.length > 0
        ? sanitizeStringArray(pickedIds)
        : isExplicitEmptyClear
          ? []
          : base.selectedAppIds;

    if (violatesStrictAppSelectionChange(base, nextSelectedIds, nowMs, nextIosSelection)) {
      return {
        state: base,
        syncResult: { synced: false, osScheduledCount: 0 },
        blockedByStrictMode: true,
        reason: 'STRICT_MODE_ENABLED',
      };
    }

    const saved = await writeFocusShieldStateUnlocked(
      {
        ...base,
        selectedAppIds: nextSelectedIds,
        iosSelection: nextIosSelection,
      },
      nowMs
    );

    const syncResult = await shield.syncSchedules(toNativeSchedulePayloads(saved));
    return { state: saved, syncResult };
  });
}

export interface StartFocusSessionInput {
  durationMinutes?: number;
  strictMode?: boolean;
  blockedAppIds?: string[];
  soundscapeId?: SoundscapeId;
  label?: string;
}

export interface StartFocusSessionOutcome {
  started: boolean;
  reason?: string;
  state: FocusShieldState;
  session: FocusSessionRecord | null;
  nativeResult?: StartBlockingSessionResult;
}

export async function startFocusSession(
  input: StartFocusSessionInput = {},
  shield: NativeShieldService = nativeShieldService,
  currentState?: FocusShieldState
): Promise<StartFocusSessionOutcome> {
  return withStoreLock(async () => {
    const nowMs = Date.now();
    const base = currentState ?? (await hydrateFocusShieldStateUnlocked(nowMs));

    if (base.activeSession) {
      return {
        started: false,
        reason: 'SESSION_ALREADY_ACTIVE',
        state: base,
        session: base.activeSession,
      };
    }

    const durationMinutes = clampInt(
      input.durationMinutes ?? base.selectedDurationMin,
      1,
      720,
      base.selectedDurationMin
    );
    const strictMode = input.strictMode ?? base.strictMode;
    const soundscapeId =
      input.soundscapeId && VALID_SOUNDSCAPES.has(input.soundscapeId)
        ? input.soundscapeId
        : base.selectedSoundscape;
    const blockedAppIds =
      input.blockedAppIds !== undefined
        ? sanitizeStringArray(input.blockedAppIds)
        : [...base.selectedAppIds];

    const sessionId = generateSessionId(nowMs);
    const endTimestampMs = nowMs + durationMinutes * 60_000;

    const nativeResult = await shield.startBlockingSession({
      sessionId,
      durationMinutes,
      endTimestampMs,
      strictMode,
      blockedAppIds,
      ...(input.label ? { label: input.label } : {}),
    });

    const session: FocusSessionRecord = {
      sessionId,
      ...(input.label ? { label: input.label } : {}),
      startTimestampMs: nowMs,
      plannedEndTimestampMs: endTimestampMs,
      endTimestampMs: null,
      plannedMin: durationMinutes,
      verifiedFocusSeconds: 0,
      pausedAccumulatedMs: 0,
      pauseStartedAtMs: null,
      pausedUntilMs: null,
      strictMode,
      blockedAppIds,
      soundscapeId,
      osEnforced: Boolean(nativeResult.osEnforced),
      ...(nativeResult.reason ? { fallbackReason: nativeResult.reason } : {}),
      blockedAttemptCount: 0,
      lastBlockedTimestampMs: null,
      status: 'active',
    };

    const saved = await writeFocusShieldStateUnlocked(
      {
        ...base,
        selectedDurationMin: durationMinutes,
        strictMode,
        selectedSoundscape: soundscapeId,
        activeSession: session,
      },
      nowMs
    );

    return {
      started: true,
      state: saved,
      session: saved.activeSession,
      nativeResult,
    };
  });
}

export interface PauseFocusSessionOutcome {
  paused: boolean;
  reason?: string;
  state: FocusShieldState;
}

export async function pauseFocusSession(
  pauseMinutes = 5,
  shield: NativeShieldService = nativeShieldService,
  currentState?: FocusShieldState
): Promise<PauseFocusSessionOutcome> {
  return withStoreLock(async () => {
    const nowMs = Date.now();
    const base =
      currentState ?? (await hydrateFocusShieldStateUnlocked(nowMs, { autoFinalizeExpired: false }));
    const active = base.activeSession;

    if (!active || active.status !== 'active') {
      return {
        paused: false,
        reason: 'NO_ACTIVE_SESSION',
        state: base,
      };
    }

    if (nowMs >= active.plannedEndTimestampMs) {
      const { finalized, updatedActive } = finalizeExpiredSession(active, nowMs);
      if (active.osEnforced) {
        await shield.stopBlockingSession({ sessionId: active.sessionId });
      }
      const nextSessions = finalized
        ? deduplicateSessionsFirstWins([finalized, ...base.sessions]).slice(0, MAX_STORED_SESSIONS)
        : base.sessions;
      const saved = await writeFocusShieldStateUnlocked(
        {
          ...base,
          activeSession: updatedActive,
          sessions: nextSessions,
        },
        nowMs
      );
      return {
        paused: false,
        reason: 'SESSION_ALREADY_EXPIRED',
        state: saved,
      };
    }

    if (active.strictMode) {
      return {
        paused: false,
        reason: 'STRICT_MODE_ENABLED',
        state: base,
      };
    }

    const clampedPauseMin = clampInt(pauseMinutes, 1, 60, 5);
    const pauseDurationMs = clampedPauseMin * 60_000;
    const stopRes = await shield.stopBlockingSession({ sessionId: active.sessionId });

    const updatedSession: FocusSessionRecord = {
      ...active,
      status: 'paused',
      osEnforced: false,
      pauseStartedAtMs: nowMs,
      pausedUntilMs: nowMs + pauseDurationMs,
      plannedEndTimestampMs: active.plannedEndTimestampMs + pauseDurationMs,
      blockedAttemptCount: Math.max(
        active.blockedAttemptCount,
        stopRes.blockedAttemptCount ?? 0
      ),
    };

    const saved = await writeFocusShieldStateUnlocked(
      {
        ...base,
        activeSession: updatedSession,
      },
      nowMs
    );

    return {
      paused: true,
      state: saved,
    };
  });
}

export interface ResumeFocusSessionOutcome {
  resumed: boolean;
  reason?: string;
  state: FocusShieldState;
}

export async function resumeFocusSession(
  shield: NativeShieldService = nativeShieldService,
  currentState?: FocusShieldState
): Promise<ResumeFocusSessionOutcome> {
  return withStoreLock(async () => {
    const nowMs = Date.now();
    const base =
      currentState ?? (await hydrateFocusShieldStateUnlocked(nowMs, { autoFinalizeExpired: false }));
    const active = base.activeSession;

    if (!active || active.status !== 'paused') {
      return {
        resumed: false,
        reason: 'NOT_PAUSED',
        state: base,
      };
    }

    if (nowMs >= active.plannedEndTimestampMs) {
      const { finalized, updatedActive } = finalizeExpiredSession(active, nowMs);
      let finalizedWithAttempts = finalized;
      if (active.osEnforced) {
        const stopRes = await shield.stopBlockingSession({ sessionId: active.sessionId });
        if (finalizedWithAttempts) {
          finalizedWithAttempts = {
            ...finalizedWithAttempts,
            blockedAttemptCount: Math.max(
              finalizedWithAttempts.blockedAttemptCount,
              stopRes.blockedAttemptCount ?? 0
            ),
          };
        }
      }
      const nextSessions = finalizedWithAttempts
        ? deduplicateSessionsFirstWins([finalizedWithAttempts, ...base.sessions]).slice(
            0,
            MAX_STORED_SESSIONS
          )
        : base.sessions;
      const saved = await writeFocusShieldStateUnlocked(
        {
          ...base,
          activeSession: updatedActive,
          sessions: nextSessions,
        },
        nowMs
      );
      return {
        resumed: false,
        reason: 'SESSION_ALREADY_EXPIRED',
        state: saved,
      };
    }

    const pauseStart = active.pauseStartedAtMs ?? nowMs;
    const actualPauseMs = Math.max(0, nowMs - pauseStart);
    const nextPausedAccumulatedMs = active.pausedAccumulatedMs + actualPauseMs;
    const nextPlannedEndTimestampMs =
      active.startTimestampMs + active.plannedMin * 60_000 + nextPausedAccumulatedMs;
    const remainingMs = Math.max(60_000, nextPlannedEndTimestampMs - nowMs);
    const remainingMinutes = Math.max(1, Math.ceil(remainingMs / 60_000));

    const nativeResult = await shield.startBlockingSession({
      sessionId: active.sessionId,
      durationMinutes: remainingMinutes,
      endTimestampMs: nextPlannedEndTimestampMs,
      strictMode: active.strictMode,
      blockedAppIds: active.blockedAppIds,
      ...(active.label ? { label: active.label } : {}),
    });

    const updatedSession: FocusSessionRecord = {
      ...active,
      status: 'active',
      osEnforced: Boolean(nativeResult.osEnforced),
      ...(nativeResult.reason ? { fallbackReason: nativeResult.reason } : {}),
      pausedAccumulatedMs: nextPausedAccumulatedMs,
      pauseStartedAtMs: null,
      pausedUntilMs: null,
      plannedEndTimestampMs: nextPlannedEndTimestampMs,
    };

    const saved = await writeFocusShieldStateUnlocked(
      {
        ...base,
        activeSession: updatedSession,
      },
      nowMs
    );

    return {
      resumed: true,
      state: saved,
    };
  });
}

export interface StopFocusSessionOutcome {
  stopped: boolean;
  reason?: string;
  state: FocusShieldState;
  finalizedSession: FocusSessionRecord | null;
}

async function stopFocusSessionUnlocked(
  reason: 'completed' | 'cancelled' | 'interrupted' = 'cancelled',
  shield: NativeShieldService = nativeShieldService,
  currentState?: FocusShieldState,
  force = false
): Promise<StopFocusSessionOutcome> {
  const nowMs = Date.now();
  const base =
    currentState ?? (await hydrateFocusShieldStateUnlocked(nowMs, { autoFinalizeExpired: false }));
  const active = base.activeSession;

  if (!active) {
    return {
      stopped: false,
      reason: 'NO_ACTIVE_SESSION',
      state: base,
      finalizedSession: null,
    };
  }

  if (active.status === 'paused' && nowMs >= active.plannedEndTimestampMs) {
    const { finalized } = finalizeExpiredSession(active, nowMs);
    const stopRes = await shield.stopBlockingSession({ sessionId: active.sessionId });
    const finalizedSession: FocusSessionRecord = finalized
      ? {
          ...finalized,
          blockedAttemptCount: Math.max(
            finalized.blockedAttemptCount,
            stopRes.blockedAttemptCount ?? 0
          ),
        }
      : {
          ...active,
          status: 'interrupted',
          osEnforced: false,
          endTimestampMs: active.pauseStartedAtMs ?? Math.min(nowMs, active.plannedEndTimestampMs),
          verifiedFocusSeconds: 0,
          pauseStartedAtMs: null,
          pausedUntilMs: null,
          blockedAttemptCount: Math.max(
            active.blockedAttemptCount,
            stopRes.blockedAttemptCount ?? 0
          ),
        };

    const saved = await writeFocusShieldStateUnlocked(
      {
        ...base,
        activeSession: null,
        sessions: deduplicateSessionsFirstWins([finalizedSession, ...base.sessions]).slice(
          0,
          MAX_STORED_SESSIONS
        ),
      },
      nowMs
    );

    return {
      stopped: true,
      state: saved,
      finalizedSession,
    };
  }

  if (
    active.strictMode &&
    !force &&
    (reason === 'cancelled' ||
      (reason === 'completed' && nowMs < active.plannedEndTimestampMs))
  ) {
    return {
      stopped: false,
      reason: 'STRICT_MODE_ENABLED',
      state: base,
      finalizedSession: null,
    };
  }

  const effectiveStatus: FocusSessionStatus =
    !active.strictMode && reason === 'completed' && nowMs < active.plannedEndTimestampMs
      ? 'cancelled'
      : reason;

  const stopRes = await shield.stopBlockingSession({ sessionId: active.sessionId });

  const extraPausedMs =
    active.status === 'paused' && active.pauseStartedAtMs !== null
      ? Math.max(0, nowMs - active.pauseStartedAtMs)
      : 0;
  const totalPausedMs = active.pausedAccumulatedMs + extraPausedMs;

  const effectiveEndMs =
    effectiveStatus === 'completed' ? Math.min(nowMs, active.plannedEndTimestampMs) : nowMs;
  const activeElapsedMs = Math.max(0, effectiveEndMs - active.startTimestampMs - totalPausedMs);
  const verifiedFocusSeconds = Math.min(
    active.plannedMin * 60,
    Math.max(0, Math.round(activeElapsedMs / 1000))
  );

  const finalizedSession: FocusSessionRecord = {
    ...active,
    status: effectiveStatus,
    endTimestampMs: effectiveEndMs,
    verifiedFocusSeconds,
    pausedAccumulatedMs: totalPausedMs,
    pauseStartedAtMs: null,
    pausedUntilMs: null,
    blockedAttemptCount: Math.max(
      active.blockedAttemptCount,
      stopRes.blockedAttemptCount ?? 0
    ),
  };

  const saved = await writeFocusShieldStateUnlocked(
    {
      ...base,
      activeSession: null,
      sessions: deduplicateSessionsFirstWins([finalizedSession, ...base.sessions]).slice(
        0,
        MAX_STORED_SESSIONS
      ),
    },
    nowMs
  );

  return {
    stopped: true,
    state: saved,
    finalizedSession,
  };
}

export async function stopFocusSession(
  reason: 'completed' | 'cancelled' | 'interrupted' = 'cancelled',
  shield: NativeShieldService = nativeShieldService,
  currentState?: FocusShieldState,
  force = false
): Promise<StopFocusSessionOutcome> {
  return withStoreLock(() => stopFocusSessionUnlocked(reason, shield, currentState, force));
}

export async function reconcileActiveSessionWithNative(
  shield: NativeShieldService = nativeShieldService,
  _currentState?: FocusShieldState
): Promise<{ state: FocusShieldState; nativeStatus: BlockingStatusResult }> {
  const initialNowMs = Date.now();
  const { initialBase, hadPersistedAtStart, startWipeEpoch } = await withStoreLock(async () => {
    const { state, hasPersisted } = await hydrateFocusShieldStateWithPresenceUnlocked(
      initialNowMs,
      { autoFinalizeExpired: false }
    );
    return {
      initialBase: state,
      hadPersistedAtStart: hasPersisted,
      startWipeEpoch: wipeEpoch,
    };
  });

  const nativeStatus = await shield.getBlockingStatus();

  return withStoreLock(async () => {
    const commitNowMs = Date.now();
    const latestPersisted = await readPersistedStateIfExistsUnlocked(commitNowMs, {
      autoFinalizeExpired: false,
    });

    // Storage-truth invariant: if storage has no persisted state (never persisted,
    // wiped via clearFocusShieldStorage/wipeAllUserData, or cleared externally),
    // NEVER resurrect in-memory state.
    if (!latestPersisted) {
      return { state: createDefaultFocusShieldState(commitNowMs), nativeStatus };
    }

    // If a wipe + restart occurred while getBlockingStatus() was in-flight,
    // return the post-wipe persisted state untouched without applying pre-wipe nativeStatus.
    if (wipeEpoch !== startWipeEpoch) {
      return { state: latestPersisted, nativeStatus };
    }

    const base = latestPersisted;
    const active = base.activeSession;
    if (!active) {
      return { state: base, nativeStatus };
    }
    if (
      !hadPersistedAtStart ||
      !initialBase.activeSession ||
      active.sessionId !== initialBase.activeSession.sessionId ||
      active.startTimestampMs !== initialBase.activeSession.startTimestampMs ||
      active.plannedEndTimestampMs !== initialBase.activeSession.plannedEndTimestampMs
    ) {
      return { state: base, nativeStatus };
    }

    const mergedAttemptCount = Math.max(
      active.blockedAttemptCount,
      nativeStatus.blockedAttemptCount
    );
    const mergedLastBlockedMs =
      nativeStatus.lastBlockedTimestampMs !== undefined
        ? Math.max(active.lastBlockedTimestampMs ?? 0, nativeStatus.lastBlockedTimestampMs)
        : active.lastBlockedTimestampMs;

    const nextOsEnforced =
      active.status === 'active' && commitNowMs < active.plannedEndTimestampMs
        ? nativeStatus.active
          ? Boolean(nativeStatus.osEnforced)
          : false
        : nativeStatus.active
          ? Boolean(nativeStatus.osEnforced)
          : active.osEnforced;

    const updatedActive: FocusSessionRecord = {
      ...active,
      osEnforced: nextOsEnforced,
      blockedAttemptCount: mergedAttemptCount,
      lastBlockedTimestampMs: mergedLastBlockedMs,
    };

    const intermediateState: FocusShieldState = {
      ...base,
      activeSession: updatedActive,
    };

    if (updatedActive.status === 'active' && commitNowMs >= updatedActive.plannedEndTimestampMs) {
      const completed = await stopFocusSessionUnlocked('completed', shield, intermediateState);
      return { state: completed.state, nativeStatus };
    }

    if (
      (updatedActive.status === 'paused' && commitNowMs >= updatedActive.plannedEndTimestampMs) ||
      (updatedActive.status !== 'active' && updatedActive.status !== 'paused')
    ) {
      const { finalized, updatedActive: nextActive } = finalizeExpiredSession(
        updatedActive,
        commitNowMs
      );
      const stopRes = await shield.stopBlockingSession({ sessionId: updatedActive.sessionId });
      const finalizedWithAttempts = finalized
        ? {
            ...finalized,
            blockedAttemptCount: Math.max(
              finalized.blockedAttemptCount,
              stopRes.blockedAttemptCount ?? 0
            ),
          }
        : null;
      const nextSessions = finalizedWithAttempts
        ? deduplicateSessionsFirstWins([finalizedWithAttempts, ...base.sessions]).slice(
            0,
            MAX_STORED_SESSIONS
          )
        : base.sessions;
      const saved = await writeFocusShieldStateUnlocked(
        {
          ...intermediateState,
          activeSession: nextActive,
          sessions: nextSessions,
        },
        commitNowMs
      );
      return { state: saved, nativeStatus };
    }

    const saved = await writeFocusShieldStateUnlocked(intermediateState, commitNowMs);
    return { state: saved, nativeStatus };
  });
}

function startOfLocalDayMs(timestampMs: number): number {
  const d = new Date(timestampMs);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function getLiveActiveFocusSeconds(session: FocusSessionRecord, nowMs: number): number {
  if (session.status !== 'active' && session.status !== 'paused') {
    return 0;
  }
  const effectiveNowMs =
    session.status === 'paused' && session.pauseStartedAtMs !== null
      ? Math.min(nowMs, session.pauseStartedAtMs)
      : nowMs;
  const elapsedMs = Math.max(
    0,
    Math.min(effectiveNowMs, session.plannedEndTimestampMs) -
      session.startTimestampMs -
      session.pausedAccumulatedMs
  );
  return Math.min(session.plannedMin * 60, Math.max(0, Math.round(elapsedMs / 1000)));
}

export function computeFocusMetrics(
  state: FocusShieldState,
  nowMs = Date.now()
): FocusMetricsSummary {
  const todayStartMs = startOfLocalDayMs(nowMs);
  const sevenDaysStartMs = todayStartMs - 6 * 86_400_000;

  let verifiedFocusSecondsToday = 0;
  let verifiedFocusSeconds7d = 0;
  let verifiedFocusSecondsTotal = 0;
  let completedSessionsToday = 0;
  let completedSessionsTotal = 0;
  let cancelledSessionsTotal = 0;
  let interruptedSessionsTotal = 0;
  let osEnforcedSessionsTotal = 0;
  let blockedAttemptsToday = 0;
  let blockedAttemptsTotal = 0;

  const seenSessionIds = new Set<string>();

  for (const session of state.sessions) {
    if (seenSessionIds.has(session.sessionId)) {
      continue;
    }
    seenSessionIds.add(session.sessionId);

    const refTimestamp = session.endTimestampMs ?? session.startTimestampMs;
    const isToday = refTimestamp >= todayStartMs;
    const isLast7d = refTimestamp >= sevenDaysStartMs;

    verifiedFocusSecondsTotal += session.verifiedFocusSeconds;
    blockedAttemptsTotal += session.blockedAttemptCount;

    if (isLast7d) {
      verifiedFocusSeconds7d += session.verifiedFocusSeconds;
    }
    if (isToday) {
      verifiedFocusSecondsToday += session.verifiedFocusSeconds;
      blockedAttemptsToday += session.blockedAttemptCount;
    }

    if (session.osEnforced) {
      osEnforcedSessionsTotal += 1;
    }

    if (session.status === 'completed') {
      completedSessionsTotal += 1;
      if (isToday) {
        completedSessionsToday += 1;
      }
    } else if (session.status === 'cancelled') {
      cancelledSessionsTotal += 1;
    } else if (session.status === 'interrupted') {
      interruptedSessionsTotal += 1;
    }
  }

  if (state.activeSession) {
    const active = state.activeSession;
    const isNonTerminal = active.status === 'active' || active.status === 'paused';
    if (isNonTerminal && !seenSessionIds.has(active.sessionId)) {
      const liveSeconds = getLiveActiveFocusSeconds(active, nowMs);
      verifiedFocusSecondsTotal += liveSeconds;
      blockedAttemptsTotal += active.blockedAttemptCount;

      if (active.startTimestampMs >= sevenDaysStartMs) {
        verifiedFocusSeconds7d += liveSeconds;
      }
      if (active.startTimestampMs >= todayStartMs) {
        verifiedFocusSecondsToday += liveSeconds;
        blockedAttemptsToday += active.blockedAttemptCount;
      }
    }
  }

  const finishedCount =
    completedSessionsTotal + cancelledSessionsTotal + interruptedSessionsTotal;
  const completionRatePercent =
    finishedCount === 0 ? null : Math.round((completedSessionsTotal / finishedCount) * 100);

  const activeScheduleCount = state.schedules.filter((s) => s.enabled).length;

  return {
    verifiedFocusSecondsToday,
    verifiedFocusSeconds7d,
    verifiedFocusSecondsTotal,
    completedSessionsToday,
    completedSessionsTotal,
    cancelledSessionsTotal,
    interruptedSessionsTotal,
    completionRatePercent,
    osEnforcedSessionsTotal,
    blockedAttemptsToday,
    blockedAttemptsTotal,
    activeScheduleCount,
  };
}

export function isScheduleActiveAt(schedule: FocusSchedule, now = new Date()): boolean {
  if (!schedule.enabled) {
    return false;
  }

  const startMinutes = schedule.startHour * 60 + schedule.startMinute;
  const endMinutes = schedule.endHour * 60 + schedule.endMinute;
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const todayDay = now.getDay();

  if (startMinutes === endMinutes) {
    return schedule.daysOfWeek.includes(todayDay);
  }

  if (startMinutes < endMinutes) {
    return (
      schedule.daysOfWeek.includes(todayDay) &&
      currentMinutes >= startMinutes &&
      currentMinutes < endMinutes
    );
  }

  // Overnight window (e.g., 22:30 -> 07:00)
  const yesterdayDay = (todayDay + 6) % 7;
  if (currentMinutes >= startMinutes) {
    return schedule.daysOfWeek.includes(todayDay);
  }
  if (currentMinutes < endMinutes) {
    return schedule.daysOfWeek.includes(yesterdayDay);
  }
  return false;
}

export function formatDurationSummary(totalSeconds: number, locale: 'tr' | 'en' = 'en'): string {
  const safeSeconds = Math.max(0, Math.round(totalSeconds));
  const totalMinutes = Math.floor(safeSeconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (locale === 'tr') {
    if (hours > 0 && minutes > 0) return `${hours} sa ${minutes} dk`;
    if (hours > 0) return `${hours} sa`;
    return `${minutes} dk`;
  }

  if (hours > 0 && minutes > 0) return `${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h`;
  return `${minutes}m`;
}

export function formatCountdownClock(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}
