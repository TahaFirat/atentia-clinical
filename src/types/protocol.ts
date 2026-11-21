export type ExerciseType =
  | 'QUIET_EYE'
  | 'ANTI_SACCADE'
  | 'SPATIAL_2BACK'
  | 'RESONANCE_BREATHING'
  | 'SCHULTE_GRID'
  | 'STROOP_CLASH'
  | 'MEMORY_MATRIX'
  | 'SEQUENCE_TRAIL'
  | 'FLANKER_SWARM'
  | 'ODD_ONE_OUT'
  | 'SYMBOL_SNAP'
  | 'IMPULSE_SHIELD'
  | 'TWIN_FINDER'
  | 'MIND_SCALE'
  | 'RULE_SHIFTER'
  | 'PATH_FINDER'
  | 'COLOR_CASCADE'
  | 'DIGIT_SPAN'
  | 'PERIPHERAL_RADAR'
  | 'FOCUS_STUDIO'
  | 'N_BACK_STREAM'
  | 'VISUAL_SEARCH'
  | 'PATTERN_MATRIX'
  | 'RHYTHM_PACER';

export type ArenaGameId =
  | 'SCHULTE_GRID'
  | 'STROOP_CLASH'
  | 'MEMORY_MATRIX'
  | 'SEQUENCE_TRAIL'
  | 'FLANKER_SWARM'
  | 'ODD_ONE_OUT'
  | 'SYMBOL_SNAP'
  | 'IMPULSE_SHIELD'
  | 'TWIN_FINDER'
  | 'MIND_SCALE'
  | 'RULE_SHIFTER'
  | 'PATH_FINDER'
  | 'COLOR_CASCADE'
  | 'DIGIT_SPAN'
  | 'PERIPHERAL_RADAR'
  | 'FOCUS_STUDIO'
  | 'N_BACK_STREAM'
  | 'VISUAL_SEARCH'
  | 'PATTERN_MATRIX'
  | 'RHYTHM_PACER';

export type ArenaCategoryKey =
  | 'ALL'
  | 'ATTENTION'
  | 'MEMORY'
  | 'SPEED'
  | 'AGILITY'
  | 'FOCUS_RESET';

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
  completedGameIds?: ArenaGameId[];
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
