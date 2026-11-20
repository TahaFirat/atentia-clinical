import { describe, expect, it } from 'vitest';
import {
  applyBehavioralTaskToggle,
  applyExerciseSessionCompletion,
  deriveAssessmentSummary,
  getDayCompletedGameIds,
  resolveDefaultViewingDay,
} from '../protocolDaysLogic';
import { buildPersonalized21DayProtocol } from '../personalizer';
import { buildCaptureFixtureData } from '../../utils/screenshotSeed';

describe('ProtocolDays DB Transitions & Scientific Summary (F7)', () => {
  it('toggles behavioral task and calculates isCompleted for regular and milestone retest days', () => {
    const days = buildPersonalized21DayProtocol('IMPULSE_INHIBITION');
    const day3 = days.find((d) => d.dayNumber === 3)!;
    const day7 = days.find((d) => d.dayNumber === 7)!;

    expect(day3.requiresWeeklyRetest).toBe(false);
    expect(day7.requiresWeeklyRetest).toBe(true);

    // Completing exercise first on Day 3 -> not yet completed without behavioral task
    const afterEx3 = applyExerciseSessionCompletion(
      day3,
      { exerciseType: 'STROOP_CLASH' },
      1_700_000_001_000
    );
    expect(afterEx3.exerciseCompleted).toBe(true);
    expect(afterEx3.completedGameIds).toEqual(['STROOP_CLASH']);
    expect(afterEx3.isCompleted).toBe(false);

    // Toggling behavioral task on Day 3 -> completes Day 3
    const afterBehavOn3 = applyBehavioralTaskToggle(afterEx3, 1_700_000_002_000);
    expect(afterBehavOn3.behavioralTaskCompleted).toBe(true);
    expect(afterBehavOn3.isCompleted).toBe(true);
    expect(afterBehavOn3.completedAtEpochMs).toBe(1_700_000_002_000);

    // Toggling behavioral task back off -> clears isCompleted & completedAtEpochMs
    const afterBehavOff3 = applyBehavioralTaskToggle(afterBehavOn3, 1_700_000_003_000);
    expect(afterBehavOff3.behavioralTaskCompleted).toBe(false);
    expect(afterBehavOff3.isCompleted).toBe(false);
    expect(afterBehavOff3.completedAtEpochMs).toBeNull();

    // Day 7 requires weekly retest even if both exercise and behavioral task are completed
    const afterEx7 = applyExerciseSessionCompletion(day7, { exerciseType: 'SCHULTE_GRID' }, 1_700_000_004_000);
    const afterBehav7 = applyBehavioralTaskToggle(afterEx7, 1_700_000_005_000);
    expect(afterBehav7.isCompleted).toBe(false);

    // Once retestCompleted is true, toggling behavioral task or completing exercise yields isCompleted = true
    const withRetest7 = { ...afterBehav7, retestCompleted: true };
    const reCompleted7 = applyExerciseSessionCompletion(
      withRetest7,
      { exerciseType: 'SCHULTE_GRID' },
      1_700_000_006_000
    );
    expect(reCompleted7.isCompleted).toBe(true);
    // Deduplicated completedGameIds
    expect(reCompleted7.completedGameIds).toEqual(['SCHULTE_GRID']);
  });

  it('resolves default viewingDay and completedGameIds across protocolDays and exerciseHistory', () => {
    const fixture = buildCaptureFixtureData('en');
    // Fixture marks Days 1..4 completed, so first incomplete day is 5
    expect(resolveDefaultViewingDay(fixture.protocolDays)).toBe(5);
    expect(resolveDefaultViewingDay(fixture.protocolDays, 2)).toBe(2);

    const day4Completed = getDayCompletedGameIds(
      4,
      fixture.protocolDays,
      fixture.exerciseHistory
    );
    expect(day4Completed.has('STROOP_CLASH')).toBe(true);
    expect(day4Completed.has('SCHULTE_GRID')).toBe(true);
    expect(day4Completed.has('MEMORY_MATRIX')).toBe(true);
  });

  it('returns null summary when sessions array is empty (zero fabricated 620 / 284ms fallbacks)', () => {
    expect(deriveAssessmentSummary([])).toBeNull();

    const fixture = buildCaptureFixtureData('en');
    const summary = deriveAssessmentSummary(fixture.sessions);
    expect(summary).not.toBeNull();
    expect(summary?.ciiScore).toBe(fixture.sessions[fixture.sessions.length - 1]!.compositeCii);
    expect(summary?.medianRtMs).toBe(
      fixture.sessions[fixture.sessions.length - 1]!.report.pvt.medianRtMs
    );
    expect(summary?.switchCostMs).toBe(
      fixture.sessions[fixture.sessions.length - 1]!.report.taskSwitch.netSwitchCostMs
    );
  });
});
