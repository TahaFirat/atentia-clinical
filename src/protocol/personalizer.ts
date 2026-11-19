import { PROTOCOL_21_DAY_CATALOG } from '../i18n/protocolCatalog';
import type { CognitiveAxisKey } from '../types/scoring';
import type { ExerciseType, ProtocolDayRecord } from '../types/protocol';

export function getBoostedExerciseForWeakAxis(axis: CognitiveAxisKey): ExerciseType {
  switch (axis) {
    case 'IMPULSE_INHIBITION':
      return 'ANTI_SACCADE';
    case 'VIGILANCE_STABILITY':
      return 'QUIET_EYE';
    case 'COGNITIVE_FLEXIBILITY':
      return 'RESONANCE_BREATHING';
    case 'INTENTION_WORKING_MEMORY':
      return 'SPATIAL_2BACK';
  }
}

/**
 * Generates the personalized 21-day rehabilitation schedule weighted (+33% dose)
 * toward the user's measured primary weak cognitive axis.
 */
export function buildPersonalized21DayProtocol(
  primaryWeakAxis: CognitiveAxisKey
): ProtocolDayRecord[] {
  const boostedExercise = getBoostedExerciseForWeakAxis(primaryWeakAxis);

  return PROTOCOL_21_DAY_CATALOG.map((entry) => {
    const isBoosted = entry.assignedExerciseType === boostedExercise;
    const targetDoseValue = isBoosted
      ? Math.round(entry.baseDoseValue * 1.33)
      : entry.baseDoseValue;

    return {
      dayNumber: entry.dayNumber,
      weekPhase: entry.weekPhase,
      assignedExerciseType: entry.assignedExerciseType,
      baseDoseValue: entry.baseDoseValue,
      targetDoseValue,
      targetDoseUnit: entry.targetDoseUnit,
      isBoostedByWeakAxis: isBoosted,
      citationShort: entry.citationShort,
      requiresWeeklyRetest: entry.requiresWeeklyRetest,
      exerciseCompleted: false,
      behavioralTaskCompleted: false,
      retestCompleted: false,
      isCompleted: false,
      completedAtEpochMs: null,
    };
  });
}
