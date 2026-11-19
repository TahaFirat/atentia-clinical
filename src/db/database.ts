import Dexie, { type Table } from 'dexie';
import { Preferences } from '@capacitor/preferences';
import { LocalNotifications } from '@capacitor/local-notifications';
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

export async function ensureUserProfile(
  defaultLocale: 'tr' | 'en'
): Promise<UserProfileRecord> {
  const existing = await db.userProfile.get(PRIMARY_PROFILE_ID);
  if (existing) {
    return existing;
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

/**
 * KVKK Article 7 & GDPR Article 17 Atomic Local Erasure:
 * Permanently clears all IndexedDB tables, Capacitor Preferences, and pending LocalNotifications.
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

  await Preferences.clear();

  try {
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({ notifications: pending.notifications });
    }
  } catch {
    // Ignore when notification permission is unavailable on web
  }
}
