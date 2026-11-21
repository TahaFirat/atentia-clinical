import React, { useState } from 'react';
import {
  Activity,
  ArrowRight,
  Brain,
  CheckCircle2,
  Eye,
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
import {
  ColorCascadeGame,
  DigitSpanGame,
  PathFinderGame,
  PeripheralRadarGame,
} from './LogicWordGames';
import {
  NBackStreamGame,
  PatternMatrixGame,
  RhythmPacerGame,
  VisualSearchGame,
} from './ClinicalTherapyGames';
import { FocusStudioGame } from './FocusStudioPlayer';
import { playVictoryChord } from '../services/soundService';
import type { ArenaGameId, ExerciseSessionRecord } from '../types/protocol';
import type { AppLocale } from '../types/scoring';

export interface ArenaGameResultPayload {
  scorePoints: number;
  accuracyPercent: number;
  durationSec: number;
  medianRtMs?: number;
}

export function buildArenaExerciseRecord(params: {
  gameId: ArenaGameId;
  dayNumber: number;
  result: ArenaGameResultPayload;
  completedAtEpochMs?: number;
}): ExerciseSessionRecord {
  const completedAt = params.completedAtEpochMs ?? Date.now();
  const metrics: Record<string, number> = {
    scorePoints: params.result.scorePoints,
    accuracyPercent: params.result.accuracyPercent,
    durationSec: params.result.durationSec,
  };
  if (
    typeof params.result.medianRtMs === 'number' &&
    Number.isFinite(params.result.medianRtMs)
  ) {
    metrics.medianRtMs = Math.round(params.result.medianRtMs);
  }
  return {
    id: `arena-${params.gameId.toLowerCase()}-${completedAt}`,
    dayNumber: params.dayNumber,
    exerciseType: params.gameId,
    durationSec: params.result.durationSec,
    primaryScorePercent: params.result.accuracyPercent,
    metrics,
    completedAtEpochMs: completedAt,
  };
}

interface ArenaGameModalProps {
  gameId: ArenaGameId;
  dayNumber: number;
  initialVariantSeed?: number;
  adaptiveDifficultyTier?: number;
  guidedSessionStep?: { current: number; total: number; hasNext: boolean };
  onAdvanceGuidedSession?: () => void;
  locale: AppLocale;
  onFinishSession: (record: ExerciseSessionRecord) => Promise<void>;
  onClose: () => void;
}

const GameVisualMiniPreview: React.FC<{
  gameId: ArenaGameId;
  locale: AppLocale;
}> = ({ gameId, locale }) => {
  const isTr = locale === 'tr';

  switch (gameId) {
    case 'SCHULTE_GRID':
      return (
        <div className="flex items-center justify-center gap-1.5">
          <span className="clinical-metric rounded-lg bg-optimalSoft px-2.5 py-1 text-xs font-extrabold text-optimal">
            1 ✓
          </span>
          <span className="text-xs font-bold text-muted">→</span>
          <span className="clinical-metric rounded-lg bg-actionFill px-2.5 py-1 text-xs font-extrabold text-white shadow-sm">
            2 🎯
          </span>
          <span className="text-xs font-bold text-muted">→</span>
          <span className="clinical-metric rounded-lg border border-hairline bg-card px-2.5 py-1 text-xs font-extrabold text-ink">
            3
          </span>
          <span className="clinical-metric rounded-lg border border-hairline bg-card px-2.5 py-1 text-xs font-extrabold text-ink">
            4
          </span>
        </div>
      );

    case 'STROOP_CLASH':
      return (
        <div className="flex items-center justify-center gap-2.5">
          <span
            className="rounded-lg border border-hairline bg-card px-3 py-1 text-sm font-black"
            style={{ color: '#E11D48' }}
          >
            {isTr ? 'MAVİ' : 'BLUE'}
          </span>
          <span className="text-xs font-bold text-muted">→</span>
          <span className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-extrabold text-white">
            {isTr ? 'KIRMIZI ✓' : 'RED INK ✓'}
          </span>
        </div>
      );

    case 'MEMORY_MATRIX':
      return (
        <div className="flex items-center justify-center gap-2">
          <div className="grid grid-cols-3 gap-1">
            {[true, false, true, false, true, false].map((lit, i) => (
              <span
                key={i}
                className={`flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold ${
                  lit
                    ? 'bg-optimal text-white'
                    : 'border border-hairline bg-card'
                }`}
              >
                {lit ? '★' : ''}
              </span>
            ))}
          </div>
          <span className="text-xs font-extrabold text-muted">
            {isTr ? '→ Ezberle & Seç' : '→ Memorize & Tap'}
          </span>
        </div>
      );

    case 'SEQUENCE_TRAIL':
      return (
        <div className="flex items-center justify-center gap-1.5">
          <span className="clinical-metric rounded-lg bg-sky-500 px-2.5 py-1 text-xs font-extrabold text-white">
            1
          </span>
          <span className="text-xs font-bold text-muted">→</span>
          <span className="clinical-metric rounded-lg bg-sky-500/80 px-2.5 py-1 text-xs font-extrabold text-white">
            2
          </span>
          <span className="text-xs font-bold text-muted">→</span>
          <span className="clinical-metric rounded-lg bg-sky-500/60 px-2.5 py-1 text-xs font-extrabold text-white">
            3
          </span>
          <span className="ml-1 text-xs font-bold text-muted">
            {isTr ? '(Sırayı Tekrarla)' : '(Repeat Order)'}
          </span>
        </div>
      );

    case 'FLANKER_SWARM':
      return (
        <div className="flex items-center justify-center gap-1.5 font-extrabold">
          <span className="text-sm text-muted/70">← ←</span>
          <span className="rounded-lg bg-violet-600 px-2.5 py-0.5 text-sm text-white shadow-sm">
            →
          </span>
          <span className="text-sm text-muted/70">← ←</span>
          <span className="ml-1.5 rounded-lg bg-optimalSoft px-2 py-0.5 text-xs text-optimal">
            {isTr ? 'SAĞ ✓' : 'RIGHT ✓'}
          </span>
        </div>
      );

    case 'ODD_ONE_OUT':
      return (
        <div className="flex items-center justify-center gap-1.5">
          {['O', 'O', 'Q', 'O'].map((ch, idx) => (
            <span
              key={idx}
              className={`clinical-metric flex h-7 w-7 items-center justify-center rounded-lg border text-xs font-extrabold ${
                ch === 'Q'
                  ? 'border-amber-500 bg-amber-500 text-white shadow-sm'
                  : 'border-hairline bg-card text-muted'
              }`}
            >
              {ch}
            </span>
          ))}
          <span className="ml-1 text-xs font-bold text-amber-600 dark:text-amber-400">
            {isTr ? '← Farklı!' : '← Odd!'}
          </span>
        </div>
      );

    case 'SYMBOL_SNAP':
      return (
        <div className="flex items-center justify-center gap-2 text-xs font-extrabold">
          <span className="rounded-lg border border-hairline bg-card px-2.5 py-1 text-ink">
            {isTr ? 'Önceki: ◆' : 'Prev: ◆'}
          </span>
          <span className="rounded-lg border border-blue-500/40 bg-blue-500/12 px-2.5 py-1 text-blue-600 dark:text-blue-300">
            {isTr ? 'Şimdi: ◆' : 'Now: ◆'}
          </span>
          <span className="rounded-lg bg-optimal px-2 py-1 text-white">
            {isTr ? 'AYNI ✓' : 'SAME ✓'}
          </span>
        </div>
      );

    case 'IMPULSE_SHIELD':
      return (
        <div className="flex items-center justify-center gap-2 text-xs font-extrabold">
          <span className="rounded-lg bg-optimalSoft px-2.5 py-1 text-optimal">
            {isTr ? '★ Yeşil: DOKUN ✓' : '★ Green: TAP ✓'}
          </span>
          <span className="rounded-lg bg-deviationSoft px-2.5 py-1 text-deviation">
            {isTr ? '🛡️ Kırmızı: BEKLE ✕' : '🛡️ Red: HOLD ✕'}
          </span>
        </div>
      );

    case 'TWIN_FINDER':
      return (
        <div className="flex items-center justify-center gap-1.5 text-xs font-extrabold">
          <span className="rounded-lg border-2 border-pink-500 bg-pink-500/15 px-2.5 py-1 text-pink-600">
            ★★ ✓
          </span>
          <span className="rounded-lg border border-hairline bg-card px-2.5 py-1 text-muted">
            ◆◆
          </span>
          <span className="rounded-lg border-2 border-pink-500 bg-pink-500/15 px-2.5 py-1 text-pink-600">
            ★★ ✓
          </span>
        </div>
      );

    case 'MIND_SCALE':
      return (
        <div className="flex items-center justify-center gap-2 text-xs font-extrabold">
          <span className="clinical-metric rounded-lg border-2 border-orange-500 bg-orange-500/15 px-2.5 py-1 text-orange-600 dark:text-orange-300">
            9 + 7 ✓
          </span>
          <span className="text-muted">&gt;</span>
          <span className="clinical-metric rounded-lg border border-hairline bg-card px-2.5 py-1 text-muted">
            4 × 3
          </span>
        </div>
      );

    case 'RULE_SHIFTER':
      return (
        <div className="flex items-center justify-center gap-1.5 text-xs font-extrabold">
          <span className="rounded-md bg-indigo-600 px-2 py-0.5 text-white">
            {isTr ? 'ŞEKİL' : 'SHAPE'}
          </span>
          <span className="rounded-lg border border-hairline bg-card px-2 py-0.5 text-rose-500">
            ★
          </span>
          <span className="text-muted">→</span>
          <span className="rounded-lg border-2 border-optimal bg-optimalSoft px-2 py-0.5 text-sky-600">
            ★ ✓
          </span>
        </div>
      );

    case 'PATH_FINDER':
      return (
        <div className="flex items-center justify-center gap-1.5 text-xs font-extrabold">
          <span className="clinical-metric rounded-lg bg-optimal px-2 py-1 text-white">
            1
          </span>
          <span className="text-cyan-600">━━</span>
          <span className="rounded-lg bg-cyan-600 px-2 py-1 text-white">•</span>
          <span className="text-cyan-600">━━</span>
          <span className="clinical-metric rounded-lg border-2 border-amber-500 bg-amber-500/15 px-2 py-1 text-amber-600 dark:text-amber-300">
            2 🎯
          </span>
          <span className="ml-1.5 rounded-lg bg-slate-500/20 px-2 py-1 text-muted">
            # ✕
          </span>
        </div>
      );

    case 'COLOR_CASCADE':
      return (
        <div className="flex items-center justify-center gap-1.5 text-xs font-extrabold">
          <span className="rounded-lg border border-indigo-500/40 bg-card px-2 py-1 text-ink">
            ← 🍎 🔷
          </span>
          <span className="rounded-lg bg-fuchsia-600 px-2.5 py-1 text-white shadow-sm">
            🔷 → {isTr ? 'SOL ✓' : 'LEFT ✓'}
          </span>
          <span className="rounded-lg border border-fuchsia-500/40 bg-card px-2 py-1 text-ink">
            ⚡ 🌿 →
          </span>
        </div>
      );

    case 'DIGIT_SPAN':
      return (
        <div className="flex items-center justify-center gap-1.5 text-xs font-extrabold">
          <span className="clinical-metric rounded-lg border border-purple-500/45 bg-purple-500/12 px-2 py-1 text-ink">
            7·2·9·4
          </span>
          <span className="text-purple-600 dark:text-purple-300">
            {isTr ? '→ Ters →' : '→ Rev →'}
          </span>
          <span className="clinical-metric rounded-lg bg-optimal px-2 py-1 text-white">
            4·9·2·7 ✓
          </span>
        </div>
      );

    case 'PERIPHERAL_RADAR':
      return (
        <div className="flex items-center justify-center gap-2 text-xs font-extrabold">
          <span className="rounded-lg bg-sky-600 px-2.5 py-1 text-white">
            {isTr ? 'Merkez: ★' : 'Center: ★'}
          </span>
          <span className="text-muted">+</span>
          <span className="rounded-full bg-emerald-500 px-2.5 py-1 text-white">
            {isTr ? 'Dış: KD ✦' : 'Outer: NE ✦'}
          </span>
          <span className="text-sky-600 dark:text-sky-300">
            {isTr ? '→ 2 Seçim' : '→ 2 Taps'}
          </span>
        </div>
      );

    case 'FOCUS_STUDIO':
      return (
        <div className="flex items-center justify-center gap-1.5 text-xs font-extrabold">
          <span className="rounded-lg bg-teal-500/15 px-2.5 py-1 text-teal-600 dark:text-teal-300">
            {isTr ? '4sn Al' : '4s In'}
          </span>
          <span className="text-muted">→</span>
          <span className="rounded-lg bg-teal-500/15 px-2.5 py-1 text-teal-600 dark:text-teal-300">
            {isTr ? '2sn Tut' : '2s Hold'}
          </span>
          <span className="text-muted">→</span>
          <span className="rounded-lg bg-teal-500/15 px-2.5 py-1 text-teal-600 dark:text-teal-300">
            {isTr ? '6sn Ver' : '6s Out'}
          </span>
        </div>
      );

    case 'N_BACK_STREAM':
      return (
        <div className="flex items-center justify-center gap-1.5 text-xs font-extrabold">
          <span className="rounded-lg border border-hairline bg-card px-2.5 py-1 text-blue-600">
            ◆
          </span>
          <span className="text-muted">→</span>
          <span className="rounded-lg border border-hairline bg-card px-2.5 py-1 text-amber-600">
            ▲
          </span>
          <span className="text-muted">→</span>
          <span className="rounded-lg bg-optimal px-2.5 py-1 text-white">
            ◆ = {isTr ? '2-Geri ✓' : '2-Back ✓'}
          </span>
        </div>
      );

    case 'VISUAL_SEARCH':
      return (
        <div className="flex items-center justify-center gap-1.5 text-xs font-extrabold">
          {['⊥', '⊤', '⊣', '⊤'].map((g, idx) => (
            <span
              key={idx}
              className={`clinical-metric flex h-7 w-7 items-center justify-center rounded-lg border ${
                g === '⊤'
                  ? 'border-optimal bg-optimal text-white'
                  : 'border-hairline bg-card text-muted'
              }`}
            >
              {g}
            </span>
          ))}
        </div>
      );

    case 'PATTERN_MATRIX':
      return (
        <div className="flex items-center justify-center gap-1.5 text-xs font-extrabold">
          <span className="rounded-lg border border-hairline bg-card px-2 py-1 text-violet-600">
            ●
          </span>
          <span className="rounded-lg border border-hairline bg-card px-2 py-1 text-violet-600">
            ● ●
          </span>
          <span className="text-muted">→</span>
          <span className="rounded-lg bg-violet-600 px-2.5 py-1 text-white">
            ● ● ● ✓
          </span>
        </div>
      );

    case 'RHYTHM_PACER':
      return (
        <div className="flex items-center justify-center gap-1.5 text-xs font-extrabold">
          <span className="rounded-full bg-sky-500/15 px-2.5 py-1 text-sky-600 dark:text-sky-300">
            {isTr ? '3 Rehber Nabız' : '3 Guide Pulses'}
          </span>
          <span className="text-muted">→</span>
          <span className="rounded-full bg-optimal px-2.5 py-1 text-white">
            {isTr ? '3 Eşit Dokunuş ✓' : '3 Synced Taps ✓'}
          </span>
        </div>
      );
  }
};

export const ArenaGameModal: React.FC<ArenaGameModalProps> = ({
  gameId,
  dayNumber,
  initialVariantSeed = 1,
  adaptiveDifficultyTier = 1,
  guidedSessionStep,
  onAdvanceGuidedSession,
  locale,
  onFinishSession,
  onClose,
}) => {
  const meta = getGameById(gameId);
  const [stage, setStage] = useState<'INTRO' | 'PLAYING' | 'RESULT'>('INTRO');
  const [seed, setSeed] = useState(initialVariantSeed);
  const [result, setResult] = useState<ArenaGameResultPayload | null>(null);
  const activeTier = Math.max(1, Math.min(6, adaptiveDifficultyTier));

  const handleGameComplete = (res: ArenaGameResultPayload) => {
    playVictoryChord();
    setResult(res);
    setStage('RESULT');
  };

  const savingRef = React.useRef(false);

  const persistAndContinue = async (mode: 'CLOSE' | 'REPLAY' | 'NEXT_STEP') => {
    if (!result || savingRef.current) return;
    savingRef.current = true;
    const rec = buildArenaExerciseRecord({
      gameId,
      dayNumber,
      result,
    });
    try {
      await onFinishSession(rec);
    } finally {
      savingRef.current = false;
    }
    if (mode === 'REPLAY') {
      setSeed((s) => s + 17);
      setResult(null);
      setStage('PLAYING');
    } else if (mode === 'NEXT_STEP' && onAdvanceGuidedSession) {
      onAdvanceGuidedSession();
    } else {
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={meta.title[locale]}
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
            <span className="clinical-badge">
              {guidedSessionStep
                ? locale === 'tr'
                  ? `Terapi ${guidedSessionStep.current} / ${guidedSessionStep.total}`
                  : `Session ${guidedSessionStep.current} / ${guidedSessionStep.total}`
                : locale === 'tr'
                  ? `Gün ${dayNumber}`
                  : `Day ${dayNumber}`}
            </span>
            <span className="truncate text-[14px] font-extrabold text-ink">
              {meta.title[locale]}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-hairline bg-card px-3 py-1.5 text-xs font-bold text-ink shadow-sm"
          >
            <X className="h-4 w-4" />
            <span>{locale === 'tr' ? 'Çık' : 'Exit'}</span>
          </button>
        </header>

        {/* STAGE 1: CLINICAL THERAPY BRIEFING & VISUAL PREVIEW */}
        {stage === 'INTRO' && (
          <>
            <main className="my-auto overflow-y-auto py-1.5">
              <div className="clinical-card p-5 text-center">
                <div
                  className="mx-auto flex h-13 w-13 items-center justify-center rounded-2xl p-3 text-white shadow-md"
                  style={{ backgroundColor: meta.accentHex }}
                >
                  <Activity className="h-6 w-6" />
                </div>

                <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-accentSoft px-3 py-1 text-[11px] font-extrabold text-accent">
                  <Brain className="h-3.5 w-3.5" />
                  <span>{meta.neuralTarget[locale]}</span>
                </div>

                <h1 className="mt-2 text-[22px] font-extrabold tracking-tight text-ink">
                  {meta.title[locale]}
                </h1>
                <p className="mt-1 text-[13px] font-medium text-muted">
                  {meta.realWorldBenefit[locale]}
                </p>

                {/* Live Visual Mini-Preview Banner */}
                <div className="mt-3.5 rounded-2xl border border-hairline bg-surface p-3">
                  <div className="mb-2 inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-accent">
                    <Eye className="h-3.5 w-3.5" />
                    <span>
                      {locale === 'tr'
                        ? 'Görsel Örnek'
                        : 'Visual Example'}
                    </span>
                  </div>
                  <GameVisualMiniPreview gameId={gameId} locale={locale} />
                </div>

                <div className="mt-3 rounded-2xl border border-accent/25 bg-accentSoft p-3.5 text-left">
                  <div className="flex items-center justify-between text-xs font-extrabold text-accent">
                    <span>
                      {locale === 'tr' ? 'Nasıl Uygulanır?' : 'How It Works?'}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px]">
                      <Sparkles className="h-3 w-3" />
                      {locale === 'tr'
                        ? `Adaptif Kademe ${activeTier}`
                        : `Adaptive Stage ${activeTier}`}
                    </span>
                  </div>
                  <p className="mt-1 text-[13.5px] font-semibold leading-relaxed text-ink">
                    {meta.howToPlay[locale]}
                  </p>
                </div>

                <div className="mt-3 flex items-center justify-between rounded-xl bg-surface px-3.5 py-2 text-xs font-bold text-muted">
                  <span>{meta.citation}</span>
                  <span>{meta.durationLabel[locale]}</span>
                </div>
              </div>
            </main>

            <footer className="pt-2">
              <button
                type="button"
                onClick={() => setStage('PLAYING')}
                className="clinical-cta flex w-full items-center justify-center gap-2 py-4 text-[16px] font-extrabold"
              >
                <Play className="h-5 w-5 fill-current" />
                <span>{locale === 'tr' ? 'Anladım, Başlat!' : 'Got It, Start Training'}</span>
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
                level={activeTier}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'MEMORY_MATRIX' && (
              <MemoryMatrixGame
                key={seed}
                level={activeTier}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'SEQUENCE_TRAIL' && (
              <SequenceTrailGame
                key={seed}
                level={activeTier}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'TWIN_FINDER' && (
              <TwinFinderGame
                key={seed}
                level={activeTier}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'STROOP_CLASH' && (
              <StroopClashGame
                key={seed}
                level={activeTier}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'FLANKER_SWARM' && (
              <FlankerSwarmGame
                key={seed}
                level={activeTier}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'ODD_ONE_OUT' && (
              <OddOneOutGame
                key={seed}
                level={activeTier}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'SYMBOL_SNAP' && (
              <SymbolSnapGame
                key={seed}
                level={activeTier}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'IMPULSE_SHIELD' && (
              <ImpulseShieldGame
                key={seed}
                level={activeTier}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'MIND_SCALE' && (
              <MindScaleGame
                key={seed}
                level={activeTier}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'RULE_SHIFTER' && (
              <RuleShifterGame
                key={seed}
                level={activeTier}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'PATH_FINDER' && (
              <PathFinderGame
                key={seed}
                level={activeTier}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'COLOR_CASCADE' && (
              <ColorCascadeGame
                key={seed}
                level={activeTier}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'DIGIT_SPAN' && (
              <DigitSpanGame
                key={seed}
                level={activeTier}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'PERIPHERAL_RADAR' && (
              <PeripheralRadarGame
                key={seed}
                level={activeTier}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'FOCUS_STUDIO' && (
              <FocusStudioGame
                key={seed}
                level={activeTier}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'N_BACK_STREAM' && (
              <NBackStreamGame
                key={seed}
                level={activeTier}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'VISUAL_SEARCH' && (
              <VisualSearchGame
                key={seed}
                level={activeTier}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'PATTERN_MATRIX' && (
              <PatternMatrixGame
                key={seed}
                level={activeTier}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
            {gameId === 'RHYTHM_PACER' && (
              <RhythmPacerGame
                key={seed}
                level={activeTier}
                variantSeed={seed}
                locale={locale}
                onCompleteGame={handleGameComplete}
              />
            )}
          </>
        )}

        {/* STAGE 3: CLINICAL POST-SESSION SUMMARY */}
        {stage === 'RESULT' && result && (
          <>
            <main className="my-auto py-3">
              <div className="clinical-card p-6 text-center">
                <div className="mx-auto flex h-15 w-15 items-center justify-center rounded-full bg-optimalSoft p-3.5 text-optimal">
                  <CheckCircle2 className="h-8 w-8" />
                </div>

                <div className="mt-2.5 inline-flex items-center gap-1 rounded-full bg-accentSoft px-3 py-0.5 text-[11px] font-extrabold text-accent">
                  <Brain className="h-3 w-3" />
                  <span>{meta.neuralTarget[locale]}</span>
                </div>

                <h2 className="mt-2 text-[23px] font-extrabold text-ink">
                  {locale === 'tr' ? 'Terapi Modülü Tamamlandı' : 'Therapy Module Complete'}
                </h2>
                <p className="mt-0.5 text-xs font-semibold text-muted">
                  {meta.title[locale]}
                </p>

                <div className="clinical-metric mt-3 text-[44px] font-extrabold text-optimal">
                  %{result.accuracyPercent}
                </div>
                <div className="text-xs font-bold uppercase tracking-wider text-muted">
                  {locale === 'tr' ? 'Doğruluk Oranı' : 'Accuracy %'}
                </div>

                <div
                  className={`mt-4 grid gap-3 rounded-2xl bg-surface p-3.5 ${
                    result.medianRtMs !== undefined ? 'grid-cols-3' : 'grid-cols-2'
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold text-muted">
                      {locale === 'tr' ? 'Performans' : 'Score'}
                    </div>
                    <div className="clinical-metric mt-0.5 text-[19px] font-extrabold text-ink">
                      {result.scorePoints}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-bold text-muted">
                      {locale === 'tr' ? 'Süre' : 'Duration'}
                    </div>
                    <div className="clinical-metric mt-0.5 text-[19px] font-extrabold text-accent">
                      {result.durationSec} {locale === 'tr' ? 'sn' : 's'}
                    </div>
                  </div>
                  {result.medianRtMs !== undefined && (
                    <div>
                      <div className="text-xs font-bold text-muted">
                        {locale === 'tr' ? 'Tepki Hızı' : 'Reaction'}
                      </div>
                      <div className="clinical-metric mt-0.5 text-[19px] font-extrabold text-ink">
                        {Math.round(result.medianRtMs)} ms
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </main>

            <footer className="space-y-2">
              {guidedSessionStep?.hasNext && onAdvanceGuidedSession ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      void persistAndContinue('NEXT_STEP');
                    }}
                    className="clinical-cta flex w-full items-center justify-center gap-2 py-4 text-[15.5px] font-extrabold"
                  >
                    <span>
                      {locale === 'tr'
                        ? `Sıradaki Terapi Adımına Geç (${guidedSessionStep.current + 1}/${guidedSessionStep.total})`
                        : `Continue to Next Step (${guidedSessionStep.current + 1}/${guidedSessionStep.total})`}
                    </span>
                    <ArrowRight className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void persistAndContinue('CLOSE');
                    }}
                    className="w-full rounded-2xl border border-hairline bg-card py-3 text-xs font-extrabold text-ink"
                  >
                    {locale === 'tr' ? 'Kaydet ve Ana Sayfaya Dön' : 'Save & Continue'}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      void persistAndContinue('CLOSE');
                    }}
                    className="clinical-cta flex w-full items-center justify-center gap-2 py-4 text-[16px] font-extrabold"
                  >
                    <span>
                      {locale === 'tr' ? 'Kaydet ve Devam Et' : 'Save & Continue'}
                    </span>
                    <ArrowRight className="h-5 w-5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      void persistAndContinue('REPLAY');
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl border border-hairline bg-card py-3 text-[13.5px] font-extrabold text-ink shadow-sm"
                  >
                    <RotateCcw className="h-4 w-4 text-accent" />
                    <span>
                      {locale === 'tr'
                        ? 'Yeni Varyasyonla Tekrarla'
                        : 'Run Another Variant'}
                    </span>
                  </button>
                </>
              )}
            </footer>
          </>
        )}
      </div>
    </div>
  );
};
