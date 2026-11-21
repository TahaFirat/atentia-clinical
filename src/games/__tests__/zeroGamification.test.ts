import { describe, expect, it, vi } from 'vitest';
import * as gameCatalog from '../gameCatalog';
import { buildArenaExerciseRecord } from '../ArenaGameModal';
import { buildCaptureFixtureData } from '../../utils/screenshotSeed';
import { enLocale } from '../../i18n/locales/en';
import { trLocale } from '../../i18n/locales/tr';
import { db, ensureUserProfile, PRIMARY_PROFILE_ID } from '../../db/database';

function collectStrings(obj: unknown): string[] {
  if (typeof obj === 'string') return [obj];
  if (Array.isArray(obj)) return obj.flatMap(collectStrings);
  if (obj && typeof obj === 'object') {
    return Object.values(obj).flatMap(collectStrings);
  }
  return [];
}

describe('Zero Gamification Invariants (F6)', () => {
  it('removes getXpRankTitle and gamified mutator/level metadata from gameCatalog', () => {
    expect('getXpRankTitle' in gameCatalog).toBe(false);
    expect(gameCatalog.ARENA_GAMES).toHaveLength(20);

    for (const game of gameCatalog.ARENA_GAMES) {
      expect(game.neuralTarget.tr.length).toBeGreaterThan(3);
      expect(game.neuralTarget.en.length).toBeGreaterThan(3);
      expect(game.realWorldBenefit.tr.length).toBeGreaterThan(8);
      expect(game.realWorldBenefit.en.length).toBeGreaterThan(8);
      const texts = [
        game.title.en,
        game.title.tr,
        game.tagline.en,
        game.tagline.tr,
        game.neuralTarget.en,
        game.neuralTarget.tr,
        game.realWorldBenefit.en,
        game.realWorldBenefit.tr,
        game.howToPlay.en,
        game.howToPlay.tr,
        ...game.mutatorBadges.en,
        ...game.mutatorBadges.tr,
      ];
      for (const text of texts) {
        expect(text).not.toMatch(/Combo Bonus|Seri Bonusu|Fever|\bXP\b|💎|🔥/i);
      }
    }

    const workout = gameCatalog.buildProceduralDailyWorkout(3, 'IMPULSE_INHIBITION', 0);
    expect(workout).toHaveLength(3);
    for (const item of workout) {
      expect('level' in item).toBe(false);
      expect(item.variantLabel.en.length).toBeGreaterThan(0);
      expect(item.variantLabel.tr.length).toBeGreaterThan(0);
    }
  });

  it('builds clinical ExerciseSessionRecord without earnedXp or levelPlayed', () => {
    const rec = buildArenaExerciseRecord({
      gameId: 'STROOP_CLASH',
      dayNumber: 4,
      result: {
        scorePoints: 640,
        accuracyPercent: 92,
        durationSec: 45,
        medianRtMs: 418.4,
      },
      completedAtEpochMs: 1_700_000_000_000,
    });

    expect(rec.dayNumber).toBe(4);
    expect(rec.exerciseType).toBe('STROOP_CLASH');
    expect(rec.primaryScorePercent).toBe(92);
    expect(rec.metrics).toEqual({
      scorePoints: 640,
      accuracyPercent: 92,
      durationSec: 45,
      medianRtMs: 418,
    });
    expect('earnedXp' in rec.metrics).toBe(false);
    expect('levelPlayed' in rec.metrics).toBe(false);
  });

  it('keeps capture fixture profiles and exercise history free of XP, levels, and streaks', () => {
    for (const locale of ['en', 'tr'] as const) {
      const fixture = buildCaptureFixtureData(locale);
      const profileRecord = fixture.profile as unknown as Record<string, unknown>;
      expect('totalXp' in profileRecord).toBe(false);
      expect('currentStreak' in profileRecord).toBe(false);
      expect('unlockedWorkoutDay' in profileRecord).toBe(false);
      expect('lastCompletedWorkoutDay' in profileRecord).toBe(false);
      expect('gameLevels' in profileRecord).toBe(false);
      expect('gameHighScores' in profileRecord).toBe(false);

      for (const ex of fixture.exerciseHistory) {
        expect('earnedXp' in ex.metrics).toBe(false);
        expect(typeof ex.metrics.accuracyPercent).toBe('number');
      }
    }
  });

  it('keeps enLocale and trLocale free of XP, streak, endless-level, crystal-vault, and opal copy', () => {
    const forbidden = /\bxp\b|streak|endless levels|sonsuz seviye|crystal vault|kristal kasası|opal/i;
    for (const str of collectStrings(enLocale)) {
      expect(str).not.toMatch(forbidden);
    }
    for (const str of collectStrings(trLocale)) {
      expect(str).not.toMatch(forbidden);
    }
  });

  it('ensureUserProfile strips legacy gamification properties from existing IndexedDB rows', async () => {
    const legacyRow = {
      id: PRIMARY_PROFILE_ID,
      ageBracket: '25-34' as const,
      locale: 'en' as const,
      theme: 'light' as const,
      notificationsEnabled: false,
      protocolStartedAtEpochMs: null,
      primaryWeakAxis: null,
      baselineSessionId: null,
      latestSessionId: null,
      createdAtIso: '2026-11-01T00:00:00.000Z',
      totalXp: 999,
      currentStreak: 7,
      unlockedWorkoutDay: 5,
      lastCompletedWorkoutDay: 4,
      gameLevels: { STROOP_CLASH: 3 },
      gameHighScores: { STROOP_CLASH: 900 },
    };

    const getSpy = vi
      .spyOn(db.userProfile, 'get')
      .mockResolvedValueOnce(legacyRow as unknown as Awaited<ReturnType<typeof db.userProfile.get>>);

    const cleaned = await ensureUserProfile('en');
    const record = cleaned as unknown as Record<string, unknown>;
    expect(cleaned.id).toBe(PRIMARY_PROFILE_ID);
    expect('totalXp' in record).toBe(false);
    expect('currentStreak' in record).toBe(false);
    expect('unlockedWorkoutDay' in record).toBe(false);
    expect('lastCompletedWorkoutDay' in record).toBe(false);
    expect('gameLevels' in record).toBe(false);
    expect('gameHighScores' in record).toBe(false);

    getSpy.mockRestore();
  });
});
