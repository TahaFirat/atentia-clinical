export type ExerciseType =
  | 'QUIET_EYE'
  | 'ANTI_SACCADE'
  | 'SPATIAL_2BACK'
  | 'RESONANCE_BREATHING';

export type ProtocolWeekPhase = 'FRICTION' | 'CONSOLIDATION' | 'AUTONOMY';

export interface ProtocolDayRecord {
  dayNumber: number;
  weekPhase: ProtocolWeekPhase;
  assignedExerciseType: ExerciseType;
  baseDoseValue: number;
  targetDoseValue: number;
  targetDoseUnit: 'SEC' | 'TRIALS' | 'CYCLES';
  isBoostedByWeakAxis: boolean;
  citationShort: string;
  requiresWeeklyRetest: boolean;
  exerciseCompleted: boolean;
  behavioralTaskCompleted: boolean;
  retestCompleted: boolean;
  isCompleted: boolean;
  completedAtEpochMs: number | null;
}

export interface ExerciseSessionRecord {
  id: string;
  dayNumber: number;
  exerciseType: ExerciseType;
  durationSec: number;
  primaryScorePercent: number;
  metrics: Record<string, number>;
  completedAtEpochMs: number;
}
