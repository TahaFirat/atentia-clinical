import type {
  ArenaGameId,
  ExerciseSessionRecord,
  ExerciseType,
  ProtocolDayRecord,
} from '../types/protocol';
import type { AssessmentSessionRecord, RciResult } from '../types/scoring';

const ARENA_GAME_ID_SET: ReadonlySet<string> = new Set<ArenaGameId>([
  'SCHULTE_GRID',
  'STROOP_CLASH',
  'MEMORY_MATRIX',
  'SEQUENCE_TRAIL',
  'FLANKER_SWARM',
  'ODD_ONE_OUT',
  'SYMBOL_SNAP',
  'IMPULSE_SHIELD',
  'TWIN_FINDER',
  'MIND_SCALE',
  'RULE_SHIFTER',
  'PATH_FINDER',
  'COLOR_CASCADE',
  'DIGIT_SPAN',
  'PERIPHERAL_RADAR',
  'FOCUS_STUDIO',
]);

export function isArenaGameId(exerciseType: ExerciseType): exerciseType is ArenaGameId {
  return ARENA_GAME_ID_SET.has(exerciseType);
}

export function computeProtocolDayCompleted(row: {
  exerciseCompleted: boolean;
  behavioralTaskCompleted: boolean;
  requiresWeeklyRetest: boolean;
  retestCompleted: boolean;
}): boolean {
  return (
    row.exerciseCompleted &&
    row.behavioralTaskCompleted &&
    (!row.requiresWeeklyRetest || row.retestCompleted)
  );
}

export function applyBehavioralTaskToggle(
  row: ProtocolDayRecord,
  nowMs = Date.now()
): ProtocolDayRecord {
  const nextBehav = !row.behavioralTaskCompleted;
  const nextCompleted = computeProtocolDayCompleted({
    exerciseCompleted: row.exerciseCompleted,
    behavioralTaskCompleted: nextBehav,
    requiresWeeklyRetest: row.requiresWeeklyRetest,
    retestCompleted: row.retestCompleted,
  });

  return {
    ...row,
    behavioralTaskCompleted: nextBehav,
    isCompleted: nextCompleted,
    completedAtEpochMs: nextCompleted ? nowMs : null,
  };
}

export function applyExerciseSessionCompletion(
  row: ProtocolDayRecord,
  record: Pick<ExerciseSessionRecord, 'exerciseType'>,
  nowMs = Date.now()
): ProtocolDayRecord {
  const existingIds = Array.isArray(row.completedGameIds) ? row.completedGameIds : [];
  const nextCompletedGameIds: ArenaGameId[] = isArenaGameId(record.exerciseType)
    ? existingIds.includes(record.exerciseType)
      ? [...existingIds]
      : [...existingIds, record.exerciseType]
    : [...existingIds];

  const nextCompleted = computeProtocolDayCompleted({
    exerciseCompleted: true,
    behavioralTaskCompleted: row.behavioralTaskCompleted,
    requiresWeeklyRetest: row.requiresWeeklyRetest,
    retestCompleted: row.retestCompleted,
  });

  return {
    ...row,
    exerciseCompleted: true,
    completedGameIds: nextCompletedGameIds,
    isCompleted: nextCompleted,
    completedAtEpochMs: nextCompleted ? nowMs : row.completedAtEpochMs,
  };
}

export function resolveDefaultViewingDay(
  protocolDays: readonly ProtocolDayRecord[],
  initialSelectedDay?: number
): number {
  if (
    typeof initialSelectedDay === 'number' &&
    Number.isFinite(initialSelectedDay) &&
    initialSelectedDay >= 1
  ) {
    return Math.min(21, Math.round(initialSelectedDay));
  }
  const firstIncomplete = protocolDays.find((d) => !d.isCompleted);
  if (firstIncomplete) {
    return firstIncomplete.dayNumber;
  }
  if (protocolDays.length > 0) {
    return protocolDays[protocolDays.length - 1]!.dayNumber;
  }
  return 1;
}

export function getDayCompletedGameIds(
  dayNumber: number,
  protocolDays: readonly ProtocolDayRecord[],
  exerciseHistory: readonly ExerciseSessionRecord[]
): Set<ArenaGameId> {
  const out = new Set<ArenaGameId>();
  const dayRow = protocolDays.find((d) => d.dayNumber === dayNumber);
  if (dayRow?.completedGameIds) {
    for (const gid of dayRow.completedGameIds) {
      if (isArenaGameId(gid)) {
        out.add(gid);
      }
    }
  }
  for (const ex of exerciseHistory) {
    if (ex.dayNumber === dayNumber && isArenaGameId(ex.exerciseType)) {
      out.add(ex.exerciseType);
    }
  }
  return out;
}

export interface DashboardAssessmentSummary {
  baselineSession: AssessmentSessionRecord;
  latestSession: AssessmentSessionRecord;
  latestRci: RciResult | null;
  ciiScore: number;
  medianRtMs: number;
  switchCostMs: number;
  commissionErrorPercent: number;
  inhibObjectiveScore: number;
  agePercentile: number;
}

/**
 * Returns null when no baseline assessment exists (never fabricates 620 / 284ms / 50).
 */
export function deriveAssessmentSummary(
  sessions: readonly AssessmentSessionRecord[]
): DashboardAssessmentSummary | null {
  if (sessions.length === 0) {
    return null;
  }
  const baselineSession = sessions[0]!;
  const latestSession = sessions[sessions.length - 1]!;
  return {
    baselineSession,
    latestSession,
    latestRci: latestSession.report.rci ?? null,
    ciiScore: latestSession.compositeCii,
    medianRtMs: latestSession.report.pvt?.medianRtMs ?? latestSession.report.rawMedianRtMs,
    switchCostMs: latestSession.report.taskSwitch.netSwitchCostMs,
    commissionErrorPercent: latestSession.report.sart.commissionErrorPercent,
    inhibObjectiveScore: latestSession.report.axes.inhib.objectiveScore,
    agePercentile: latestSession.report.agePercentile,
  };
}
