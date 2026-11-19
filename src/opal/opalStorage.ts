import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Preferences } from '@capacitor/preferences';
import {
  CRYSTAL_GEMS_CATALOG,
  DEFAULT_OPAL_SCHEDULES,
  DISTRACTING_APPS_CATALOG,
  FOCUS_DURATION_OPTIONS,
  SOUNDSCAPE_OPTIONS,
  type ActiveFocusBlockSession,
  type CrystalGemId,
  type DistractingAppId,
  type FocusDurationMinutes,
  type OpalDailyComputedMetrics,
  type OpalPersistedState,
  type OpalScheduleRoutine,
  type ProtectionDifficulty,
  type SchedulePresetId,
  type SoundscapeId,
} from './opalTypes';

const OPAL_STORAGE_KEY = 'atentia_opal_focus_v1';

export const OPAL_NOTIFICATION_IDS = {
  FOCUS_BLOCK_COMPLETE: 601,
  ROUTINE_MORNING: 611,
  ROUTINE_DEEP_WORK: 612,
  ROUTINE_EVENING: 613,
  ROUTINE_NIGHT_SLEEP: 614,
} as const;

const VALID_APP_IDS = new Set<DistractingAppId>(
  DISTRACTING_APPS_CATALOG.map((a) => a.id)
);
const VALID_DURATIONS = new Set<FocusDurationMinutes>(
  FOCUS_DURATION_OPTIONS.map((d) => d.minutes)
);
const VALID_SOUNDSCAPES = new Set<SoundscapeId>(
  SOUNDSCAPE_OPTIONS.map((s) => s.id)
);
const VALID_GEMS = new Set<CrystalGemId>(
  CRYSTAL_GEMS_CATALOG.map((g) => g.id)
);

export function getTodayDateKey(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isCapturePreviewMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    return Boolean(params.get('atentia_capture_scene'));
  } catch {
    return false;
  }
}

export function createDefaultOpalState(captureShowcase = false): OpalPersistedState {
  const schedules: OpalScheduleRoutine[] = DEFAULT_OPAL_SCHEDULES.map((item) => ({
    ...item,
  }));

  return {
    version: 1,
    lastDateKey: getTodayDateKey(),
    baselineDailyMinutes: 252,
    dailyTargetSavedMinutes: 90,
    selectedApps: ['INSTAGRAM', 'TIKTOK', 'YOUTUBE_SHORTS', 'REELS_EXPLORE'],
    selectedDifficulty: 'NORMAL',
    selectedDuration: 45,
    selectedSoundscape: 'BROWN_NOISE',
    reclaimedMinutesToday: 0,
    totalReclaimedMinutes: captureShowcase ? 620 : 88,
    urgesResistedToday: captureShowcase ? 2 : 0,
    urgesResistedTotal: captureShowcase ? 5 : 1,
    completedBlocksToday: captureShowcase ? 1 : 0,
    completedBlocksCount: captureShowcase ? 2 : 0,
    equippedGemId: captureShowcase ? 'SAPPHIRE_DEPTH' : 'QUARTZ_SPARK',
    schedules,
    activeSession: null,
  };
}

function sanitizeSchedules(raw: unknown): OpalScheduleRoutine[] {
  if (!Array.isArray(raw)) {
    return DEFAULT_OPAL_SCHEDULES.map((item) => ({ ...item }));
  }

  const byId = new Map<SchedulePresetId, Record<string, unknown>>();
  for (const entry of raw) {
    if (entry && typeof entry === 'object' && 'id' in entry) {
      const rec = entry as Record<string, unknown>;
      if (typeof rec.id === 'string') {
        byId.set(rec.id as SchedulePresetId, rec);
      }
    }
  }

  return DEFAULT_OPAL_SCHEDULES.map((preset) => {
    const saved = byId.get(preset.id);
    if (!saved) return { ...preset };

    const startTime =
      typeof saved.startTime === 'string' && /^\d{2}:\d{2}$/.test(saved.startTime)
        ? saved.startTime
        : preset.startTime;
    const endTime =
      typeof saved.endTime === 'string' && /^\d{2}:\d{2}$/.test(saved.endTime)
        ? saved.endTime
        : preset.endTime;
    const enabled =
      typeof saved.enabled === 'boolean' ? saved.enabled : preset.enabled;
    const difficulty: ProtectionDifficulty =
      saved.difficulty === 'DEEP_LOCK' || saved.difficulty === 'NORMAL'
        ? saved.difficulty
        : preset.difficulty;
    const daysMode =
      saved.daysMode === 'WEEKDAYS' || saved.daysMode === 'DAILY'
        ? saved.daysMode
        : preset.daysMode;

    return {
      ...preset,
      startTime,
      endTime,
      enabled,
      difficulty,
      daysMode,
    };
  });
}

