import Dexie, { type Table } from 'dexie';
import { Preferences } from '@capacitor/preferences';
import { LocalNotifications } from '@capacitor/local-notifications';
import { clearFocusShieldStorage } from '../focus/focusShieldStore';
import { nativeShieldService } from '../services/nativeShieldService';
import type { RawTrialRecord } from '../types/battery';
import type {
  AssessmentSessionRecord,
  EntitlementCacheRecord,
  TelemetryLogRecord,
  UserProfileRecord,
} from '../types/scoring';
import type { ExerciseSessionRecord, ProtocolDayRecord } from '../types/protocol';

export const PRIMARY_PROFILE_ID = 'primary_user';

export class AtentiaDatabase extends Dexie {
  public userProfile!: Table<UserProfileRecord, string>;
  public assessmentSessions!: Table<AssessmentSessionRecord, string>;
  public rawTrials!: Table<RawTrialRecord, number>;
  public telemetryLogs!: Table<TelemetryLogRecord, string>;
  public protocolDays!: Table<ProtocolDayRecord, number>;
  public exerciseSessions!: Table<ExerciseSessionRecord, string>;
  public entitlementCache!: Table<EntitlementCacheRecord, string>;

  public constructor() {
    super('AtentiaClinicalDB_v1');
    this.version(1).stores({
      userProfile: 'id, ageBracket, locale, theme, createdAtIso',
      assessmentSessions: 'sessionId, createdAtEpochMs, weekIndex, compositeCii, primaryWeakAxis',
      rawTrials: '++id, sessionId, [sessionId+module], isCalibration',
      telemetryLogs: 'id, sessionId, createdAtEpochMs, source',
      protocolDays: 'dayNumber, isCompleted, completedAtEpochMs, assignedExerciseType',
      exerciseSessions: 'id, dayNumber, exerciseType, completedAtEpochMs',
      entitlementCache: 'id, isActive, lastVerifiedEpochMs, source',
    });
  }
}

export const db = new AtentiaDatabase();

function stripLegacyGamificationFields(
  record: UserProfileRecord & Record<string, unknown>
): UserProfileRecord {
  const {
    totalXp: _totalXp,
    currentStreak: _currentStreak,
    unlockedWorkoutDay: _unlockedWorkoutDay,
    lastCompletedWorkoutDay: _lastCompletedWorkoutDay,
    gameLevels: _gameLevels,
    gameHighScores: _gameHighScores,
    ...clean
  } = record;
  return clean;
}

export async function ensureUserProfile(
  defaultLocale: 'tr' | 'en'
): Promise<UserProfileRecord> {
  const existing = await db.userProfile.get(PRIMARY_PROFILE_ID);
  if (existing) {
    return stripLegacyGamificationFields(
      existing as UserProfileRecord & Record<string, unknown>
    );
  }
  const fresh: UserProfileRecord = {
    id: PRIMARY_PROFILE_ID,
    ageBracket: '25-34',
    locale: defaultLocale,
    theme: 'light',
    notificationsEnabled: false,
    protocolStartedAtEpochMs: null,
    primaryWeakAxis: null,
    baselineSessionId: null,
    latestSessionId: null,
    createdAtIso: new Date().toISOString(),
  };
  await db.userProfile.put(fresh);
  return fresh;
}

const EXPLICIT_LOCAL_STORAGE_KEYS = new Set<string>([
  'atentia_focus_shield_v1',
  'atentia_opal_focus_v1',
  'atentia_locale_v1',
  'atentia_theme_v1',
  'atentia_entitlement_cache_v1',
  'atentia_daily_save_goal_min_v1',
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
    // Ignore SecurityError / disabled storage in restricted contexts
  }
  return null;
}

function clearAtentiaLocalStorageKeys(): void {
  const storage = getSafeLocalStorage();
  if (!storage) {
    return;
  }

  const keysToRemove = new Set<string>(EXPLICIT_LOCAL_STORAGE_KEYS);

  try {
    const len = storage.length;
    for (let i = 0; i < len; i += 1) {
      const key = storage.key(i);
      if (!key) continue;
      if (
        key.startsWith('atentia_') ||
        key.startsWith('CapacitorStorage.atentia_') ||
        EXPLICIT_LOCAL_STORAGE_KEYS.has(key)
      ) {
        keysToRemove.add(key);
      }
    }
  } catch {
    // Ignore SecurityError / enumeration failures; explicit keys still get removed below
  }

  for (const key of keysToRemove) {
    try {
      storage.removeItem(key);
    } catch {
      // Ignore per-key removal errors
    }
  }
}

/**
 * KVKK Article 7 & GDPR Article 17 Atomic Local Erasure:
 * Permanently clears all IndexedDB tables, localStorage focus/app keys,
 * Capacitor Preferences, pending LocalNotifications, and active native OS shields/schedules.
 */
export async function wipeAllUserData(): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.userProfile,
      db.assessmentSessions,
      db.rawTrials,
      db.telemetryLogs,
      db.protocolDays,
      db.exerciseSessions,
      db.entitlementCache,
    ],
    async () => {
      await Promise.all([
        db.userProfile.clear(),
        db.assessmentSessions.clear(),
        db.rawTrials.clear(),
        db.telemetryLogs.clear(),
        db.protocolDays.clear(),
        db.exerciseSessions.clear(),
        db.entitlementCache.clear(),
      ]);
    }
  );

  await clearFocusShieldStorage();
  clearAtentiaLocalStorageKeys();

  try {
    await Preferences.clear();
  } catch {
    // Ignore when Preferences web impl runs in SSR/Node without window
  }

  try {
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({ notifications: pending.notifications });
    }
  } catch {
    // Ignore when notification permission is unavailable on web
  }

  try {
    await nativeShieldService.stopBlockingSession();
  } catch {
    // Ignore native shield stop failures in web/restricted environments
  }

  try {
    await nativeShieldService.syncSchedules([]);
  } catch {
    // Ignore native schedule clear failures in web/restricted environments
  }
}
