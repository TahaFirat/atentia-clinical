import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Sparkles, Star } from 'lucide-react';
import { triggerLightClinicalHaptic } from '../services/hapticsService';
import { playHitChime, playMissTone } from '../services/soundService';
import type { AppLocale } from '../types/scoring';

export interface ActiveGameProps {
  level: number;
  variantSeed: number;
  locale: AppLocale;
  onCompleteGame: (result: {
    scorePoints: number;
    accuracyPercent: number;
    durationSec: number;
  }) => void;
}

function shuffleArray<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

/* ============================================================================
 * 1. SCHULTE SPEED GRID (Infinite Mutators: Forward, Reverse, Evens, Alphabet)
 * ========================================================================== */
export const SchulteGridGame: React.FC<ActiveGameProps> = ({
  level,
  variantSeed,
  locale,
  onCompleteGame,
}) => {
  const gridDim = level >= 6 ? 5 : level >= 2 ? 4 : 3;
  const totalCells = gridDim * gridDim;
  const modeIdx = (variantSeed + level) % 4; // 0: 1->N, 1: N->1, 2: Evens 2->2N, 3: Letters A->...

  const orderedTargets = useMemo(() => {
    if (modeIdx === 1) {
      return Array.from({ length: totalCells }, (_, i) => String(totalCells - i));
    }
    if (modeIdx === 2) {
      return Array.from({ length: totalCells }, (_, i) => String((i + 1) * 2));
    }
    if (modeIdx === 3) {
      const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      return Array.from({ length: totalCells }, (_, i) => alphabet[i % alphabet.length]!);
    }
    return Array.from({ length: totalCells }, (_, i) => String(i + 1));
  }, [totalCells, modeIdx]);

  const [board, setBoard] = useState<string[]>(() => shuffleArray(orderedTargets));
  const [stepIdx, setStepIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(1);
  const [mistakes, setMistakes] = useState(0);
  const [boardCount, setBoardCount] = useState(0);
  const [wrongCell, setWrongCell] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const startMsRef = useRef<number>(Date.now());
  const doneRef = useRef(false);

  // 45s arcade timer across multiple procedural boards!
  useEffect(() => {
    startMsRef.current = Date.now();
    const timer = window.setInterval(() => {
      const sec = Math.floor((Date.now() - startMsRef.current) / 1000);
      setElapsedSec(sec);
      if (sec >= 45 && !doneRef.current) {
        doneRef.current = true;
        window.clearInterval(timer);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (elapsedSec >= 45) {
      const totalTaps = Math.max(1, boardCount * totalCells + stepIdx + mistakes);
      const acc = Math.round(((totalTaps - mistakes) / totalTaps) * 100);
      onCompleteGame({
        scorePoints: Math.max(80, score),
        accuracyPercent: Math.max(25, Math.min(100, acc)),
        durationSec: 45,
      });
    }
  }, [elapsedSec, boardCount, totalCells, stepIdx, mistakes, score, onCompleteGame]);

  const modeBanner = useMemo(() => {
    if (locale === 'tr') {
      if (modeIdx === 1) return `Geriye Doğru Bul (${totalCells} → 1)`;
      if (modeIdx === 2) return `Çift Sayıları Sırayla Bul (2 → ${totalCells * 2})`;
      if (modeIdx === 3) return `Harf Sırasıyla Bul (A → ${orderedTargets[totalCells - 1]})`;
      return `Sırayla Bul (1 → ${totalCells})`;
    }
    if (modeIdx === 1) return `Countdown Order (${totalCells} → 1)`;
    if (modeIdx === 2) return `Even Sequence (2 → ${totalCells * 2})`;
    if (modeIdx === 3) return `Alphabetical (A → ${orderedTargets[totalCells - 1]})`;
    return `Ascending Order (1 → ${totalCells})`;
  }, [locale, modeIdx, totalCells, orderedTargets]);

  const currentTarget = orderedTargets[stepIdx] ?? orderedTargets[0]!;

  const handleCellTap = (val: string) => {
    if (elapsedSec >= 45) return;
    if (val === currentTarget) {
      playHitChime(combo);
      void triggerLightClinicalHaptic();
      const nextCombo = Math.min(8, combo + 1);
      setCombo(nextCombo);
      setScore((s) => s + 35 + nextCombo * 8);

      if (stepIdx + 1 >= totalCells) {
        // Board cleared! Spawn a brand-new shuffled board with bonus!
        setScore((s) => s + 180);
        setBoardCount((c) => c + 1);
        setStepIdx(0);
        setBoard(shuffleArray(orderedTargets));
      } else {
        setStepIdx((i) => i + 1);
      }
    } else {
      playMissTone();
      setCombo(1);
      setMistakes((m) => m + 1);
      setWrongCell(val);
      window.setTimeout(() => setWrongCell(null), 260);
    }
  };

  const clearedSet = useMemo(
    () => new Set(orderedTargets.slice(0, stepIdx)),
    [orderedTargets, stepIdx]
  );

  return (
    <div className="flex flex-1 flex-col justify-between py-2">
      {/* Live HUD */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between rounded-2xl bg-card px-4 py-2.5 shadow-sm">
          <div className="clinical-metric text-[15px] font-extrabold text-ink">
            ⏱ {Math.max(0, 45 - elapsedSec)}s
          </div>
          <div className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-3 py-0.5 text-xs font-extrabold text-amber-600">
            <Flame className="h-3.5 w-3.5" />
            <span>x{combo}</span>
          </div>
          <div className="clinical-metric text-[15px] font-extrabold text-accent">
            {score} XP
          </div>
        </div>

        {/* Crystal-Clear NEXT TARGET Banner */}
        <div className="rounded-2xl border-2 border-accent bg-accentSoft px-4 py-3 text-center">
          <div className="text-xs font-bold text-muted">{modeBanner}</div>
          <div className="mt-1 flex items-center justify-center gap-2">
            <span className="text-[14px] font-bold text-ink">
              {locale === 'tr' ? 'ŞİMDİ DOKUN:' : 'TAP NOW:'}
            </span>
            <span className="clinical-metric inline-flex h-10 min-w-[44px] items-center justify-center rounded-xl bg-accent px-3 text-[22px] font-extrabold text-white shadow-sm">
              {currentTarget}
            </span>
          </div>
        </div>
      </div>

      {/* Dynamic Responsive Grid */}
      <div
        className="mx-auto my-auto grid w-full max-w-[350px] gap-2.5"
        style={{ gridTemplateColumns: `repeat(${gridDim}, minmax(0, 1fr))` }}
      >
        {board.map((val) => {
          const isDone = clearedSet.has(val);
          const isWrong = wrongCell === val;
          return (
            <button
              key={val}
              type="button"
              onClick={() => handleCellTap(val)}
              className={`clinical-metric flex aspect-square items-center justify-center rounded-2xl border-2 text-[22px] font-extrabold transition-all active:scale-95 ${
                isWrong
                  ? 'border-deviation bg-deviation text-white'
                  : isDone
                    ? 'border-optimal/40 bg-optimalSoft text-optimal opacity-55'
                    : 'border-hairline bg-card text-ink shadow-card hover:border-accent'
              }`}
            >
              {val}
            </button>
          );
        })}
      </div>

      <div className="text-center text-xs font-bold text-muted">
        {locale === 'tr'
          ? `Tamamlanan Tablo: ${boardCount} · Gözünü merkezde tutarak tara`
          : `Boards Swept: ${boardCount} · Keep your gaze centered`}
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. MEMORY MATRIX (Lumosity / Impulse Spatial Pattern + Decoy Mutator)
 * ========================================================================== */
export const MemoryMatrixGame: React.FC<ActiveGameProps> = ({
  level,
  variantSeed,
  locale,
  onCompleteGame,
}) => {
  const totalWaves = 5;
  const [wave, setWave] = useState(1);
  const [span, setSpan] = useState(() => Math.min(7, 3 + Math.floor((level - 1) / 2)));
  const [phase, setPhase] = useState<'MEMORIZE' | 'RECALL' | 'FEEDBACK'>('MEMORIZE');
  const [targets, setTargets] = useState<Set<number>>(() => new Set());
  const [decoys, setDecoys] = useState<Set<number>>(() => new Set());
  const [picked, setPicked] = useState<Set<number>>(() => new Set());
  const [wrongPicks, setWrongPicks] = useState<Set<number>>(() => new Set());
  const [score, setScore] = useState(0);
  const [perfectWaves, setPerfectWaves] = useState(0);
  const startMsRef = useRef<number>(Date.now());

  const gridDim = span >= 6 || level >= 5 ? 4 : 3;
  const cellTotal = gridDim * gridDim;
  const useDecoyMutator = (level + variantSeed) % 3 === 0 && cellTotal >= 16;

  const setupWave = useCallback(
    (nextSpan: number) => {
      const dim = nextSpan >= 6 || level >= 5 ? 4 : 3;
      const total = dim * dim;
      const indices = shuffleArray(Array.from({ length: total }, (_, i) => i));
      const tSet = new Set(indices.slice(0, Math.min(total - 2, nextSpan)));
      const dSet =
        useDecoyMutator && total >= 16 ? new Set(indices.slice(nextSpan, nextSpan + 2)) : new Set<number>();

      setTargets(tSet);
      setDecoys(dSet);
      setPicked(new Set());
      setWrongPicks(new Set());
      setPhase('MEMORIZE');
    },
    [level, useDecoyMutator]
  );

  useEffect(() => {
    setupWave(span);
  }, [wave, setupWave, span]);

  useEffect(() => {
    if (phase !== 'MEMORIZE') return;
    const t = window.setTimeout(() => {
      setPhase('RECALL');
    }, 1250);
    return () => window.clearTimeout(t);
  }, [phase, wave]);

  const advanceWave = (wasClean: boolean) => {
    if (wave >= totalWaves) {
      const finalClean = perfectWaves + (wasClean ? 1 : 0);
      const acc = Math.round((finalClean / totalWaves) * 100);
      onCompleteGame({
        scorePoints: Math.max(90, score + (wasClean ? 160 : 40)),
        accuracyPercent: Math.max(35, acc),
        durationSec: Math.max(12, Math.round((Date.now() - startMsRef.current) / 1000)),
      });
      return;
    }
    const nextSpan = wasClean ? Math.min(9, span + 1) : Math.max(3, span - 1);
    setSpan(nextSpan);
    setWave((w) => w + 1);
  };

  const handleTileTap = (idx: number) => {
    if (phase !== 'RECALL' || picked.has(idx) || wrongPicks.has(idx)) return;

    if (targets.has(idx)) {
      playHitChime(picked.size + 1);
      void triggerLightClinicalHaptic();
      const nextPicked = new Set(picked);
      nextPicked.add(idx);
      setPicked(nextPicked);
      setScore((s) => s + 55);

      if (nextPicked.size >= targets.size) {
        const clean = wrongPicks.size === 0;
        if (clean) setPerfectWaves((p) => p + 1);
        setPhase('FEEDBACK');
        window.setTimeout(() => advanceWave(clean), 650);
      }
    } else {
      playMissTone();
      const nextWrong = new Set(wrongPicks);
      nextWrong.add(idx);
      setWrongPicks(nextWrong);
      if (nextWrong.size >= 2) {
        setPhase('FEEDBACK');
        window.setTimeout(() => advanceWave(false), 750);
      }
    }
  };

  return (
    <div className="flex flex-1 flex-col justify-between py-2">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between rounded-2xl bg-card px-4 py-2.5 shadow-sm">
          <span className="clinical-metric text-[14px] font-extrabold text-ink">
            {locale === 'tr' ? `Tur ${wave} / ${totalWaves}` : `Wave ${wave} / ${totalWaves}`}
          </span>
          <span className="rounded-full bg-emerald-500/15 px-3 py-0.5 text-xs font-extrabold text-emerald-600">
            {span} {locale === 'tr' ? 'Kare' : 'Tiles'}
          </span>
          <span className="clinical-metric text-[15px] font-extrabold text-accent">
            {score} XP
          </span>
        </div>

        <div className="rounded-2xl border border-hairline bg-card px-4 py-3 text-center shadow-sm">
          <div className="text-[15px] font-extrabold text-ink">
            {phase === 'MEMORIZE'
              ? locale === 'tr'
                ? '👀 Yeşil Karelerin Yerini Ezberle!'
                : '👀 Memorize the Green Tiles!'
              : phase === 'RECALL'
                ? locale === 'tr'
                  ? `✨ Hatırladığın ${targets.size} Kareye Dokun!`
                  : `✨ Tap All ${targets.size} Tiles You Saw!`
                : locale === 'tr'
                  ? 'Harika! Sonraki Desen Geliyor...'
                  : 'Nice! Next Pattern Loading...'}
          </div>
          {useDecoyMutator && phase === 'MEMORIZE' && (
            <div className="mt-0.5 text-xs font-bold text-deviation">
              {locale === 'tr'
                ? 'Kırmızı kareler çeldiricidir — onlara basma!'
                : 'Ignore red decoy tiles!'}
            </div>
          )}
        </div>
      </div>

      <div
        className="mx-auto my-auto grid w-full max-w-[330px] gap-3"
        style={{ gridTemplateColumns: `repeat(${gridDim}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: cellTotal }, (_, idx) => {
          const isTarget = targets.has(idx);
          const isDecoy = decoys.has(idx);
          const isPicked = picked.has(idx);
          const isWrong = wrongPicks.has(idx);

          let cellClass = 'border-hairline bg-card';
          if (phase === 'MEMORIZE' || phase === 'FEEDBACK') {
            if (isTarget) cellClass = 'border-optimal bg-optimal text-white scale-[1.03] shadow-md';
            else if (isDecoy && phase === 'MEMORIZE')
              cellClass = 'border-deviation bg-deviation/85 text-white';
          } else if (isPicked) {
            cellClass = 'border-optimal bg-optimal text-white shadow-sm';
          } else if (isWrong) {
            cellClass = 'border-deviation bg-deviation text-white';
          }

          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleTileTap(idx)}
              className={`flex aspect-square items-center justify-center rounded-2xl border-2 transition-all active:scale-95 ${cellClass}`}
            >
              {(isPicked || (phase !== 'RECALL' && isTarget)) && (
                <Star className="h-6 w-6 fill-current" />
              )}
            </button>
          );
        })}
      </div>

      <div className="text-center text-xs font-bold text-muted">
        {locale === 'tr'
          ? `Bulunan: ${picked.size} / ${targets.size}`
          : `Found: ${picked.size} / ${targets.size}`}
      </div>
    </div>
  );
};

/* ============================================================================
 * 3. SEQUENCE TRAIL (Corsi Ordered Path + Reverse Mutator)
 * ========================================================================== */
export const SequenceTrailGame: React.FC<ActiveGameProps> = ({
  level,
  variantSeed,
  locale,
  onCompleteGame,
}) => {
  const totalWaves = 5;
  const [wave, setWave] = useState(1);
  const [seqLen, setSeqLen] = useState(() => Math.min(7, 3 + Math.floor((level - 1) / 2)));
  const [sequence, setSequence] = useState<number[]>([]);
  const [litStep, setLitStep] = useState<number>(-1);
  const [phase, setPhase] = useState<'SHOWING' | 'INPUT' | 'FEEDBACK'>('SHOWING');
  const [userIdx, setUserIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [cleanCount, setCleanCount] = useState(0);
  const [flashCell, setFlashCell] = useState<{ idx: number; ok: boolean } | null>(null);
  const startMsRef = useRef<number>(Date.now());

  const isReverse = level >= 3 && (wave + variantSeed) % 3 === 0;

  useEffect(() => {
    const picked = shuffleArray([0, 1, 2, 3, 4, 5, 6, 7, 8]).slice(0, seqLen);
    setSequence(picked);
    setUserIdx(0);
    setPhase('SHOWING');
    setLitStep(0);
  }, [wave, seqLen]);

  useEffect(() => {
    if (phase !== 'SHOWING') return;
    if (litStep >= sequence.length) {
      const t = window.setTimeout(() => {
        setLitStep(-1);
        setPhase('INPUT');
      }, 300);
      return () => window.clearTimeout(t);
    }
    playHitChime(litStep + 1);
    const t = window.setTimeout(() => {
      setLitStep((s) => s + 1);
    }, 620);
    return () => window.clearTimeout(t);
  }, [phase, litStep, sequence]);

  const expectedOrder = useMemo(
    () => (isReverse ? [...sequence].reverse() : sequence),
    [sequence, isReverse]
  );

  const nextWave = (ok: boolean) => {
    if (wave >= totalWaves) {
      const wins = cleanCount + (ok ? 1 : 0);
      onCompleteGame({
        scorePoints: Math.max(90, score + (ok ? 150 : 30)),
        accuracyPercent: Math.max(30, Math.round((wins / totalWaves) * 100)),
        durationSec: Math.max(12, Math.round((Date.now() - startMsRef.current) / 1000)),
      });
      return;
    }
    setSeqLen((l) => (ok ? Math.min(8, l + 1) : Math.max(3, l - 1)));
    setWave((w) => w + 1);
  };

  const handlePadTap = (cellIdx: number) => {
    if (phase !== 'INPUT') return;
    const expected = expectedOrder[userIdx];
    if (cellIdx === expected) {
      playHitChime(userIdx + 2);
      void triggerLightClinicalHaptic();
      setFlashCell({ idx: cellIdx, ok: true });
      window.setTimeout(() => setFlashCell(null), 220);
      setScore((s) => s + 60);

      if (userIdx + 1 >= expectedOrder.length) {
        setCleanCount((c) => c + 1);
        setPhase('FEEDBACK');
        window.setTimeout(() => nextWave(true), 550);
      } else {
        setUserIdx((u) => u + 1);
      }
    } else {
      playMissTone();
      setFlashCell({ idx: cellIdx, ok: false });
      setPhase('FEEDBACK');
      window.setTimeout(() => {
        setFlashCell(null);
        nextWave(false);
      }, 650);
    }
  };

  const activeShowCell =
    phase === 'SHOWING' && litStep >= 0 && litStep < sequence.length
      ? sequence[litStep]
      : -1;

  return (
    <div className="flex flex-1 flex-col justify-between py-2">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between rounded-2xl bg-card px-4 py-2.5 shadow-sm">
          <span className="clinical-metric text-[14px] font-extrabold text-ink">
            {locale === 'tr' ? `Tur ${wave} / ${totalWaves}` : `Wave ${wave} / ${totalWaves}`}
          </span>
          <span
            className={`rounded-full px-3 py-0.5 text-xs font-extrabold ${
              isReverse ? 'bg-amber-500/15 text-amber-600' : 'bg-sky-500/15 text-sky-600'
            }`}
          >
            {isReverse
              ? locale === 'tr'
                ? '🔄 TERS SIRA!'
                : '🔄 REVERSE ORDER!'
              : locale === 'tr'
                ? '➡️ AYNI SIRA'
                : '➡️ SAME ORDER'}
          </span>
          <span className="clinical-metric text-[15px] font-extrabold text-accent">
            {score} XP
          </span>
        </div>

        <div className="rounded-2xl border border-hairline bg-card px-4 py-3 text-center shadow-sm">
          <div className="text-[15px] font-extrabold text-ink">
            {phase === 'SHOWING'
              ? locale === 'tr'
                ? '👀 Yanan Sırayı İzle...'
                : '👀 Watch the Sequence...'
              : isReverse
                ? locale === 'tr'
                  ? '🔄 SONDAN BAŞA Doğru Sırayla Dokun!'
                  : '🔄 Tap in REVERSE Order (Last to First)!'
                : locale === 'tr'
                  ? '✨ Yandığı Sırayla Tek Tek Dokun!'
                  : '✨ Tap in the Exact Same Order!'}
          </div>
        </div>
      </div>

      <div className="mx-auto my-auto grid w-full max-w-[320px] grid-cols-3 gap-3">
        {Array.from({ length: 9 }, (_, idx) => {
          const isLit = activeShowCell === idx;
          const isFlashOk = flashCell?.idx === idx && flashCell.ok;
          const isFlashErr = flashCell?.idx === idx && !flashCell.ok;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => handlePadTap(idx)}
              className={`clinical-metric flex aspect-square items-center justify-center rounded-2xl border-2 text-[24px] font-extrabold transition-all active:scale-95 ${
                isLit
                  ? 'scale-105 border-sky-500 bg-sky-500 text-white shadow-lg'
                  : isFlashOk
                    ? 'border-optimal bg-optimal text-white'
                    : isFlashErr
                      ? 'border-deviation bg-deviation text-white'
                      : 'border-hairline bg-card text-ink shadow-card'
              }`}
            >
              {isLit ? litStep + 1 : ''}
            </button>
          );
        })}
      </div>

      <div className="text-center text-xs font-bold text-muted">
        {locale === 'tr'
          ? `Adım: ${userIdx} / ${expectedOrder.length}`
          : `Step: ${userIdx} / ${expectedOrder.length}`}
      </div>
    </div>
  );
};

/* ============================================================================
 * 4. TWIN FINDER (Impulse "Identical Items" Rapid Visual Pair Scan)
 * ========================================================================== */
const TWIN_SHAPES = ['★', '◆', '▲', '●', '⬢', '✦', '❖', '⬟'] as const;
const TWIN_COLORS = [
  { name: 'indigo', cls: 'text-indigo-600 bg-indigo-500/12 border-indigo-500/30' },
  { name: 'emerald', cls: 'text-emerald-600 bg-emerald-500/12 border-emerald-500/30' },
  { name: 'rose', cls: 'text-rose-600 bg-rose-500/12 border-rose-500/30' },
  { name: 'amber', cls: 'text-amber-600 bg-amber-500/12 border-amber-500/30' },
] as const;

interface TwinBadgeCard {
  uid: number;
  signature: string;
  symbol: string;
  count: number;
  colorIdx: number;
}

function generateTwinBoard(cardCount: number): TwinBadgeCard[] {
  const pool: Array<{ signature: string; symbol: string; count: number; colorIdx: number }> = [];
  for (let s = 0; s < TWIN_SHAPES.length; s++) {
    for (let c = 0; c < TWIN_COLORS.length; c++) {
      for (const cnt of [1, 2, 3]) {
        pool.push({
          signature: `${s}-${c}-${cnt}`,
          symbol: TWIN_SHAPES[s]!,
          count: cnt,
          colorIdx: c,
        });
      }
    }
  }
  const shuffled = shuffleArray(pool);
  const twinItem = shuffled[0]!;
  const others = shuffled.slice(1, cardCount - 1);
  const combined = shuffleArray([twinItem, twinItem, ...others]);
  return combined.map((item, idx) => ({ uid: idx, ...item }));
}

export const TwinFinderGame: React.FC<ActiveGameProps> = ({
  level,
  locale,
  onCompleteGame,
}) => {
  const cardCount = level >= 5 ? 12 : level >= 2 ? 9 : 6;
  const cols = cardCount === 12 ? 3 : 3;
  const [cards, setCards] = useState<TwinBadgeCard[]>(() => generateTwinBoard(cardCount));
  const [selectedUid, setSelectedUid] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(1);
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [remainingSec, setRemainingSec] = useState(45);
  const doneRef = useRef(false);

  useEffect(() => {
    const start = Date.now();
    const timer = window.setInterval(() => {
      const rem = Math.max(0, 45 - Math.floor((Date.now() - start) / 1000));
      setRemainingSec(rem);
      if (rem <= 0 && !doneRef.current) {
        doneRef.current = true;
        window.clearInterval(timer);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (remainingSec <= 0) {
      const total = Math.max(1, hits + misses);
      onCompleteGame({
        scorePoints: Math.max(85, score),
        accuracyPercent: Math.max(30, Math.round((hits / total) * 100)),
        durationSec: 45,
      });
    }
  }, [remainingSec, hits, misses, score, onCompleteGame]);

  const handleCardTap = (card: TwinBadgeCard) => {
    if (remainingSec <= 0) return;
    if (selectedUid === null) {
      void triggerLightClinicalHaptic();
      setSelectedUid(card.uid);
      return;
    }
    if (selectedUid === card.uid) {
      setSelectedUid(null);
      return;
    }

    const first = cards.find((c) => c.uid === selectedUid);
    if (first && first.signature === card.signature) {
      playHitChime(combo);
      void triggerLightClinicalHaptic();
      const nextCombo = Math.min(8, combo + 1);
      setCombo(nextCombo);
      setHits((h) => h + 1);
      setScore((s) => s + 90 + nextCombo * 15);
      setSelectedUid(null);
      setCards(generateTwinBoard(cardCount));
    } else {
      playMissTone();
      setCombo(1);
      setMisses((m) => m + 1);
      setSelectedUid(null);
    }
  };

  return (
    <div className="flex flex-1 flex-col justify-between py-2">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between rounded-2xl bg-card px-4 py-2.5 shadow-sm">
          <span className="clinical-metric text-[15px] font-extrabold text-ink">
            ⏱ {remainingSec}s
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-pink-500/15 px-3 py-0.5 text-xs font-extrabold text-pink-600">
            <Sparkles className="h-3.5 w-3.5" />
            <span>x{combo}</span>
          </span>
          <span className="clinical-metric text-[15px] font-extrabold text-accent">
            {score} XP
          </span>
        </div>

        <div className="rounded-2xl border border-hairline bg-card px-4 py-2.5 text-center text-[14.5px] font-extrabold text-ink shadow-sm">
          {locale === 'tr'
            ? '🔍 Birebir AYNI Olan 2 İkiz Kartı Bul ve Dokun!'
            : '🔍 Find & Tap the 2 Identical Twin Cards!'}
        </div>
      </div>

      <div
        className="mx-auto my-auto grid w-full max-w-[340px] gap-2.5"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      >
        {cards.map((c) => {
          const palette = TWIN_COLORS[c.colorIdx]!;
          const isSel = selectedUid === c.uid;
          return (
            <button
              key={c.uid}
              type="button"
              onClick={() => handleCardTap(c)}
              className={`flex h-24 items-center justify-center gap-1 rounded-2xl border-2 text-[24px] font-extrabold transition-all active:scale-95 ${
                isSel
                  ? 'scale-105 border-accent bg-accent text-white shadow-lg'
                  : `${palette.cls} bg-card shadow-sm`
              }`}
            >
              {Array.from({ length: c.count }, (_, i) => (
                <span key={i}>{c.symbol}</span>
              ))}
            </button>
          );
        })}
      </div>

      <div className="text-center text-xs font-bold text-muted">
        {locale === 'tr' ? `Eşleşen İkizler: ${hits}` : `Twins Matched: ${hits}`}
      </div>
    </div>
  );
};