function sanitizeActiveSession(raw: unknown): ActiveFocusBlockSession | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  if (
    typeof rec.sessionId !== 'string' ||
    typeof rec.startedAtEpochMs !== 'number' ||
    typeof rec.endsAtEpochMs !== 'number' ||
    typeof rec.durationMinutes !== 'number'
  ) {
    return null;
  }

  if (!VALID_DURATIONS.has(rec.durationMinutes as FocusDurationMinutes)) {
    return null;
  }

  const difficulty: ProtectionDifficulty =
    rec.difficulty === 'DEEP_LOCK' ? 'DEEP_LOCK' : 'NORMAL';
  const soundscapeId: SoundscapeId = VALID_SOUNDSCAPES.has(
    rec.soundscapeId as SoundscapeId
  )
    ? (rec.soundscapeId as SoundscapeId)
    : 'OFF';
  const shieldedApps: DistractingAppId[] = Array.isArray(rec.shieldedApps)
    ? rec.shieldedApps.filter((id): id is DistractingAppId =>
        VALID_APP_IDS.has(id as DistractingAppId)
      )
    : ['INSTAGRAM', 'TIKTOK'];

  const pausedUntilEpochMs =
    typeof rec.pausedUntilEpochMs === 'number' && rec.pausedUntilEpochMs > Date.now()
      ? rec.pausedUntilEpochMs
      : null;

  return {
    sessionId: rec.sessionId,
    startedAtEpochMs: rec.startedAtEpochMs,
    endsAtEpochMs: rec.endsAtEpochMs,
    pausedUntilEpochMs,
    durationMinutes: rec.durationMinutes as FocusDurationMinutes,
    difficulty,
    shieldedApps: shieldedApps.length > 0 ? shieldedApps : ['INSTAGRAM'],
    soundscapeId,
  };
}

