import React, { useState } from 'react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { getGameById } from './gameCatalog';
import {
  MemoryMatrixGame,
  SchulteGridGame,
  SequenceTrailGame,
  TwinFinderGame,
} from './BoardMemoryGames';
import {
  FlankerSwarmGame,
  ImpulseShieldGame,
  MindScaleGame,
  OddOneOutGame,
  RuleShifterGame,
  StroopClashGame,
  SymbolSnapGame,
} from './SpeedAgilityGames';
import { FocusStudioGame } from './FocusStudioPlayer';
import { playVictoryChord } from '../services/soundService';
import type { ArenaGameId, ExerciseSessionRecord } from '../types/protocol';
import type { AppLocale } from '../types/scoring';

interface ArenaGameModalProps {
  gameId: ArenaGameId;
  dayNumber: number;
  currentLevel: number;
  highScore: number;
  initialVariantSeed?: number;
  locale: AppLocale;
  onFinishSession: (
    record: ExerciseSessionRecord,
    earnedXp: number,
    nextLevel: number,
    newHighScore: number
  ) => Promise<void>;
  onClose: () => void;
}

export const ArenaGameModal: React.FC<ArenaGameModalProps> = ({
  gameId,
  dayNumber,
  currentLevel,
  highScore,
  initialVariantSeed = 1,
  locale,
  onFinishSession,
  onClose,
}) => {
  const meta = getGameById(gameId);
  const [stage, setStage] = useState<'INTRO' | 'PLAYING' | 'RESULT'>('INTRO');
  const [seed, setSeed] = useState(initialVariantSeed);
  const [activeLevel, setActiveLevel] = useState(currentLevel);
  const [result, setResult] = useState<{
    scorePoints: number;
    accuracyPercent: number;
    durationSec: number;
    leveledUp: boolean;
    earnedXp: number;
  } | null>(null);

  const handleGameComplete = (res: {
    scorePoints: number;
    accuracyPercent: number;
    durationSec: number;
  }) => {
    playVictoryChord();
    const leveledUp = res.accuracyPercent >= 78;
    const earnedXp = Math.max(40, Math.round(res.scorePoints * 0.35));
    setResult({
      ...res,
      leveledUp,
      earnedXp,
    });
    setStage('RESULT');
  };

  const persistAndContinue = async (replayAfter: boolean) => {
    if (!result) return;
    const nextLv = result.leveledUp ? activeLevel + 1 : activeLevel;
    const best = Math.max(highScore, result.scorePoints);
    const rec: ExerciseSessionRecord = {
      id: `arena-${gameId.toLowerCase()}-${Date.now()}`,
      dayNumber,
      exerciseType: gameId,
      durationSec: result.durationSec,
      primaryScorePercent: result.accuracyPercent,
      metrics: {
        scorePoints: result.scorePoints,
        levelPlayed: activeLevel,
        earnedXp: result.earnedXp,
      },
      completedAtEpochMs: Date.now(),
    };
    await onFinishSession(rec, result.earnedXp, nextLv, best);
    if (replayAfter) {
      setActiveLevel(nextLv);
      setSeed((s) => s + 17);
      setResult(null);
      setStage('PLAYING');
    } else {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-surface text-ink"
      style={{
        paddingTop: 'max(16px, env(safe-area-inset-top))',
        paddingBottom: 'max(20px, env(safe-area-inset-bottom))',
        paddingLeft: '20px',
        paddingRight: '20px',
      }}
    >
      <div className="mx-auto flex h-full w-full max-w-lg flex-col justify-between">
        {/* Top Bar */}
        <header className="flex items-center justify-between pb-2">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-accentSoft px-3 py-1 text-xs font-extrabold text-accent">
              {locale === 'tr' ? `Seviye ${activeLevel}` : `Level ${activeLevel}`}
            </span>
            <span className="text-[14px] font-extrabold text-ink">
              {meta.title[locale]}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-xl border border-hairline bg-card px-3 py-1.5 text-xs font-bold text-ink shadow-sm"
          >
            <X className="h-4 w-4" />
            <span>{locale === 'tr' ? 'Çık' : 'Exit'}</span>
          </button>
        </header>

        {/* STAGE 1: CLEAR 3-SECOND VISUAL INTRO */}
        {stage === 'INTRO' && (
          <>
            <main className="my-auto space-y-4 py-4">
              <div className="app-card p-6 text-center">
                <div
                  className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl text-white shadow-md"
                  style={{ backgroundColor: meta.accentHex }}
                >
                  <Sparkles className="h-8 w-8" />
                </div>

                <h1 className="mt-4 text-[25px] font-extrabold tracking-tight text-ink">
                  {meta.title[locale]}
                </h1>
                <p className="mt-1 text-[14px] font-semibold text-muted">
                  {meta.tagline[locale]}
                </p>

                <div className="mt-5 rounded-2xl border-2 border-accent/25 bg-accentSoft p-4 text-left">
                  <div className="text-xs font-extrabold uppercase tracking-wide text-accent">
                    {locale === 'tr' ? 'Nasıl Oynanır?' : 'How to Play'}
                  </div>
                  <p className="mt-1 text-[15.5px] font-bold leading-relaxed text-ink">
                    {meta.howToPlay[locale]}
                  </p>
                </div>

                {/* Procedural Mutator Badges */}
                <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
                  {meta.mutatorBadges[locale].map((b, i) => (
                    <span
                      key={i}
                      className="rounded-full border border-hairline bg-surface px-3 py-1 text-xs font-bold text-muted"
                    >
                      ✦ {b}
                    </span>
                  ))}
                </div>

                <div className="mt-4 flex items-center justify-between rounded-xl bg-surface px-4 py-2.5 text-xs font-bold text-muted">
                  <span>
                    {locale === 'tr' ? 'En Yüksek Skorun:' : 'Personal Best:'}{' '}
                    <strong className="clinical-metric text-ink">{highScore}</strong>
                  </span>
                  <span>{meta.durationLabel[locale]}</span>
                </div>
              </div>
            </main>

            <footer>
              <button
                type="button"
                onClick={() => setStage('PLAYING')}
                className="primary-cta flex w-full items-center justify-center gap-2 py-4 text-[17px] font-extrabold"
              >
                <Play className="h-5 w-5 fill-current" />
                <span>{locale === 'tr' ? 'Anladım, Başlat!' : 'Got It, Play Now!'}</span>
              </button>
            </footer>
          </>
        )}

        {/* STAGE 2: ACTIVE GAMEPLAY */}
        {stage === 'PLAYING' && (
          <>
            {gameId === 'SCHULTE_GRID' && (
              <SchulteGridGame
                key={seed}
                level={activeLevel}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'MEMORY_MATRIX' && (
              <MemoryMatrixGame
                key={seed}
                level={activeLevel}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'SEQUENCE_TRAIL' && (
              <SequenceTrailGame
                key={seed}
                level={activeLevel}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'TWIN_FINDER' && (
              <TwinFinderGame
                key={seed}
                level={activeLevel}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'STROOP_CLASH' && (
              <StroopClashGame
                key={seed}
                level={activeLevel}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'FLANKER_SWARM' && (
              <FlankerSwarmGame
                key={seed}
                level={activeLevel}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'ODD_ONE_OUT' && (
              <OddOneOutGame
                key={seed}
                level={activeLevel}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'SYMBOL_SNAP' && (
              <SymbolSnapGame
                key={seed}
                level={activeLevel}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'IMPULSE_SHIELD' && (
              <ImpulseShieldGame
                key={seed}
                level={activeLevel}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'MIND_SCALE' && (
              <MindScaleGame
                key={seed}
                level={activeLevel}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'RULE_SHIFTER' && (
              <RuleShifterGame
                key={seed}
                level={activeLevel}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'FOCUS_STUDIO' && (
              <FocusStudioGame
                key={seed}
                level={activeLevel}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
          </>
        )}

        {/* STAGE 3: REWARDING POST-GAME SUMMARY */}
        {stage === 'RESULT' && result && (
          <>
            <main className="my-auto py-4">
              <div className="app-card p-6 text-center">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-optimalSoft text-optimal">
                  {result.leveledUp ? (
                    <Award className="h-9 w-9" />
                  ) : (
                    <CheckCircle2 className="h-9 w-9" />
                  )}
                </div>

                {result.leveledUp && (
                  <div className="mt-3 inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-3.5 py-1 text-xs font-extrabold text-amber-600">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>
                      {locale === 'tr'
                        ? `Seviye Atladın! → Seviye ${activeLevel + 1}`
                        : `Level Up! → Level ${activeLevel + 1}`}
                    </span>
                  </div>
                )}

                <h2 className="mt-2 text-[24px] font-extrabold text-ink">
                  {locale === 'tr' ? 'Harika Antrenman!' : 'Awesome Workout!'}
                </h2>

                <div className="clinical-metric mt-3 text-[46px] font-extrabold text-accent">
                  +{result.earnedXp} XP
                </div>

                <div className="mt-5 grid grid-cols-2 gap-3 rounded-2xl bg-surface p-4">
                  <div>
                    <div className="text-xs font-bold text-muted">
                      {locale === 'tr' ? 'Oyun Skoru' : 'Game Score'}
                    </div>
                    <div className="clinical-metric mt-0.5 text-[22px] font-extrabold text-ink">
                      {result.scorePoints}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-bold text-muted">
                      {locale === 'tr' ? 'Doğruluk' : 'Accuracy'}
                    </div>
                    <div className="clinical-metric mt-0.5 text-[22px] font-extrabold text-optimal">
                      %{result.accuracyPercent}
                    </div>
                  </div>
                </div>
              </div>
            </main>

            <footer className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  void persistAndContinue(false);
                }}
                className="primary-cta flex w-full items-center justify-center gap-2 py-4 text-[16px] font-extrabold"
              >
                <span>
                  {locale === 'tr' ? 'Kaydet ve Devam Et' : 'Save & Continue'}
                </span>
                <ArrowRight className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  void persistAndContinue(true);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-hairline bg-card py-3.5 text-[14.5px] font-extrabold text-ink shadow-sm"
              >
                <RotateCcw className="h-4 w-4 text-accent" />
                <span>
                  {locale === 'tr'
                    ? 'Farklı Varyasyonla Tekrar Oyna'
                    : 'Play Another Procedural Variant'}
                </span>
              </button>
            </footer>
          </>
        )}
      </div>
    </div>
  );
};
