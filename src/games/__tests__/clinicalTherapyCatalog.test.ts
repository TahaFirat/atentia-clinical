import { describe, expect, it } from 'vitest';
import { ARENA_GAMES, buildProceduralDailyWorkout, getGameById } from '../gameCatalog';
import { buildArenaExerciseRecord } from '../ArenaGameModal';
import type { ArenaGameId } from '../../types/protocol';

describe('V7 Clinical Therapy Catalog & Adaptive Prescription', () => {
  it('contains 20 unique therapeutic modules with 6+4+4+4+2 category breakdown', () => {
    expect(ARENA_GAMES).toHaveLength(20);
    const ids = new Set(ARENA_GAMES.map((g) => g.id));
    expect(ids.size).toBe(20);

    const byCat = (cat: string) => ARENA_GAMES.filter((g) => g.category === cat);
    expect(byCat('ATTENTION')).toHaveLength(6);
    expect(byCat('MEMORY')).toHaveLength(4);
    expect(byCat('SPEED')).toHaveLength(4);
    expect(byCat('AGILITY')).toHaveLength(4);
    expect(byCat('FOCUS_RESET')).toHaveLength(2);
    expect(byCat('FOCUS_RESET')[0]?.id).toBe('FOCUS_STUDIO');
  });

  it('adapts 3-stage daily therapy prescription across SCATTERED, TIRED, and FOCUSED states', () => {
    const scattered = buildProceduralDailyWorkout(1, 'IMPULSE_INHIBITION', 0, 'SCATTERED');
    const tired = buildProceduralDailyWorkout(1, 'IMPULSE_INHIBITION', 0, 'TIRED');
    const focused = buildProceduralDailyWorkout(1, 'INTENTION_WORKING_MEMORY', 0, 'FOCUSED');

    for (const plan of [scattered, tired, focused]) {
      expect(plan).toHaveLength(3);
      const uniqueIds = new Set(plan.map((s) => s.gameId));
      expect(uniqueIds.size).toBe(3);
      expect(plan[0]?.stageTitle.tr).toContain('1. Aşama');
      expect(plan[1]?.stageTitle.tr).toContain('2. Aşama');
      expect(plan[2]?.stageTitle.tr).toContain('3. Aşama');
      expect(plan[0]?.stageTitle.en).toContain('Stage 1');
    }

    expect(['FOCUS_STUDIO', 'RHYTHM_PACER', 'SCHULTE_GRID', 'SEQUENCE_TRAIL']).toContain(
      tired[0]?.gameId
    );
    expect(['IMPULSE_SHIELD', 'FLANKER_SWARM', 'VISUAL_SEARCH', 'STROOP_CLASH']).toContain(
      scattered[0]?.gameId
    );
  });

  it('builds valid ExerciseSessionRecords for all 4 new V7 clinical therapy modules', () => {
    const newIds: ArenaGameId[] = [
      'N_BACK_STREAM',
      'VISUAL_SEARCH',
      'PATTERN_MATRIX',
      'RHYTHM_PACER',
    ];
    for (const gid of newIds) {
      const meta = getGameById(gid);
      expect(meta.id).toBe(gid);
      const rec = buildArenaExerciseRecord({
        gameId: gid,
        dayNumber: 5,
        result: {
          scorePoints: 720,
          accuracyPercent: 93,
          durationSec: 40,
          medianRtMs: 465,
        },
        completedAtEpochMs: 1_700_000_123_000,
      });
      expect(rec.exerciseType).toBe(gid);
      expect(rec.primaryScorePercent).toBe(93);
      expect(rec.metrics.medianRtMs).toBe(465);
    }
  });
});