function normalizeOpalState(parsed: Record<string, unknown>): OpalPersistedState {
  const fallback = createDefaultOpalState(false);
  const todayKey = getTodayDateKey();
  const savedDateKey =
    typeof parsed.lastDateKey === 'string' ? parsed.lastDateKey : todayKey;
  const isNewDay = savedDateKey !== todayKey;

  const selectedApps = Array.isArray(parsed.selectedApps)
    ? parsed.selectedApps.filter((id): id is DistractingAppId =>
        VALID_APP_IDS.has(id as DistractingAppId)
      )
    : fallback.selectedApps;

  const baselineDailyMinutes =
    typeof parsed.baselineDailyMinutes === 'number' &&
    Number.isFinite(parsed.baselineDailyMinutes)
      ? Math.min(660, Math.max(60, Math.round(parsed.baselineDailyMinutes)))
      : fallback.baselineDailyMinutes;

  const dailyTargetSavedMinutes =
    typeof parsed.dailyTargetSavedMinutes === 'number' &&
    Number.isFinite(parsed.dailyTargetSavedMinutes)
      ? Math.min(360, Math.max(30, Math.round(parsed.dailyTargetSavedMinutes)))
      : fallback.dailyTargetSavedMinutes;

  const selectedDifficulty: ProtectionDifficulty =
    parsed.selectedDifficulty === 'DEEP_LOCK' ? 'DEEP_LOCK' : 'NORMAL';

  const selectedDuration: FocusDurationMinutes = VALID_DURATIONS.has(
    parsed.selectedDuration as FocusDurationMinutes
  )
    ? (parsed.selectedDuration as FocusDurationMinutes)
    : fallback.selectedDuration;

  const selectedSoundscape: SoundscapeId = VALID_SOUNDSCAPES.has(
    parsed.selectedSoundscape as SoundscapeId
  )
    ? (parsed.selectedSoundscape as SoundscapeId)
    : fallback.selectedSoundscape;

  const equippedGemId: CrystalGemId = VALID_GEMS.has(
    parsed.equippedGemId as CrystalGemId
  )
    ? (parsed.equippedGemId as CrystalGemId)
    : fallback.equippedGemId;

  let reclaimedMinutesToday =
    !isNewDay && typeof parsed.reclaimedMinutesToday === 'number'
      ? Math.max(0, Math.round(parsed.reclaimedMinutesToday))
      : 0;

  let totalReclaimedMinutes =
    typeof parsed.totalReclaimedMinutes === 'number'
      ? Math.max(0, Math.round(parsed.totalReclaimedMinutes))
      : fallback.totalReclaimedMinutes;

  const urgesResistedToday =
    !isNewDay && typeof parsed.urgesResistedToday === 'number'
      ? Math.max(0, Math.round(parsed.urgesResistedToday))
      : 0;

  const urgesResistedTotal =
    typeof parsed.urgesResistedTotal === 'number'
      ? Math.max(1, Math.round(parsed.urgesResistedTotal))
      : fallback.urgesResistedTotal;

  let completedBlocksToday =
    !isNewDay && typeof parsed.completedBlocksToday === 'number'
      ? Math.max(0, Math.round(parsed.completedBlocksToday))
      : 0;

  let completedBlocksCount =
    typeof parsed.completedBlocksCount === 'number'
      ? Math.max(0, Math.round(parsed.completedBlocksCount))
      : fallback.completedBlocksCount;

  let activeSession = sanitizeActiveSession(parsed.activeSession);
  if (activeSession && activeSession.endsAtEpochMs <= Date.now()) {
    reclaimedMinutesToday += activeSession.durationMinutes;
    totalReclaimedMinutes += activeSession.durationMinutes;
    completedBlocksToday += 1;
    completedBlocksCount += 1;
    activeSession = null;
  }

  return {
    version: 1,
    lastDateKey: todayKey,
    baselineDailyMinutes,
    dailyTargetSavedMinutes,
    selectedApps: selectedApps.length > 0 ? selectedApps : fallback.selectedApps,
    selectedDifficulty,
    selectedDuration,
    selectedSoundscape,
    reclaimedMinutesToday,
    totalReclaimedMinutes,
    urgesResistedToday,
    urgesResistedTotal,
    completedBlocksToday,
    completedBlocksCount,
    equippedGemId,
    schedules: sanitizeSchedules(parsed.schedules),
    activeSession,
  };
}

export function loadOpalState(): OpalPersistedState {
  if (isCapturePreviewMode()) {
    return createDefaultOpalState(true);
  }
  if (typeof window === 'undefined') {
    return createDefaultOpalState(false);
  }
  try {
    const raw = window.localStorage.getItem(OPAL_STORAGE_KEY);
    if (!raw) {
      const fresh = createDefaultOpalState(false);
      saveOpalState(fresh);
      return fresh;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') {
      return createDefaultOpalState(false);
    }
    const normalized = normalizeOpalState(parsed as Record<string, unknown>);
    return normalized;
  } catch {
    return createDefaultOpalState(false);
  }
}

export async function hydrateOpalStateFromNativePreferences(): Promise<OpalPersistedState | null> {
  if (isCapturePreviewMode() || !Capacitor.isNativePlatform()) {
    return null;
  }
  try {
    const { value } = await Preferences.get({ key: OPAL_STORAGE_KEY });
    if (!value) return null;
    const parsed = JSON.parse(value) as unknown;
    if (!parsed || typeof parsed !== 'object') return null;
    const normalized = normalizeOpalState(parsed as Record<string, unknown>);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(OPAL_STORAGE_KEY, JSON.stringify(normalized));
    }
    return normalized;
  } catch {
    return null;
  }
}

