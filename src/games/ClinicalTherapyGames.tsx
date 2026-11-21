import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Eye, Radio, Sparkles, X } from 'lucide-react';
import { triggerLightClinicalHaptic } from '../services/hapticsService';
import { playHitChime, playMissTone } from '../services/soundService';
import type { ActiveGameProps } from './BoardMemoryGames';

function computeMedian(values: readonly number[]): number | undefined {
  if (values.length === 0) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round(((sorted[mid - 1]! + sorted[mid]!) / 2))
    : Math.round(sorted[mid]!);
}

/* ============================================================================
 * 17. N-BACK STREAM (Continuous Clinical Working Memory Updating — Jaeggi 2008)
 * ========================================================================== */
const NBACK_SYMBOLS = ['◆', '▲', '●', '■', '✦', '⬢'] as const;
const NBACK_COLORS = ['#2563EB', '#059669', '#D97706', '#7C3AED', '#E11D48', '#0891B2'] as const;

export const NBackStreamGame: React.FC<ActiveGameProps> = ({
  level,
  variantSeed,
  locale,
  onCompleteGame,
}) => {
  const isTr = locale === 'tr';
  const nBack = level >= 3 ? 2 : 1;
  const totalTrials = 14;

  const sequence = useMemo(() => {
    const items: Array<{ symbol: string; color: string; isMatch: boolean }> = [];
    let rng = (variantSeed * 9301 + 49297 + level * 233) % 233280;
    const nextRand = () => {
      rng = (rng * 9301 + 49297) % 233280;
      return rng / 233280;
    };

    for (let i = 0; i < totalTrials; i++) {
      if (i >= nBack && nextRand() < 0.38) {
        const ref = items[i - nBack]!;
        items.push({ symbol: ref.symbol, color: ref.color, isMatch: true });
      } else {
        let symIdx = Math.floor(nextRand() * NBACK_SYMBOLS.length);
        if (i >= nBack && NBACK_SYMBOLS[symIdx] === items[i - nBack]!.symbol) {
          symIdx = (symIdx + 1) % NBACK_SYMBOLS.length;
        }
        items.push({
          symbol: NBACK_SYMBOLS[symIdx]!,
          color: NBACK_COLORS[symIdx]!,
          isMatch: false,
        });
      }
    }
    return items;
  }, [level, nBack, variantSeed]);

  const [idx, setIdx] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [feedback, setFeedback] = useState<'HIT' | 'MISS' | null>(null);

  const startedAtRef = useRef<number>(Date.now());
  const stepShownAtRef = useRef<number>(Date.now());
  const rtsRef = useRef<number[]>([]);
  const doneRef = useRef(false);

  useEffect(() => {
    stepShownAtRef.current = Date.now();
  }, [idx]);

  const finishIfNeeded = useCallback(
    (finalCorrect: number, finalAnswered: number) => {
      if (doneRef.current) return;
      doneRef.current = true;
      const dur = Math.max(5, Math.round((Date.now() - startedAtRef.current) / 1000));
      const acc =
        finalAnswered > 0 ? Math.round((finalCorrect / finalAnswered) * 100) : 100;
      onCompleteGame({
        scorePoints: finalCorrect * 85 + nBack * 60,
        accuracyPercent: acc,
        durationSec: dur,
        medianRtMs: computeMedian(rtsRef.current),
      });
    },
    [nBack, onCompleteGame]
  );

  // Encoding auto-advance for the first `nBack` items
  useEffect(() => {
    if (idx >= nBack) return;
    const t = window.setTimeout(() => {
      setIdx((prev) => prev + 1);
    }, 1150);
    return () => window.clearTimeout(t);
  }, [idx, nBack]);

  const handleChoice = (userSaysMatch: boolean) => {
    if (doneRef.current || idx < nBack || idx >= totalTrials) return;
    const current = sequence[idx]!;
    const rt = Math.max(120, Date.now() - stepShownAtRef.current);
    rtsRef.current.push(rt);

    const ok = userSaysMatch === current.isMatch;
    if (ok) {
      playHitChime();
      void triggerLightClinicalHaptic();
      setFeedback('HIT');
    } else {
      playMissTone();
      setFeedback('MISS');
    }

    const nextCorrect = correctCount + (ok ? 1 : 0);
    const nextAnswered = answeredCount + 1;
    setCorrectCount(nextCorrect);
    setAnsweredCount(nextAnswered);

    window.setTimeout(() => {
      setFeedback(null);
      if (idx + 1 >= totalTrials) {
        finishIfNeeded(nextCorrect, nextAnswered);
      } else {
        setIdx((prev) => prev + 1);
      }
    }, 220);
  };

  const currentItem = sequence[Math.min(idx, totalTrials - 1)]!;
  const isEncodingPhase = idx < nBack;

  return (
    <div className="my-auto flex flex-col justify-between space-y-5 py-2">
      <div className="flex items-center justify-between text-xs font-extrabold">
        <span className="clinical-badge">
          {isTr ? `${nBack}-Adım Geri Kuralı` : `${nBack}-Back Rule`}
        </span>
        <span className="clinical-metric text-muted">
          {isTr ? `Adım ${idx + 1} / ${totalTrials}` : `Wave ${idx + 1} / ${totalTrials}`}
        </span>
      </div>

      <div className="clinical-card flex flex-col items-center justify-center p-7 text-center">
        <div className="text-xs font-bold text-muted">
          {isEncodingPhase
            ? isTr
              ? 'Bu sembolü hafızana kaydet...'
              : 'Memorize this symbol...'
            : isTr
              ? `Tam ${nBack} adım önceki sembolle AYNI mı?`
              : `Does this match ${nBack} step${nBack > 1 ? 's' : ''} ago?`}
        </div>

        <div
          className={`mt-5 flex h-28 w-28 items-center justify-center rounded-3xl border-2 text-[52px] font-black shadow-sm transition-transform ${
            feedback === 'HIT'
              ? 'scale-105 border-optimal bg-optimalSoft'
              : feedback === 'MISS'
                ? 'scale-95 border-deviation bg-deviationSoft'
                : 'border-hairline bg-surface'
          }`}
          style={{ color: currentItem.color }}
        >
          {currentItem.symbol}
        </div>

        <div className="mt-4 h-2 w-full max-w-[220px] overflow-hidden rounded-full bg-elevated">
          <div
            className="h-full rounded-full bg-accent transition-all duration-200"
            style={{ width: `${((idx + 1) / totalTrials) * 100}%` }}
          />
        </div>
      </div>

      {isEncodingPhase ? (
        <div className="rounded-2xl border border-hairline bg-card py-4 text-center text-xs font-extrabold text-accent">
          {isTr ? 'Hafıza Tamponu Hazırlanıyor...' : 'Encoding Memory Buffer...'}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => handleChoice(false)}
            className="flex items-center justify-center gap-2 rounded-2xl border-2 border-hairline bg-card py-4 text-[15px] font-extrabold text-ink transition-transform active:scale-95"
          >
            <X className="h-5 w-5 text-muted" />
            <span>{isTr ? 'FARKLI' : 'DIFFERENT'}</span>
          </button>
          <button
            type="button"
            onClick={() => handleChoice(true)}
            className="clinical-cta flex items-center justify-center gap-2 py-4 text-[15px] font-extrabold"
          >
            <Check className="h-5 w-5" />
            <span>{isTr ? 'AYNI (EŞLEŞTİ)' : 'MATCH'}</span>
          </button>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 18. CLINICAL VISUAL SEARCH (Treisman Conjunction Target Scan — 5 Waves)
 * ========================================================================== */
const SCAN_GLYPHS = ['⊤', '⊥', '⊢', '⊣', '∟', '⊾'] as const;

export const VisualSearchGame: React.FC<ActiveGameProps> = ({
  level,
  variantSeed,
  locale,
  onCompleteGame,
}) => {
  const isTr = locale === 'tr';
  const totalWaves = 5;
  const gridDim = level >= 3 ? 5 : 4;
  const cellCount = gridDim * gridDim;
  const targetsPerWave = level >= 3 ? 4 : 3;

  const [wave, setWave] = useState(0);
  const [foundIndices, setFoundIndices] = useState<number[]>([]);
  const [wrongIndices, setWrongIndices] = useState<number[]>([]);
  const [hitsTotal, setHitsTotal] = useState(0);
  const [tapsTotal, setTapsTotal] = useState(0);

  const startedAtRef = useRef<number>(Date.now());
  const lastTapRef = useRef<number>(Date.now());
  const rtsRef = useRef<number[]>([]);
  const doneRef = useRef(false);

  const waveConfig = useMemo(() => {
    const targetGlyph = SCAN_GLYPHS[(variantSeed + wave) % 4]!;
    const distractors = SCAN_GLYPHS.filter((g) => g !== targetGlyph);
    let rng = ((variantSeed + 11) * 48271 + wave * 7919) % 2147483647;
    const nextRand = () => {
      rng = (rng * 48271) % 2147483647;
      return rng / 2147483647;
    };

    const indices = Array.from({ length: cellCount }, (_, i) => i);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(nextRand() * (i + 1));
      const tmp = indices[i]!;
      indices[i] = indices[j]!;
      indices[j] = tmp;
    }
    const targetSet = new Set(indices.slice(0, targetsPerWave));
    const cells = Array.from({ length: cellCount }, (_, i) =>
      targetSet.has(i)
        ? targetGlyph
        : distractors[Math.floor(nextRand() * distractors.length)]!
    );
    return { targetGlyph, targetSet, cells };
  }, [cellCount, targetsPerWave, variantSeed, wave]);

  const handleCellTap = (cellIdx: number) => {
    if (doneRef.current || foundIndices.includes(cellIdx)) return;
    const now = Date.now();
    rtsRef.current.push(Math.max(110, now - lastTapRef.current));
    lastTapRef.current = now;

    const isTarget = waveConfig.targetSet.has(cellIdx);
    const nextTaps = tapsTotal + 1;
    setTapsTotal(nextTaps);

    if (isTarget) {
      playHitChime();
      void triggerLightClinicalHaptic();
      const nextFound = [...foundIndices, cellIdx];
      const nextHits = hitsTotal + 1;
      setFoundIndices(nextFound);
      setHitsTotal(nextHits);

      if (nextFound.length >= targetsPerWave) {
        if (wave + 1 >= totalWaves) {
          doneRef.current = true;
          const dur = Math.max(5, Math.round((Date.now() - startedAtRef.current) / 1000));
          const acc = Math.round((nextHits / Math.max(1, nextTaps)) * 100);
          onCompleteGame({
            scorePoints: nextHits * 65,
            accuracyPercent: acc,
            durationSec: dur,
            medianRtMs: computeMedian(rtsRef.current),
          });
        } else {
          window.setTimeout(() => {
            setFoundIndices([]);
            setWrongIndices([]);
            setWave((w) => w + 1);
          }, 220);
        }
      }
    } else {
      playMissTone();
      setWrongIndices((prev) => [...prev, cellIdx]);
    }
  };

  return (
    <div className="my-auto space-y-4 py-2">
      <div className="flex items-center justify-between text-xs font-extrabold">
        <span className="clinical-badge">
          <Eye className="h-3.5 w-3.5" />
          <span>
            {isTr ? `Tur ${wave + 1} / ${totalWaves}` : `Wave ${wave + 1} / ${totalWaves}`}
          </span>
        </span>
        <span className="clinical-metric text-muted">
          {foundIndices.length} / {targetsPerWave} {isTr ? 'Hedef' : 'Targets'}
        </span>
      </div>

      <div className="clinical-card flex items-center justify-between px-4 py-3">
        <span className="text-xs font-bold text-muted">
          {isTr ? 'Tablodaki tüm bu sembolleri bul:' : 'Find every matching target:'}
        </span>
        <span className="clinical-metric flex h-10 w-10 items-center justify-center rounded-xl bg-actionFill text-xl font-black text-white shadow-sm">
          {waveConfig.targetGlyph}
        </span>
      </div>

      <div
        className="grid gap-2"
        style={{ gridTemplateColumns: `repeat(${gridDim}, minmax(0, 1fr))` }}
      >
        {waveConfig.cells.map((glyph, idx) => {
          const isFound = foundIndices.includes(idx);
          const isWrong = wrongIndices.includes(idx);
          return (
            <button
              key={`${wave}-${idx}`}
              type="button"
              onClick={() => handleCellTap(idx)}
              className={`clinical-metric flex aspect-square items-center justify-center rounded-2xl border text-[22px] font-black transition-all active:scale-95 ${
                isFound
                  ? 'border-optimal bg-optimal text-white shadow-sm'
                  : isWrong
                    ? 'border-deviation bg-deviationSoft text-deviation'
                    : 'border-hairline bg-card text-ink hover:border-accent'
              }`}
            >
              {glyph}
            </button>
          );
        })}
      </div>
    </div>
  );
};

/* ============================================================================
 * 19. PATTERN MATRIX REASONING (Executive Fluid Deduction — 5 Waves)
 * ========================================================================== */
const MATRIX_SHAPES = ['●', '▲', '■', '◆'] as const;
const MATRIX_COLORS = ['#2563EB', '#059669', '#D97706', '#7C3AED'] as const;

interface MatrixCellSpec {
  shape: string;
  count: number;
  color: string;
}

function renderCellTokens(cell: MatrixCellSpec): string {
  return Array.from({ length: cell.count }, () => cell.shape).join(' ');
}

export const PatternMatrixGame: React.FC<ActiveGameProps> = ({
  level,
  variantSeed,
  locale,
  onCompleteGame,
}) => {
  const isTr = locale === 'tr';
  const totalWaves = 5;

  const [wave, setWave] = useState(0);
  const [correctWaves, setCorrectWaves] = useState(0);

  const startedAtRef = useRef<number>(Date.now());
  const waveStartRef = useRef<number>(Date.now());
  const rtsRef = useRef<number[]>([]);
  const doneRef = useRef(false);

  useEffect(() => {
    waveStartRef.current = Date.now();
  }, [wave]);

  const puzzle = useMemo(() => {
    const sIdx = (variantSeed + wave + level) % MATRIX_SHAPES.length;
    const cIdx = (variantSeed * 3 + wave) % MATRIX_COLORS.length;
    const ruleType = (variantSeed + wave) % 3;

    // 3x3 progression grid (8 visible + 1 missing bottom-right)
    const cells: MatrixCellSpec[] = [];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        if (ruleType === 0) {
          // Row sets shape, column sets count (1..3)
          cells.push({
            shape: MATRIX_SHAPES[(sIdx + r) % MATRIX_SHAPES.length]!,
            count: c + 1,
            color: MATRIX_COLORS[(cIdx + r) % MATRIX_COLORS.length]!,
          });
        } else if (ruleType === 1) {
          // Latin-square shape shift + row count
          cells.push({
            shape: MATRIX_SHAPES[(sIdx + r + c) % MATRIX_SHAPES.length]!,
            count: ((r + c) % 3) + 1,
            color: MATRIX_COLORS[cIdx]!,
          });
        } else {
          // Column sets color, row sets count, diagonal shape cycle
          cells.push({
            shape: MATRIX_SHAPES[(sIdx + c) % MATRIX_SHAPES.length]!,
            count: r + 1,
            color: MATRIX_COLORS[(cIdx + c) % MATRIX_COLORS.length]!,
          });
        }
      }
    }

    const answer = cells[8]!;
    const distractors: MatrixCellSpec[] = [
      {
        shape: MATRIX_SHAPES[(MATRIX_SHAPES.indexOf(answer.shape as '●') + 1) % 4]!,
        count: answer.count,
        color: answer.color,
      },
      {
        shape: answer.shape,
        count: (answer.count % 3) + 1,
        color: answer.color,
      },
      {
        shape: MATRIX_SHAPES[(MATRIX_SHAPES.indexOf(answer.shape as '●') + 2) % 4]!,
        count: ((answer.count + 1) % 3) + 1,
        color: MATRIX_COLORS[(MATRIX_COLORS.indexOf(answer.color as '#2563EB') + 1) % 4]!,
      },
    ];

    const correctOptionIndex = (variantSeed + wave * 3) % 4;
    const options: MatrixCellSpec[] = [];
    let dPtr = 0;
    for (let i = 0; i < 4; i++) {
      if (i === correctOptionIndex) {
        options.push(answer);
      } else {
        options.push(distractors[dPtr++]!);
      }
    }

    return { grid: cells.slice(0, 8), options, correctOptionIndex };
  }, [level, variantSeed, wave]);

  const handlePickOption = (optIdx: number) => {
    if (doneRef.current) return;
    rtsRef.current.push(Math.max(180, Date.now() - waveStartRef.current));
    const ok = optIdx === puzzle.correctOptionIndex;
    if (ok) {
      playHitChime();
      void triggerLightClinicalHaptic();
    } else {
      playMissTone();
    }

    const nextCorrect = correctWaves + (ok ? 1 : 0);
    setCorrectWaves(nextCorrect);

    if (wave + 1 >= totalWaves) {
      doneRef.current = true;
      const dur = Math.max(5, Math.round((Date.now() - startedAtRef.current) / 1000));
      onCompleteGame({
        scorePoints: nextCorrect * 120,
        accuracyPercent: Math.round((nextCorrect / totalWaves) * 100),
        durationSec: dur,
        medianRtMs: computeMedian(rtsRef.current),
      });
    } else {
      setWave((w) => w + 1);
    }
  };

  return (
    <div className="my-auto space-y-4 py-2">
      <div className="flex items-center justify-between text-xs font-extrabold">
        <span className="clinical-badge">
          <Sparkles className="h-3.5 w-3.5" />
          <span>
            {isTr ? `Tur ${wave + 1} / ${totalWaves}` : `Wave ${wave + 1} / ${totalWaves}`}
          </span>
        </span>
        <span className="text-muted">
          {isTr ? 'Eksik 9. kareyi tamamla' : 'Complete the missing 9th tile'}
        </span>
      </div>

      <div className="clinical-card p-4">
        <div className="grid grid-cols-3 gap-2">
          {puzzle.grid.map((cell, i) => (
            <div
              key={i}
              className="flex h-16 items-center justify-center rounded-2xl border border-hairline bg-surface text-[18px] font-black"
              style={{ color: cell.color }}
            >
              {renderCellTokens(cell)}
            </div>
          ))}
          <div className="flex h-16 items-center justify-center rounded-2xl border-2 border-dashed border-accent bg-accentSoft text-xl font-black text-accent">
            ?
          </div>
        </div>
      </div>

      <div>
        <div className="mb-2 text-xs font-extrabold text-muted">
          {isTr ? 'Doğru Örüntüyü Seç:' : 'Choose the Matching Pattern:'}
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {puzzle.options.map((opt, idx) => (
            <button
              key={`${wave}-opt-${idx}`}
              type="button"
              onClick={() => handlePickOption(idx)}
              className="flex h-14 items-center justify-center rounded-2xl border-2 border-hairline bg-card text-[18px] font-black shadow-sm transition-all hover:border-accent active:scale-95"
              style={{ color: opt.color }}
            >
              {renderCellTokens(opt)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 20. NEURO-RHYTHM SYNC (Sensorimotor Temporal Entrainment — 5 Waves)
 * ========================================================================== */
export const RhythmPacerGame: React.FC<ActiveGameProps> = ({
  level,
  variantSeed,
  locale,
  onCompleteGame,
}) => {
  const isTr = locale === 'tr';
  const totalWaves = 5;
  const intervals = [700, 600, 750, 550, 650] as const;

  const [wave, setWave] = useState(0);
  const [guideBeat, setGuideBeat] = useState(0); // 0..2 guide pulses, >=3 user tap phase
  const [pulseLit, setPulseLit] = useState(false);
  const [userTapsInWave, setUserTapsInWave] = useState(0);
  const [accuracySum, setAccuracySum] = useState(0);
  const [measuredIntervals, setMeasuredIntervals] = useState(0);

  const startedAtRef = useRef<number>(Date.now());
  const lastBeatEpochRef = useRef<number>(Date.now());
  const errorsMsRef = useRef<number[]>([]);
  const doneRef = useRef(false);

  const targetIntervalMs = intervals[(variantSeed + wave + level) % intervals.length]!;

  useEffect(() => {
    if (guideBeat >= 3) return;
    setPulseLit(true);
    playHitChime();
    lastBeatEpochRef.current = Date.now();

    const offTimer = window.setTimeout(() => setPulseLit(false), 180);
    const nextTimer = window.setTimeout(() => {
      setGuideBeat((b) => b + 1);
    }, targetIntervalMs);

    return () => {
      window.clearTimeout(offTimer);
      window.clearTimeout(nextTimer);
    };
  }, [guideBeat, targetIntervalMs, wave]);

  const handleRhythmTap = () => {
    if (doneRef.current || guideBeat < 3) return;
    const now = Date.now();
    const delta = now - lastBeatEpochRef.current;
    lastBeatEpochRef.current = now;

    const absErr = Math.abs(delta - targetIntervalMs);
    errorsMsRef.current.push(absErr);
    const beatScore = Math.max(25, Math.min(100, Math.round(100 - (absErr / targetIntervalMs) * 90)));

    if (beatScore >= 65) {
      playHitChime();
      void triggerLightClinicalHaptic();
    } else {
      playMissTone();
    }

    const nextSum = accuracySum + beatScore;
    const nextCount = measuredIntervals + 1;
    const nextWaveTaps = userTapsInWave + 1;
    setAccuracySum(nextSum);
    setMeasuredIntervals(nextCount);
    setUserTapsInWave(nextWaveTaps);

    if (nextWaveTaps >= 3) {
      if (wave + 1 >= totalWaves) {
        doneRef.current = true;
        const dur = Math.max(5, Math.round((Date.now() - startedAtRef.current) / 1000));
        const finalAcc = Math.round(nextSum / Math.max(1, nextCount));
        onCompleteGame({
          scorePoints: finalAcc * 6,
          accuracyPercent: finalAcc,
          durationSec: dur,
          medianRtMs: computeMedian(errorsMsRef.current),
        });
      } else {
        setUserTapsInWave(0);
        setGuideBeat(0);
        setWave((w) => w + 1);
      }
    }
  };

  const isListening = guideBeat < 3;

  return (
    <div className="my-auto flex flex-col justify-between space-y-5 py-2">
      <div className="flex items-center justify-between text-xs font-extrabold">
        <span className="clinical-badge clinical-badge-teal">
          <Radio className="h-3.5 w-3.5" />
          <span>
            {isTr ? `Tur ${wave + 1} / ${totalWaves}` : `Wave ${wave + 1} / ${totalWaves}`}
          </span>
        </span>
        <span className="clinical-metric text-muted">
          {targetIntervalMs} ms {isTr ? 'Tempo' : 'Cadence'}
        </span>
      </div>

      <div className="clinical-card flex flex-col items-center justify-center p-7 text-center">
        <div className="text-xs font-extrabold uppercase tracking-wider text-accent">
          {isListening
            ? isTr
              ? `1. Adım: Ritmi İzle (${guideBeat + 1}/3)`
              : `Step 1: Watch the Beat (${guideBeat + 1}/3)`
            : isTr
              ? `2. Adım: Aynı Ritimle Dokun (${userTapsInWave}/3)`
              : `Step 2: Tap Same Rhythm (${userTapsInWave}/3)`}
        </div>

        <div
          className={`mt-5 flex h-28 w-28 items-center justify-center rounded-full border-4 transition-all duration-150 ${
            pulseLit
              ? 'scale-110 border-teal-500 bg-teal-500/20 text-teal-600 dark:text-teal-300'
              : isListening
                ? 'border-hairline bg-surface text-muted'
                : 'border-accent bg-accentSoft text-accent'
          }`}
        >
          <span className="clinical-metric text-2xl font-black">
            {isListening ? `${guideBeat + 1}/3` : `${userTapsInWave}/3`}
          </span>
        </div>

        <p className="mt-4 text-xs font-medium text-muted">
          {isListening
            ? isTr
              ? 'Dairenin yanıp sönme aralığını içinden say...'
              : 'Feel the exact interval between the 3 pulses...'
            : isTr
              ? 'Şimdi aynı hızda alt butona 3 kez dokun!'
              : 'Now tap the button below 3 times at that exact pace!'}
        </p>
      </div>

      <button
        type="button"
        disabled={isListening}
        onClick={handleRhythmTap}
        className={`w-full rounded-2xl py-5 text-[16px] font-extrabold transition-all active:scale-95 ${
          isListening
            ? 'border border-hairline bg-card text-muted opacity-65'
            : 'clinical-cta text-white'
        }`}
      >
        {isListening
          ? isTr
            ? 'Ritmi Bekle...'
            : 'Listen to Tempo...'
          : isTr
            ? 'ŞİMDİ DOKUN (RİTMİ SÜRDÜR)'
            : 'TAP NOW (KEEP RHYTHM)'}
      </button>
    </div>
  );
};