export function saveOpalState(next: OpalPersistedState): void {
  if (isCapturePreviewMode()) return;
  const serialized = JSON.stringify(next);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(OPAL_STORAGE_KEY, serialized);
    } catch {
      // Ignore storage quota errors
    }
  }
  if (Capacitor.isNativePlatform()) {
    void Preferences.set({ key: OPAL_STORAGE_KEY, value: serialized }).catch(
      () => undefined
    );
  }
}

export function computeOpalDailyMetrics(
  state: OpalPersistedState
): OpalDailyComputedMetrics {
  const baselineMinutes = Math.max(60, state.baselineDailyMinutes);

  const rawScheduleSaved = state.schedules
    .filter((s) => s.enabled)
    .reduce((sum, s) => sum + s.estimatedSavedMin, 0);

  // Scale schedule savings gently with user's calibrated baseline (252 min = 1.0x reference)
  const baselineScale = baselineMinutes / 252;
  const scaledScheduleSaved = Math.round(rawScheduleSaved * baselineScale);

  const maxSaveable = Math.max(25, baselineMinutes - 24);
  const savedMinutesToday = Math.min(
    maxSaveable,
    scaledScheduleSaved + state.reclaimedMinutesToday
  );
  const withShieldMinutes = Math.max(15, baselineMinutes - savedMinutesToday);

  const reductionPercent = Math.min(
    88,
    Math.max(0, Math.round((savedMinutesToday / baselineMinutes) * 100))
  );

  const enabledSchedulesCount = state.schedules.filter((s) => s.enabled).length;
  const appCoverageBonus = state.selectedApps.length >= 3 ? 3 : 1;
  const activityBonus = Math.min(
    5,
    state.urgesResistedToday * 2 + state.completedBlocksToday * 3
  );
  const activeBlockBonus = state.activeSession ? 2 : 0;

  const focusScorePercent = Math.min(
    99,
    Math.max(
      68,
      82 +
        enabledSchedulesCount * 3 +
        appCoverageBonus +
        activityBonus +
        activeBlockBonus
    )
  );

  // Ring progress reflects daily time saved against target (capped cleanly between 0.08 and 1.0)
  const targetDenom = Math.max(45, state.dailyTargetSavedMinutes + 18);
  const ringProgressRatio = Math.min(
    1,
    Math.max(0.12, savedMinutesToday / targetDenom)
  );

  const totalMilestones = Math.max(
    1,
    state.urgesResistedTotal + state.completedBlocksCount
  );

  const unlockedGems = CRYSTAL_GEMS_CATALOG.filter(
    (g) => totalMilestones >= g.requiredMilestones
  );
  const nextGem =
    CRYSTAL_GEMS_CATALOG.find((g) => totalMilestones < g.requiredMilestones) ??
    null;

  return {
    savedMinutesToday,
    baselineMinutes,
    withShieldMinutes,
    focusScorePercent,
    reductionPercent,
    ringProgressRatio,
    unlockedGemsCount: unlockedGems.length,
    totalMilestones,
    nextGem,
  };
}

export function formatCompactDuration(
  totalMinutes: number,
  locale: 'tr' | 'en'
): string {
  const clamped = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(clamped / 60);
  const mins = clamped % 60;
  if (hours <= 0) {
    return locale === 'tr' ? `${mins}dk` : `${mins}m`;
  }
  return locale === 'tr' ? `${hours}s ${mins}dk` : `${hours}h ${mins}m`;
}

export function formatLongDailyAverage(
  totalMinutes: number,
  locale: 'tr' | 'en'
): string {
  const clamped = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(clamped / 60);
  const mins = clamped % 60;
  if (locale === 'tr') {
    if (hours <= 0) return `${mins} dk / gün`;
    return `${hours} sa ${mins} dk / gün`;
  }
  if (hours <= 0) return `${mins}m / day`;
  return `${hours}h ${mins}m / day`;
}

export function formatCountdownClock(remainingSeconds: number): string {
  const safe = Math.max(0, Math.floor(remainingSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function parseTimeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Math.min(23, Math.max(0, Number.parseInt(hStr ?? '0', 10) || 0));
  const m = Math.min(59, Math.max(0, Number.parseInt(mStr ?? '0', 10) || 0));
  return h * 60 + m;
}

export function isScheduleActiveNow(
  routine: OpalScheduleRoutine,
  now: Date = new Date()
): boolean {
  if (!routine.enabled) return false;
  if (routine.daysMode === 'WEEKDAYS') {
    const day = now.getDay();
    if (day === 0 || day === 6) return false;
  }

  const currentMin = now.getHours() * 60 + now.getMinutes();
  const startMin = parseTimeToMinutes(routine.startTime);
  const endMin = parseTimeToMinutes(routine.endTime);

  if (startMin === endMin) return true;
  if (startMin < endMin) {
    return currentMin >= startMin && currentMin < endMin;
  }
  // Overnight window (e.g., 22:30 -> 07:00)
  return currentMin >= startMin || currentMin < endMin;
}

export async function scheduleFocusBlockCompletionNotification(
  durationMinutes: number,
  locale: 'tr' | 'en'
): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') return;

    await LocalNotifications.cancel({
      notifications: [{ id: OPAL_NOTIFICATION_IDS.FOCUS_BLOCK_COMPLETE }],
    }).catch(() => undefined);

    await LocalNotifications.schedule({
      notifications: [
        {
          id: OPAL_NOTIFICATION_IDS.FOCUS_BLOCK_COMPLETE,
          title:
            locale === 'tr'
              ? 'Atentia Odak Kalkanı Tamamlandı 💎'
              : 'Atentia Focus Shield Complete 💎',
          body:
            locale === 'tr'
              ? `${durationMinutes} dakikalık kesintisiz odak bloğunu başarıyla tamamladın!`
              : `You completed your ${durationMinutes}-minute uninterrupted focus block!`,
          schedule: {
            at: new Date(Date.now() + durationMinutes * 60 * 1000),
            repeats: false,
            allowWhileIdle: false,
          },
        },
      ],
    });
  } catch {
    // Ignore on unsupported web/simulator environments
  }
}

export async function cancelFocusBlockCompletionNotification(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.cancel({
      notifications: [{ id: OPAL_NOTIFICATION_IDS.FOCUS_BLOCK_COMPLETE }],
    });
  } catch {
    // Ignore when unavailable
  }
}

function getRoutineNotificationId(id: SchedulePresetId): number {
  switch (id) {
    case 'MORNING_CLARITY':
      return OPAL_NOTIFICATION_IDS.ROUTINE_MORNING;
    case 'DEEP_WORK_STUDY':
      return OPAL_NOTIFICATION_IDS.ROUTINE_DEEP_WORK;
    case 'EVENING_FAMILY':
      return OPAL_NOTIFICATION_IDS.ROUTINE_EVENING;
    case 'NIGHT_SLEEP_SHIELD':
      return OPAL_NOTIFICATION_IDS.ROUTINE_NIGHT_SLEEP;
  }
}

export async function syncRoutineStartNotification(
  routine: OpalScheduleRoutine,
  locale: 'tr' | 'en'
): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const notifId = getRoutineNotificationId(routine.id);
  try {
    await LocalNotifications.cancel({
      notifications: [{ id: notifId }],
    }).catch(() => undefined);

    if (!routine.enabled) return;

    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') return;

    const [hStr, mStr] = routine.startTime.split(':');
    const hour = Math.min(23, Math.max(0, Number.parseInt(hStr ?? '8', 10) || 0));
    const minute = Math.min(59, Math.max(0, Number.parseInt(mStr ?? '0', 10) || 0));

    const title =
      locale === 'tr'
        ? `${routine.titleTr} Başladı 🛡️`
        : `${routine.titleEn} Active 🛡️`;
    const body =
      locale === 'tr'
        ? `${routine.startTime} – ${routine.endTime} odak rutini devrede. ${routine.subtitleTr}.`
        : `${routine.startTime} – ${routine.endTime} routine active. ${routine.subtitleEn}.`;

    await LocalNotifications.schedule({
      notifications: [
        {
          id: notifId,
          title,
          body,
          schedule: {
            on: { hour, minute },
            repeats: true,
            allowWhileIdle: false,
          },
        },
      ],
    });
  } catch {
    // Ignore when unavailable
  }
}
