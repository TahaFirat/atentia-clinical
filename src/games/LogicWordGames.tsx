import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  Flame,
  Lock,
  Radar,
  RotateCcw,
  Sparkles,
  Unlock,
} from 'lucide-react';
import { triggerLightClinicalHaptic } from '../services/hapticsService';
import { playHitChime, playMissTone } from '../services/soundService';
import type { ActiveGameProps } from './BoardMemoryGames';

function createSeededRng(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function seededShuffle<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

/* ============================================================================
 * 13. PATH FINDER (Yol Çizici / İz Bağlantısı — Procedural Waypoint Trail)
 * ========================================================================== */
interface PathPuzzle {
  gridDim: number;
  waypoints: Map<number, number>;
  maxWaypoint: number;
  walls: Set<number>;
  startIdx: number;
}

function getOrthogonalNeighbors(idx: number, gridDim: number): number[] {
  const r = Math.floor(idx / gridDim);
  const c = idx % gridDim;
  const out: number[] = [];
  if (r > 0) out.push((r - 1) * gridDim + c);
  if (r < gridDim - 1) out.push((r + 1) * gridDim + c);
  if (c > 0) out.push(r * gridDim + (c - 1));
  if (c < gridDim - 1) out.push(r * gridDim + (c + 1));
  return out;
}

function isOrthogonallyAdjacent(a: number, b: number, gridDim: number): boolean {
  const ra = Math.floor(a / gridDim);
  const ca = a % gridDim;
  const rb = Math.floor(b / gridDim);
  const cb = b % gridDim;
  return Math.abs(ra - rb) + Math.abs(ca - cb) === 1;
}

function generatePathPuzzle(
  gridDim: number,
  waypointCount: number,
  wallCount: number,
  seedVal: number
): PathPuzzle {
  const rng = createSeededRng(seedVal);
  const totalCells = gridDim * gridDim;
  const targetLen =
    gridDim >= 5
      ? Math.min(totalCells - wallCount - 2, Math.max(waypointCount * 2 + 2, 13))
      : Math.min(totalCells - wallCount - 1, Math.max(waypointCount * 2 + 1, 9));

  let bestWalk: number[] = [];
  const allCells = seededShuffle(
    Array.from({ length: totalCells }, (_, i) => i),
    rng
  );

  for (let attempt = 0; attempt < 24 && bestWalk.length < targetLen; attempt++) {
    const startCell = allCells[attempt % allCells.length]!;
    const visited = new Set<number>([startCell]);
    const path: number[] = [startCell];
    let budget = 320;

    const dfs = (): boolean => {
      if (path.length >= targetLen) return true;
      if (budget <= 0) return false;
      budget -= 1;

      const head = path[path.length - 1]!;
      const neighbors = seededShuffle(getOrthogonalNeighbors(head, gridDim), rng);
      for (const nb of neighbors) {
        if (visited.has(nb)) continue;
        visited.add(nb);
        path.push(nb);
        if (path.length > bestWalk.length) {
          bestWalk = [...path];
        }
        if (dfs()) return true;
        path.pop();
        visited.delete(nb);
      }
      return false;
    };

    if (dfs()) {
      bestWalk = [...path];
      break;
    }
  }

  // Guaranteed serpentine fallback so solvability is 100% mathematical certainty
  if (bestWalk.length < waypointCount + 3) {
    const snake: number[] = [];
    for (let r = 0; r < gridDim; r++) {
      for (let c = 0; c < gridDim; c++) {
        const col = r % 2 === 0 ? c : gridDim - 1 - c;
        snake.push(r * gridDim + col);
      }
    }
    bestWalk = snake.slice(0, Math.max(waypointCount + 3, targetLen));
  }

  const waypoints = new Map<number, number>();
  for (let w = 1; w <= waypointCount; w++) {
    const posInWalk =
      w === 1
        ? 0
        : w === waypointCount
          ? bestWalk.length - 1
          : Math.round(((w - 1) * (bestWalk.length - 1)) / (waypointCount - 1));
    const cellIdx = bestWalk[posInWalk]!;
    waypoints.set(cellIdx, w);
  }

  const walkSet = new Set(bestWalk);
  const candidateWalls = seededShuffle(
    Array.from({ length: totalCells }, (_, i) => i).filter((i) => !walkSet.has(i)),
    rng
  );
  const walls = new Set(candidateWalls.slice(0, Math.min(wallCount, candidateWalls.length)));

  return {
    gridDim,
    waypoints,
    maxWaypoint: waypointCount,
    walls,
    startIdx: bestWalk[0]!,
  };
}

export const PathFinderGame: React.FC<ActiveGameProps> = ({
  level,
  variantSeed,
  locale,
  onCompleteGame,
}) => {
  const totalWaves = 5;
  const [wave, setWave] = useState(1);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(1);
  const [mistakes, setMistakes] = useState(0);
  const [validSteps, setValidSteps] = useState(0);
  const [wrongIdx, setWrongIdx] = useState<number | null>(null);
  const [hintText, setHintText] = useState<string | null>(null);
  const [phase, setPhase] = useState<'PLAYING' | 'CLEARED'>('PLAYING');

  const startMsRef = useRef<number>(Date.now());
  const doneRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const registerTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const puzzle = useMemo(() => {
    const gridDim = level >= 4 || wave >= 4 ? 5 : 4;
    const waypointCount =
      gridDim === 5 && (level >= 3 || wave >= 4) ? 5 : 4;
    const wallCount =
      gridDim === 5
        ? Math.min(6, 3 + Math.floor(level / 2))
        : Math.min(4, 2 + Math.floor(level / 3));
    const seedVal =
      variantSeed * 7919 + level * 104729 + wave * 3571 + (wave * 97);
    return generatePathPuzzle(gridDim, waypointCount, wallCount, seedVal);
  }, [level, variantSeed, wave]);

  const [trail, setTrail] = useState<number[]>(() => [puzzle.startIdx]);

  useEffect(() => {
    setTrail([puzzle.startIdx]);
    setWrongIdx(null);
    setHintText(null);
    setPhase('PLAYING');
  }, [puzzle]);

  const reachedWaypoint = useMemo(() => {
    let reached = 1;
    for (const idx of trail) {
      if (puzzle.waypoints.get(idx) === reached + 1) {
        reached += 1;
      }
    }
    return reached;
  }, [trail, puzzle.waypoints]);

  const headIdx = trail[trail.length - 1] ?? puzzle.startIdx;
  const nextWaypoint = Math.min(puzzle.maxWaypoint, reachedWaypoint + 1);

  const trailOrderMap = useMemo(() => {
    const map = new Map<number, number>();
    trail.forEach((cell, i) => map.set(cell, i));
    return map;
  }, [trail]);

  const validNeighborSet = useMemo(() => {
    if (phase !== 'PLAYING') return new Set<number>();
    const nbs = getOrthogonalNeighbors(headIdx, puzzle.gridDim);
    return new Set(
      nbs.filter((nb) => {
        if (puzzle.walls.has(nb)) return false;
        if (trailOrderMap.has(nb)) return false;
        const wp = puzzle.waypoints.get(nb);
        if (wp !== undefined && wp > nextWaypoint) return false;
        return true;
      })
    );
  }, [phase, headIdx, puzzle, trailOrderMap, nextWaypoint]);

  const showTransientError = (cellIdx: number, msgTr: string, msgEn: string) => {
    playMissTone();
    setCombo(1);
    setMistakes((m) => m + 1);
    setWrongIdx(cellIdx);
    setHintText(locale === 'tr' ? msgTr : msgEn);
    registerTimeout(() => setWrongIdx(null), 280);
  };

  const handleCellTap = (cellIdx: number) => {
    if (phase !== 'PLAYING' || doneRef.current) return;
    if (cellIdx === headIdx) return;

    // Allow 1-step backtrack when tapping the previous trail cell
    if (trail.length >= 2 && cellIdx === trail[trail.length - 2]) {
      void triggerLightClinicalHaptic();
      setTrail((prev) => prev.slice(0, -1));
      setHintText(null);
      return;
    }

    if (puzzle.walls.has(cellIdx)) {
      showTransientError(
        cellIdx,
        'Duvar (#) kilitli! Açık karelerden dolaş.',
        'Blocked wall (#)! Route around open tiles.'
      );
      return;
    }

    if (!isOrthogonallyAdjacent(headIdx, cellIdx, puzzle.gridDim)) {
      setHintText(
        locale === 'tr'
          ? 'Parlayan uç noktanın hemen komşusu olan kareye dokun!'
          : 'Tap a glowing neighbor right next to your path tip!'
      );
      return;
    }

    if (trailOrderMap.has(cellIdx)) {
      showTransientError(
        cellIdx,
        'Kendi izini kesemezsin! Geri almak için bir önceki kareye dokun.',
        'Cannot cross your own trail! Tap the previous tile to undo.'
      );
      return;
    }

    const wpAtCell = puzzle.waypoints.get(cellIdx);
    if (wpAtCell !== undefined && wpAtCell > nextWaypoint) {
      showTransientError(
        cellIdx,
        `Önce ${nextWaypoint} numaralı hedefe uğramalısın!`,
        `Connect waypoint ${nextWaypoint} first!`
      );
      return;
    }

    // Valid step!
    void triggerLightClinicalHaptic();
    setHintText(null);
    const nextTrail = [...trail, cellIdx];
    setTrail(nextTrail);
    setValidSteps((v) => v + 1);

    if (wpAtCell === nextWaypoint) {
      const nextC = Math.min(8, combo + 1);
      playHitChime(nextC);
      setCombo(nextC);
      const stepBonus = 55 + nextC * 12;

      if (nextWaypoint >= puzzle.maxWaypoint) {
        const waveBonus = 130;
        const nextTotalScore = score + stepBonus + waveBonus;
        setScore(nextTotalScore);
        setPhase('CLEARED');

        registerTimeout(() => {
          if (wave >= totalWaves && !doneRef.current) {
            doneRef.current = true;
            const totalActions = Math.max(1, validSteps + 1 + mistakes);
            const acc = Math.round(((validSteps + 1) / totalActions) * 100);
            onCompleteGame({
              scorePoints: Math.max(110, nextTotalScore),
              accuracyPercent: Math.max(35, Math.min(100, acc)),
              durationSec: Math.max(12, Math.round((Date.now() - startMsRef.current) / 1000)),
            });
          } else {
            setWave((w) => w + 1);
          }
        }, 520);
      } else {
        setScore((s) => s + stepBonus);
      }
    } else {
      playHitChime(Math.max(1, Math.min(3, combo)));
      setScore((s) => s + 14);
    }
  };

  const handleResetTrail = () => {
    if (phase !== 'PLAYING') return;
    void triggerLightClinicalHaptic();
    setTrail([puzzle.startIdx]);
    setHintText(null);
  };

  const totalCells = puzzle.gridDim * puzzle.gridDim;

  return (
    <div className="flex flex-1 flex-col justify-between py-2">
      {/* Live HUD */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between rounded-2xl bg-card px-4 py-2.5 shadow-sm">
          <span className="clinical-metric text-[14px] font-extrabold text-ink">
            {locale === 'tr' ? `Tur ${wave} / ${totalWaves}` : `Wave ${wave} / ${totalWaves}`}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/15 px-3 py-0.5 text-xs font-extrabold text-cyan-600 dark:text-cyan-400">
            <Flame className="h-3.5 w-3.5" />
            <span>x{combo}</span>
          </span>
          <span className="clinical-metric text-[15px] font-extrabold text-accent">
            {score} XP
          </span>
        </div>

        <div className="rounded-2xl border-2 border-cyan-500/40 bg-cyan-500/10 px-4 py-2.5 text-center">
          <div className="flex items-center justify-center gap-1.5 text-[14px] font-extrabold text-ink">
            {phase === 'CLEARED' ? (
              <span className="text-optimal">
                {locale === 'tr'
                  ? '✨ Rota Tamamlandı! Yeni Harita Açılıyor...'
                  : '✨ Trail Connected! Next Grid Loading...'}
              </span>
            ) : (
              <>
                <span>
                  {locale === 'tr' ? 'Sıradaki Hedef:' : 'Next Waypoint:'}
                </span>
                <span className="clinical-metric inline-flex h-7 min-w-[28px] items-center justify-center rounded-lg bg-cyan-600 px-2 text-[15px] font-extrabold text-white shadow-sm">
                  {reachedWaypoint} → {nextWaypoint}
                </span>
                <span className="text-xs font-bold text-muted">
                  ({puzzle.maxWaypoint} {locale === 'tr' ? 'hedef' : 'nodes'})
                </span>
              </>
            )}
          </div>
          {hintText && (
            <div className="mt-1 text-xs font-bold text-amber-600 dark:text-amber-400">
              {hintText}
            </div>
          )}
        </div>
      </div>

      {/* Procedural Waypoint & Wall Grid */}
      <div
        className="mx-auto my-auto grid w-full max-w-[340px] gap-2"
        style={{ gridTemplateColumns: `repeat(${puzzle.gridDim}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: totalCells }, (_, idx) => {
          const isWall = puzzle.walls.has(idx);
          const wpNum = puzzle.waypoints.get(idx);
          const inTrail = trailOrderMap.has(idx);
          const isHead = idx === headIdx;
          const isValidNext = validNeighborSet.has(idx);
          const isWrong = wrongIdx === idx;
          const isNextGoal = wpNum === nextWaypoint && !inTrail;

          let cls = 'border-hairline bg-card text-ink shadow-sm';
          if (isWrong) {
            cls = 'scale-95 border-deviation bg-deviation text-white';
          } else if (isWall) {
            cls =
              'border-slate-500/30 bg-slate-500/15 text-muted/70 cursor-not-allowed';
          } else if (isHead) {
            cls =
              'scale-[1.04] border-cyan-500 bg-cyan-600 text-white shadow-md ring-2 ring-cyan-400/50';
          } else if (inTrail) {
            cls = 'border-optimal bg-optimal/90 text-white shadow-sm';
          } else if (isNextGoal) {
            cls =
              'border-amber-500 bg-amber-500/18 text-amber-600 dark:text-amber-300 shadow-sm ring-2 ring-amber-400/35';
          } else if (wpNum !== undefined) {
            cls = 'border-accent/55 bg-accentSoft text-accent font-extrabold';
          } else if (isValidNext) {
            cls =
              'border-cyan-500/55 bg-cyan-500/10 text-cyan-600 dark:text-cyan-300';
          }

          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleCellTap(idx)}
              className={`clinical-metric flex aspect-square items-center justify-center rounded-2xl border-2 text-[20px] font-extrabold transition-all active:scale-95 ${cls}`}
            >
              {isWall ? (
                <span className="text-[18px] font-black opacity-65">#</span>
              ) : wpNum !== undefined ? (
                <span>{wpNum}</span>
              ) : inTrail ? (
                <span className="h-2.5 w-2.5 rounded-full bg-white" />
              ) : isValidNext ? (
                <span className="h-2 w-2 rounded-full bg-cyan-500/70" />
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Bottom Helper & Trail Reset */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-muted">
          {locale === 'tr'
            ? 'Geri adım: bir önceki kareye dokun'
            : 'Undo step: tap previous trail tile'}
        </span>
        <button
          type="button"
          onClick={handleResetTrail}
          className="inline-flex items-center gap-1.5 rounded-xl border border-hairline bg-card px-3 py-1.5 text-xs font-extrabold text-ink shadow-sm active:scale-95"
        >
          <RotateCcw className="h-3.5 w-3.5 text-cyan-600" />
          <span>{locale === 'tr' ? 'İzi Sıfırla' : 'Reset Trail'}</span>
        </button>
      </div>
    </div>
  );
};

/* ============================================================================
 * 14. COLOR CASCADE (Hızlı Ayıklama Şelalesi — Peak "Must Sort" Conveyor)
 * ========================================================================== */
interface CascadeItemDef {
  id: string;
  icon: string;
  tr: string;
  en: string;
  chipCls: string;
}

const CASCADE_ITEMS: readonly CascadeItemDef[] = [
  {
    id: 'APPLE',
    icon: '🍎',
    tr: 'Elma',
    en: 'Apple',
    chipCls: 'border-rose-500/35 bg-rose-500/12 text-rose-600 dark:text-rose-300',
  },
  {
    id: 'CRYSTAL',
    icon: '💎',
    tr: 'Kristal',
    en: 'Crystal',
    chipCls: 'border-sky-500/35 bg-sky-500/12 text-sky-600 dark:text-sky-300',
  },
  {
    id: 'BOLT',
    icon: '⚡',
    tr: 'Şimşek',
    en: 'Bolt',
    chipCls: 'border-amber-500/35 bg-amber-500/12 text-amber-600 dark:text-amber-300',
  },
  {
    id: 'LEAF',
    icon: '🌿',
    tr: 'Yaprak',
    en: 'Leaf',
    chipCls: 'border-emerald-500/35 bg-emerald-500/12 text-emerald-600 dark:text-emerald-300',
  },
  {
    id: 'FLAME',
    icon: '🔥',
    tr: 'Ateş',
    en: 'Fire',
    chipCls: 'border-orange-500/35 bg-orange-500/12 text-orange-600 dark:text-orange-300',
  },
  {
    id: 'PLANET',
    icon: '🪐',
    tr: 'Gezegen',
    en: 'Planet',
    chipCls: 'border-violet-500/35 bg-violet-500/12 text-violet-600 dark:text-violet-300',
  },
] as const;

export const ColorCascadeGame: React.FC<ActiveGameProps> = ({
  level,
  variantSeed,
  locale,
  onCompleteGame,
}) => {
  const activePool = useMemo(
    () => (level >= 5 ? CASCADE_ITEMS : CASCADE_ITEMS.slice(0, 4)),
    [level]
  );

  const swapEvery = level >= 5 ? 5 : level >= 3 ? 6 : 8;
  const rngRef = useRef<() => number>(
    createSeededRng(variantSeed * 6151 + level * 997 + 17)
  );

  const buildBinSplit = useCallback(
    (prevLeftKey?: string): { leftIds: string[]; rightIds: string[] } => {
      const half = Math.floor(activePool.length / 2);
      for (let tries = 0; tries < 10; tries++) {
        const shuffled = seededShuffle(
          activePool.map((item) => item.id),
          rngRef.current
        );
        const leftIds = shuffled.slice(0, half);
        const rightIds = shuffled.slice(half);
        const key = [...leftIds].sort().join(',');
        if (!prevLeftKey || key !== prevLeftKey || tries === 9) {
          return { leftIds, rightIds };
        }
      }
      return {
        leftIds: activePool.slice(0, half).map((x) => x.id),
        rightIds: activePool.slice(half).map((x) => x.id),
      };
    },
    [activePool]
  );

  const pickRandomItem = useCallback(
    (avoidSameTwice?: string): CascadeItemDef => {
      const idx = Math.floor(rngRef.current() * activePool.length);
      const picked = activePool[idx] ?? activePool[0]!;
      if (avoidSameTwice && picked.id === avoidSameTwice && rngRef.current() < 0.45) {
        const altIdx = (idx + 1) % activePool.length;
        return activePool[altIdx] ?? picked;
      }
      return picked;
    },
    [activePool]
  );

  const [bins, setBins] = useState<{ leftIds: string[]; rightIds: string[] }>(() =>
    buildBinSplit()
  );
  const [conveyor, setConveyor] = useState<CascadeItemDef[]>(() => {
    const list: CascadeItemDef[] = [];
    for (let i = 0; i < 4; i++) {
      list.push(pickRandomItem(list[i - 1]?.id));
    }
    return list;
  });

  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(1);
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [remainingSec, setRemainingSec] = useState(45);
  const [swapBanner, setSwapBanner] = useState(false);
  const [gateFlash, setGateFlash] = useState<'LEFT_OK' | 'RIGHT_OK' | 'ERR' | null>(null);

  const doneRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const registerTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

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
    return () => {
      window.clearInterval(timer);
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  useEffect(() => {
    if (remainingSec <= 0) {
      const total = Math.max(1, hits + misses);
      onCompleteGame({
        scorePoints: Math.max(95, score),
        accuracyPercent: Math.max(30, Math.round((hits / total) * 100)),
        durationSec: 45,
      });
    }
  }, [remainingSec, hits, misses, score, onCompleteGame]);

  const frontItem = conveyor[0] ?? activePool[0]!;
  const isFever = combo >= 5;

  const handleSort = useCallback(
    (side: 'LEFT' | 'RIGHT') => {
      if (remainingSec <= 0 || doneRef.current) return;
      const belongsLeft = bins.leftIds.includes(frontItem.id);
      const isCorrect = (side === 'LEFT' && belongsLeft) || (side === 'RIGHT' && !belongsLeft);

      if (isCorrect) {
        const nextCombo = Math.min(8, combo + 1);
        const feverActive = nextCombo >= 5;
        playHitChime(nextCombo);
        void triggerLightClinicalHaptic();

        const nextHits = hits + 1;
        setCombo(nextCombo);
        setHits(nextHits);
        setScore((s) => s + 48 + nextCombo * 11 + (feverActive ? 25 : 0));
        setGateFlash(side === 'LEFT' ? 'LEFT_OK' : 'RIGHT_OK');

        if (nextHits > 0 && nextHits % swapEvery === 0) {
          const prevKey = [...bins.leftIds].sort().join(',');
          setBins(buildBinSplit(prevKey));
          setSwapBanner(true);
          registerTimeout(() => setSwapBanner(false), 950);
        }
      } else {
        playMissTone();
        setCombo(1);
        setMisses((m) => m + 1);
        setGateFlash('ERR');
      }

      registerTimeout(() => setGateFlash(null), 160);
      setConveyor((prev) => {
        const tail = prev[prev.length - 1]?.id;
        return [...prev.slice(1), pickRandomItem(tail)];
      });
    },
    [
      remainingSec,
      bins.leftIds,
      frontItem.id,
      combo,
      hits,
      swapEvery,
      buildBinSplit,
      pickRandomItem,
      registerTimeout,
    ]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') handleSort('LEFT');
      if (e.key === 'ArrowRight') handleSort('RIGHT');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSort]);

  const leftDefs = useMemo(
    () => bins.leftIds.map((id) => activePool.find((x) => x.id === id)!).filter(Boolean),
    [bins.leftIds, activePool]
  );
  const rightDefs = useMemo(
    () => bins.rightIds.map((id) => activePool.find((x) => x.id === id)!).filter(Boolean),
    [bins.rightIds, activePool]
  );

  // Render upcoming stack top-to-bottom (oldest at bottom = frontItem)
  const upcomingStack = useMemo(() => [...conveyor.slice(1)].reverse(), [conveyor]);

  return (
    <div className="flex flex-1 flex-col justify-between py-2">
      {/* HUD */}
      <div className="space-y-2">
        <div className="flex items-center justify-between rounded-2xl bg-card px-4 py-2.5 shadow-sm">
          <span className="clinical-metric text-[15px] font-extrabold text-ink">
            ⏱ {remainingSec}s
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-xs font-extrabold transition-transform ${
              isFever
                ? 'scale-105 bg-fuchsia-600 text-white shadow-sm'
                : 'bg-fuchsia-500/15 text-fuchsia-600 dark:text-fuchsia-400'
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            <span>{isFever ? `FEVER x${combo}` : `x${combo}`}</span>
          </span>
          <span className="clinical-metric text-[15px] font-extrabold text-accent">
            {score} XP
          </span>
        </div>

        {swapBanner ? (
          <div className="rounded-2xl border-2 border-amber-500 bg-amber-500/15 px-4 py-2 text-center text-xs font-extrabold text-amber-700 dark:text-amber-300">
            {locale === 'tr'
              ? '⚡ DİKKAT: SEPET HEDEFLERİ YER DEĞİŞTİRDİ!'
              : '⚡ HEADS UP: TARGET BINS SWAPPED!'}
          </div>
        ) : (
          <div className="rounded-2xl border border-hairline bg-card px-4 py-2 text-center text-xs font-extrabold text-muted shadow-sm">
            {locale === 'tr'
              ? `Öndeki nesneyi ait olduğu sepete fırlat · Ayıklanan: ${hits}`
              : `Sort the front item into its matching bin · Sorted: ${hits}`}
          </div>
        )}
      </div>

      {/* Vertical Conveyor Waterfall */}
      <div className="my-auto flex flex-col items-center justify-center space-y-2 py-2">
        <div className="flex flex-col items-center space-y-1.5">
          {upcomingStack.map((item, idx) => {
            const scaleCls =
              idx === 0
                ? 'scale-75 opacity-35'
                : idx === 1
                  ? 'scale-90 opacity-60'
                  : 'scale-95 opacity-80';
            return (
              <div
                key={`${item.id}-${idx}`}
                className={`flex h-10 w-36 items-center justify-center gap-2 rounded-xl border border-hairline bg-card px-3 text-sm font-bold text-ink transition-all ${scaleCls}`}
              >
                <span className="text-lg">{item.icon}</span>
                <span className="text-xs text-muted">{item[locale]}</span>
              </div>
            );
          })}
        </div>

        <ArrowDown className="h-4 w-4 text-muted/60" />

        {/* Active Sorting Gate Card */}
        <div
          className={`app-card flex w-56 flex-col items-center justify-center rounded-3xl border-2 p-5 transition-all ${
            gateFlash === 'LEFT_OK'
              ? '-translate-x-3 border-optimal ring-2 ring-optimal/40'
              : gateFlash === 'RIGHT_OK'
                ? 'translate-x-3 border-optimal ring-2 ring-optimal/40'
                : gateFlash === 'ERR'
                  ? 'border-deviation ring-2 ring-deviation/50'
                  : isFever
                    ? 'border-fuchsia-500 shadow-lg ring-2 ring-fuchsia-500/30'
                    : 'border-accent/40'
          }`}
        >
          <span className="text-[52px] leading-none">{frontItem.icon}</span>
          <span
            className={`mt-2.5 rounded-full border px-3.5 py-0.5 text-[14px] font-extrabold ${frontItem.chipCls}`}
          >
            {frontItem[locale]}
          </span>
        </div>
      </div>

      {/* Left & Right Target Bin Controls */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => handleSort('LEFT')}
          className="flex flex-col items-center justify-center rounded-2xl border-2 border-indigo-500/45 bg-card p-3.5 shadow-md transition-transform active:scale-95"
        >
          <span className="text-[12px] font-extrabold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
            {locale === 'tr' ? '← SOL SEPET' : '← LEFT BIN'}
          </span>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
            {leftDefs.map((d) => (
              <span
                key={d.id}
                className="inline-flex items-center gap-1 rounded-xl border border-hairline bg-surface px-2.5 py-1 text-xs font-extrabold text-ink"
              >
                <span className="text-[17px]">{d.icon}</span>
                <span>{d[locale]}</span>
              </span>
            ))}
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleSort('RIGHT')}
          className="flex flex-col items-center justify-center rounded-2xl border-2 border-fuchsia-500/45 bg-card p-3.5 shadow-md transition-transform active:scale-95"
        >
          <span className="text-[12px] font-extrabold uppercase tracking-wide text-fuchsia-600 dark:text-fuchsia-400">
            {locale === 'tr' ? 'SAĞ SEPET →' : 'RIGHT BIN →'}
          </span>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
            {rightDefs.map((d) => (
              <span
                key={d.id}
                className="inline-flex items-center gap-1 rounded-xl border border-hairline bg-surface px-2.5 py-1 text-xs font-extrabold text-ink"
              >
                <span className="text-[17px]">{d.icon}</span>
                <span>{d[locale]}</span>
              </span>
            ))}
          </div>
        </button>
      </div>
    </div>
  );
};

/* ============================================================================
 * 15. DIGIT SPAN (Şifre Kasası / Sayı Hafızası — Wechsler Working Memory)
 * ========================================================================== */
type VaultRule = 'FORWARD' | 'REVERSE' | 'ASCENDING';

export const DigitSpanGame: React.FC<ActiveGameProps> = ({
  level,
  variantSeed,
  locale,
  onCompleteGame,
}) => {
  const totalWaves = 5;
  const [wave, setWave] = useState(1);
  const [span, setSpan] = useState(() => Math.min(7, 4 + Math.floor((level - 1) / 2)));
  const [rawDigits, setRawDigits] = useState<number[]>([]);
  const [entered, setEntered] = useState<number[]>([]);
  const [phase, setPhase] = useState<'FLASH' | 'KEYPAD' | 'FEEDBACK'>('FLASH');
  const [waveStrikes, setWaveStrikes] = useState(0);
  const [wrongDigit, setWrongDigit] = useState<number | null>(null);
  const [lastWaveWon, setLastWaveWon] = useState(true);

  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(1);
  const [correctKeyPresses, setCorrectKeyPresses] = useState(0);
  const [wrongKeyPresses, setWrongKeyPresses] = useState(0);

  const startMsRef = useRef<number>(Date.now());
  const doneRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const registerTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const activeRule: VaultRule = useMemo(() => {
    if (wave === 1 && level <= 2) return 'FORWARD';
    const modes: readonly VaultRule[] = ['FORWARD', 'REVERSE', 'ASCENDING'];
    return modes[(wave + variantSeed + level) % modes.length]!;
  }, [wave, variantSeed, level]);

  // Generate fresh distinct security digits for each wave
  useEffect(() => {
    const rng = createSeededRng(
      variantSeed * 4099 + level * 8191 + wave * 131071 + span * 53
    );
    const pool = seededShuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], rng);
    const digits = pool.slice(0, Math.max(4, Math.min(8, span)));
    setRawDigits(digits);
    setEntered([]);
    setWaveStrikes(0);
    setWrongDigit(null);
    setPhase('FLASH');

    const flashMs = 1600 + Math.max(0, digits.length - 5) * 180;
    const t = window.setTimeout(() => {
      setPhase('KEYPAD');
    }, flashMs);
    timersRef.current.push(t);
    return () => window.clearTimeout(t);
  }, [wave, span, variantSeed, level]);

  const expectedDigits = useMemo(() => {
    if (activeRule === 'REVERSE') {
      return [...rawDigits].reverse();
    }
    if (activeRule === 'ASCENDING') {
      return [...rawDigits].sort((a, b) => a - b);
    }
    return rawDigits;
  }, [rawDigits, activeRule]);

  const ruleMeta = useMemo(() => {
    if (activeRule === 'REVERSE') {
      return {
        badgeCls: 'border-amber-500 bg-amber-500/14 text-amber-700 dark:text-amber-300',
        title:
          locale === 'tr'
            ? '🔄 TERS SIRA: Sondan Başa Doğru Tuşla!'
            : '🔄 REVERSE: Enter Digits Last → First!',
      };
    }
    if (activeRule === 'ASCENDING') {
      return {
        badgeCls:
          'border-purple-500 bg-purple-500/14 text-purple-700 dark:text-purple-300',
        title:
          locale === 'tr'
            ? '📈 SIRALA: Küçükten Büyüğe Doğru Tuşla!'
            : '📈 ASCENDING: Sort Smallest → Largest!',
      };
    }
    return {
      badgeCls: 'border-accent bg-accentSoft text-accent',
      title:
        locale === 'tr'
          ? '➡️ DÜZ SIRA: Gördüğün Sırayla Tuşla!'
          : '➡️ FORWARD: Enter in Exact Same Order!',
    };
  }, [activeRule, locale]);

  const finishOrAdvance = (wonWave: boolean, updatedScore: number, okKeys: number, badKeys: number) => {
    setLastWaveWon(wonWave);
    setPhase('FEEDBACK');

    registerTimeout(() => {
      if (wave >= totalWaves && !doneRef.current) {
        doneRef.current = true;
        const totalTries = Math.max(1, okKeys + badKeys);
        const acc = Math.round((okKeys / totalTries) * 100);
        onCompleteGame({
          scorePoints: Math.max(100, updatedScore),
          accuracyPercent: Math.max(30, Math.min(100, acc)),
          durationSec: Math.max(12, Math.round((Date.now() - startMsRef.current) / 1000)),
        });
      } else {
        setSpan((s) => (wonWave ? Math.min(8, s + 1) : Math.max(4, s - 1)));
        setWave((w) => w + 1);
      }
    }, wonWave ? 620 : 880);
  };

  const handleDigitPress = (digit: number) => {
    if (phase !== 'KEYPAD' || doneRef.current) return;
    const slotIdx = entered.length;
    const target = expectedDigits[slotIdx];

    if (digit === target) {
      const nextCombo = Math.min(8, combo + 1);
      playHitChime(nextCombo);
      void triggerLightClinicalHaptic();

      const nextEntered = [...entered, digit];
      const nextOk = correctKeyPresses + 1;
      const gain = 45 + nextCombo * 10;
      const nextScore = score + gain;

      setCombo(nextCombo);
      setEntered(nextEntered);
      setCorrectKeyPresses(nextOk);
      setWrongDigit(null);

      if (nextEntered.length >= expectedDigits.length) {
        const vaultBonus = waveStrikes === 0 ? 135 : 70;
        const finalWaveScore = nextScore + vaultBonus;
        setScore(finalWaveScore);
        finishOrAdvance(true, finalWaveScore, nextOk, wrongKeyPresses);
      } else {
        setScore(nextScore);
      }
    } else {
      playMissTone();
      const nextBad = wrongKeyPresses + 1;
      setCombo(1);
      setWrongKeyPresses(nextBad);
      setWrongDigit(digit);
      registerTimeout(() => setWrongDigit(null), 260);

      if (waveStrikes >= 1) {
        finishOrAdvance(false, score + 25, correctKeyPresses, nextBad);
      } else {
        setWaveStrikes(1);
      }
    }
  };

  const keypadLayout = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0] as const;

  return (
    <div className="flex flex-1 flex-col justify-between py-2">
      {/* HUD */}
      <div className="space-y-2">
        <div className="flex items-center justify-between rounded-2xl bg-card px-4 py-2.5 shadow-sm">
          <span className="clinical-metric text-[14px] font-extrabold text-ink">
            {locale === 'tr' ? `Tur ${wave} / ${totalWaves}` : `Wave ${wave} / ${totalWaves}`}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-purple-500/15 px-3 py-0.5 text-xs font-extrabold text-purple-600 dark:text-purple-300">
            <Sparkles className="h-3.5 w-3.5" />
            <span>
              {rawDigits.length} {locale === 'tr' ? 'Hane' : 'Digits'} · x{combo}
            </span>
          </span>
          <span className="clinical-metric text-[15px] font-extrabold text-accent">
            {score} XP
          </span>
        </div>

        <div
          className={`rounded-2xl border-2 px-4 py-2.5 text-center text-[13.5px] font-extrabold ${ruleMeta.badgeCls}`}
        >
          {ruleMeta.title}
        </div>
      </div>

      {/* Security Vault Code Display */}
      <div className="app-card my-auto space-y-3 p-4 text-center">
        <div className="flex items-center justify-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-muted">
          {phase === 'FLASH' ? (
            <>
              <Lock className="h-3.5 w-3.5 text-purple-500" />
              <span>
                {locale === 'tr' ? 'ŞİFREYİ AKLINDA TUT (1.6sn)' : 'MEMORIZE VAULT CODE (1.6s)'}
              </span>
            </>
          ) : phase === 'KEYPAD' ? (
            <>
              <Lock className="h-3.5 w-3.5 text-accent" />
              <span>
                {waveStrikes > 0
                  ? locale === 'tr'
                    ? '⚠️ Dikkat: Son 1 Deneme Hakkı!'
                    : '⚠️ Careful: 1 Retry Remaining!'
                  : locale === 'tr'
                    ? 'ŞİFREYİ TUŞLA'
                    : 'KEY IN SECURITY CODE'}
              </span>
            </>
          ) : lastWaveWon ? (
            <>
              <Unlock className="h-4 w-4 text-optimal" />
              <span className="text-optimal">
                {locale === 'tr' ? 'KASA AÇILDI!' : 'VAULT UNLOCKED!'}
              </span>
            </>
          ) : (
            <span className="text-deviation">
              {locale === 'tr' ? 'DOĞRU KASA DİZİLİMİ:' : 'EXPECTED VAULT SEQUENCE:'}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {(phase === 'FLASH' ? rawDigits : expectedDigits).map((d, idx) => {
            const isRevealed =
              phase === 'FLASH' || phase === 'FEEDBACK' || idx < entered.length;
            const isCurrentCursor = phase === 'KEYPAD' && idx === entered.length;

            return (
              <div
                key={idx}
                className={`clinical-metric flex h-12 min-w-[38px] items-center justify-center rounded-xl border-2 px-2 text-[22px] font-extrabold transition-all ${
                  phase === 'FLASH'
                    ? 'border-purple-500 bg-purple-500/12 text-ink shadow-sm'
                    : phase === 'FEEDBACK'
                      ? lastWaveWon
                        ? 'border-optimal bg-optimal text-white'
                        : 'border-amber-500 bg-amber-500/15 text-ink'
                      : idx < entered.length
                        ? 'border-optimal bg-optimal text-white'
                        : isCurrentCursor
                          ? 'border-accent bg-accentSoft text-accent'
                          : 'border-hairline bg-surface text-muted'
                }`}
              >
                {isRevealed ? d : '•'}
              </div>
            );
          })}
        </div>
      </div>

      {/* Sleek Numeric Keypad (0-9) */}
      <div className="mx-auto w-full max-w-[330px] space-y-2">
        <div className="grid grid-cols-3 gap-2">
          {keypadLayout.slice(0, 9).map((digit) => {
            const isErr = wrongDigit === digit;
            return (
              <button
                key={digit}
                type="button"
                disabled={phase !== 'KEYPAD'}
                onClick={() => handleDigitPress(digit)}
                className={`clinical-metric rounded-2xl border-2 py-3 text-[21px] font-extrabold transition-all active:scale-95 ${
                  isErr
                    ? 'border-deviation bg-deviation text-white'
                    : phase === 'KEYPAD'
                      ? 'border-hairline bg-card text-ink shadow-sm hover:border-accent'
                      : 'border-hairline bg-surface/60 text-muted opacity-55'
                }`}
              >
                {digit}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="flex items-center justify-center rounded-2xl border border-hairline bg-surface px-2 text-[11px] font-extrabold text-muted">
            {entered.length} / {expectedDigits.length}
          </div>
          <button
            type="button"
            disabled={phase !== 'KEYPAD'}
            onClick={() => handleDigitPress(0)}
            className={`clinical-metric rounded-2xl border-2 py-3 text-[21px] font-extrabold transition-all active:scale-95 ${
              wrongDigit === 0
                ? 'border-deviation bg-deviation text-white'
                : phase === 'KEYPAD'
                  ? 'border-hairline bg-card text-ink shadow-sm hover:border-accent'
                  : 'border-hairline bg-surface/60 text-muted opacity-55'
            }`}
          >
            0
          </button>
          <div className="flex items-center justify-center rounded-2xl border border-hairline bg-surface px-2 text-[11px] font-extrabold text-accent">
            {activeRule === 'FORWARD'
              ? '1→N'
              : activeRule === 'REVERSE'
                ? 'N→1'
                : '0→9'}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 16. PERIPHERAL RADAR (Çevresel Radar — UFOV Divided Attention)
 * ========================================================================== */
type CenterSymbolId = 'STAR' | 'DIAMOND';

const RADAR_SECTORS = [
  { idx: 0, deg: -90, tr: 'K', en: 'N' },
  { idx: 1, deg: -45, tr: 'KD', en: 'NE' },
  { idx: 2, deg: 0, tr: 'D', en: 'E' },
  { idx: 3, deg: 45, tr: 'GD', en: 'SE' },
  { idx: 4, deg: 90, tr: 'G', en: 'S' },
  { idx: 5, deg: 135, tr: 'GB', en: 'SW' },
  { idx: 6, deg: 180, tr: 'B', en: 'W' },
  { idx: 7, deg: -135, tr: 'KB', en: 'NW' },
] as const;

export const PeripheralRadarGame: React.FC<ActiveGameProps> = ({
  level,
  variantSeed,
  locale,
  onCompleteGame,
}) => {
  const totalSweeps = 8;
  const [sweep, setSweep] = useState(1);
  const [phase, setPhase] = useState<
    'FIXATE' | 'FLASH' | 'MASK' | 'ASK_SECTOR' | 'ASK_SYMBOL' | 'FEEDBACK'
  >('FIXATE');

  const [targetSector, setTargetSector] = useState(0);
  const [targetSymbol, setTargetSymbol] = useState<CenterSymbolId>('STAR');
  const [clutterSectors, setClutterSectors] = useState<Set<number>>(() => new Set());
  const [pickedSector, setPickedSector] = useState<number | null>(null);
  const [pickedSymbol, setPickedSymbol] = useState<CenterSymbolId | null>(null);

  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(1);
  const [correctTaps, setCorrectTaps] = useState(0);

  const startMsRef = useRef<number>(Date.now());
  const doneRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const registerTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  // Launch each UFOV sweep: FIXATE (620ms) -> FLASH (350ms scaled) -> MASK (160ms) -> ASK_SECTOR
  useEffect(() => {
    const rng = createSeededRng(variantSeed * 9157 + level * 4219 + sweep * 65537);
    const sec = Math.floor(rng() * 8);
    const sym: CenterSymbolId = rng() < 0.5 ? 'STAR' : 'DIAMOND';

    const useClutter = level >= 3 && (sweep + variantSeed) % 2 === 0;
    const decoys = new Set<number>();
    if (useClutter) {
      const others = seededShuffle(
        [0, 1, 2, 3, 4, 5, 6, 7].filter((i) => i !== sec),
        rng
      );
      const clutterCount = level >= 6 ? 3 : 2;
      others.slice(0, clutterCount).forEach((d) => decoys.add(d));
    }

    setTargetSector(sec);
    setTargetSymbol(sym);
    setClutterSectors(decoys);
    setPickedSector(null);
    setPickedSymbol(null);
    setPhase('FIXATE');

    const flashDurationMs = Math.max(240, 350 - Math.max(0, level - 2) * 18);
    const t1 = window.setTimeout(() => setPhase('FLASH'), 620);
    const t2 = window.setTimeout(() => setPhase('MASK'), 620 + flashDurationMs);
    const t3 = window.setTimeout(
      () => setPhase('ASK_SECTOR'),
      620 + flashDurationMs + 160
    );
    timersRef.current.push(t1, t2, t3);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [sweep, level, variantSeed]);

  const handleSectorTap = (sectorIdx: number) => {
    if (phase !== 'ASK_SECTOR' || doneRef.current) return;
    void triggerLightClinicalHaptic();
    setPickedSector(sectorIdx);

    if (sectorIdx === targetSector) {
      playHitChime(combo);
      setCorrectTaps((c) => c + 1);
      setScore((s) => s + 50);
    } else {
      playMissTone();
    }

    registerTimeout(() => {
      setPhase('ASK_SYMBOL');
    }, 210);
  };

  const handleSymbolTap = (sym: CenterSymbolId) => {
    if (phase !== 'ASK_SYMBOL' || doneRef.current) return;
    void triggerLightClinicalHaptic();
    setPickedSymbol(sym);

    const sectorOk = pickedSector === targetSector;
    const symbolOk = sym === targetSymbol;
    const nextCorrectTaps = correctTaps + (symbolOk ? 1 : 0);
    setCorrectTaps(nextCorrectTaps);

    let nextScore = score;
    if (sectorOk && symbolOk) {
      const nextCombo = Math.min(8, combo + 1);
      playHitChime(nextCombo + 1);
      setCombo(nextCombo);
      nextScore += 70 + nextCombo * 14;
    } else if (symbolOk) {
      playHitChime(1);
      setCombo(1);
      nextScore += 40;
    } else {
      playMissTone();
      setCombo(1);
    }
    setScore(nextScore);
    setPhase('FEEDBACK');

    registerTimeout(() => {
      if (sweep >= totalSweeps && !doneRef.current) {
        doneRef.current = true;
        const totalDecisions = totalSweeps * 2;
        const acc = Math.round((nextCorrectTaps / totalDecisions) * 100);
        onCompleteGame({
          scorePoints: Math.max(95, nextScore),
          accuracyPercent: Math.max(30, Math.min(100, acc)),
          durationSec: Math.max(15, Math.round((Date.now() - startMsRef.current) / 1000)),
        });
      } else {
        setSweep((s) => s + 1);
      }
    }, 460);
  };

  return (
    <div className="flex flex-1 flex-col justify-between py-2">
      {/* HUD */}
      <div className="space-y-2">
        <div className="flex items-center justify-between rounded-2xl bg-card px-4 py-2.5 shadow-sm">
          <span className="clinical-metric text-[14px] font-extrabold text-ink">
            {locale === 'tr'
              ? `Tarama ${sweep} / ${totalSweeps}`
              : `Sweep ${sweep} / ${totalSweeps}`}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-3 py-0.5 text-xs font-extrabold text-sky-600 dark:text-sky-400">
            <Radar className="h-3.5 w-3.5" />
            <span>UFOV x{combo}</span>
          </span>
          <span className="clinical-metric text-[15px] font-extrabold text-accent">
            {score} XP
          </span>
        </div>

        <div className="rounded-2xl border-2 border-sky-500/40 bg-sky-500/10 px-4 py-2.5 text-center text-[14px] font-extrabold text-ink">
          {phase === 'FIXATE' || phase === 'FLASH' || phase === 'MASK'
            ? locale === 'tr'
              ? '👁️ Gözünü Merkezde Tut — İki Noktayı Aynı Anda Algıla!'
              : '👁️ Fixate on Center — Catch Both Flashes at Once!'
            : phase === 'ASK_SECTOR'
              ? locale === 'tr'
                ? '1/2 · Hangi Dış Radar Bölgesi Parladı? Dokun!'
                : '1/2 · Which Outer Radar Sector Flashed? Tap It!'
              : phase === 'ASK_SYMBOL'
                ? locale === 'tr'
                  ? '2/2 · Merkezde Hangi Sembol Vardı?'
                  : '2/2 · Which Symbol Flashed in the Center?'
                : pickedSector === targetSector && pickedSymbol === targetSymbol
                  ? locale === 'tr'
                    ? '✨ Çift Odak Kilitlendi!'
                    : '✨ Dual Focus Locked!'
                  : locale === 'tr'
                    ? 'Sonraki Uydu Taraması Hazırlanıyor...'
                    : 'Next Satellite Sweep Calibrating...'}
        </div>
      </div>

      {/* Circular 8-Sector UFOV Radar Arena */}
      <div className="relative mx-auto my-auto h-[276px] w-[276px] rounded-full border-2 border-sky-500/30 bg-card shadow-card">
        {/* Inner Range Rings */}
        <div className="pointer-events-none absolute inset-[42px] rounded-full border border-dashed border-hairline" />
        <div className="pointer-events-none absolute inset-[88px] rounded-full border border-hairline" />

        {/* Center Reticle */}
        <div
          className={`absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-2xl border-2 text-[30px] font-extrabold transition-all ${
            phase === 'FLASH'
              ? 'scale-105 border-sky-500 bg-sky-500 text-white shadow-lg'
              : phase === 'FEEDBACK'
                ? pickedSymbol === targetSymbol
                  ? 'border-optimal bg-optimal text-white'
                  : 'border-amber-500 bg-amber-500/20 text-ink'
                : 'border-hairline bg-surface text-ink'
          }`}
        >
          {phase === 'FIXATE' && <span className="text-[24px] text-sky-500">+</span>}
          {phase === 'FLASH' && (
            <span>{targetSymbol === 'STAR' ? '★' : '◆'}</span>
          )}
          {phase === 'MASK' && <span className="text-[20px] text-muted">◌</span>}
          {(phase === 'ASK_SECTOR' || phase === 'ASK_SYMBOL') && (
            <span className="text-[20px] font-black text-accent">?</span>
          )}
          {phase === 'FEEDBACK' && (
            <span>{targetSymbol === 'STAR' ? '★' : '◆'}</span>
          )}
        </div>

        {/* 8 Outer Peripheral Sector Nodes */}
        {RADAR_SECTORS.map((sec) => {
          const rad = (sec.deg * Math.PI) / 180;
          const radiusPx = 104;
          const x = Math.cos(rad) * radiusPx;
          const y = Math.sin(rad) * radiusPx;

          const isFlashingTarget = phase === 'FLASH' && sec.idx === targetSector;
          const isClutter = phase === 'FLASH' && clutterSectors.has(sec.idx);
          const isInteractive = phase === 'ASK_SECTOR';
          const showResult = phase === 'ASK_SYMBOL' || phase === 'FEEDBACK';
          const isPicked = pickedSector === sec.idx;
          const isTrue = sec.idx === targetSector;

          let nodeCls = 'border-hairline bg-surface text-muted';
          if (isFlashingTarget) {
            nodeCls =
              'scale-115 border-emerald-400 bg-emerald-500 text-white shadow-lg ring-4 ring-emerald-400/40';
          } else if (isClutter) {
            nodeCls = 'border-hairline bg-muted/20 text-muted/60';
          } else if (isInteractive) {
            nodeCls =
              'border-sky-500/60 bg-card text-ink shadow-sm hover:border-sky-500 active:scale-90';
          } else if (showResult && isTrue) {
            nodeCls = 'border-optimal bg-optimal text-white shadow-sm';
          } else if (showResult && isPicked && !isTrue) {
            nodeCls = 'border-deviation bg-deviation text-white';
          }

          return (
            <button
              key={sec.idx}
              type="button"
              disabled={!isInteractive}
              onClick={() => handleSectorTap(sec.idx)}
              style={{
                left: `calc(50% + ${x}px)`,
                top: `calc(50% + ${y}px)`,
              }}
              className={`clinical-metric absolute flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-xs font-extrabold transition-all ${nodeCls}`}
            >
              {isFlashingTarget ? (
                <span className="text-[18px]">✦</span>
              ) : isClutter ? (
                <span className="text-[14px]">·</span>
              ) : phase === 'MASK' ? (
                <span>◌</span>
              ) : (
                <span>{sec[locale]}</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Bottom Step 2 Center Symbol Selector */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          disabled={phase !== 'ASK_SYMBOL'}
          onClick={() => handleSymbolTap('STAR')}
          className={`flex items-center justify-center gap-2 rounded-2xl border-2 py-3.5 text-[16px] font-extrabold transition-all active:scale-95 ${
            phase === 'ASK_SYMBOL'
              ? 'border-sky-500 bg-sky-600 text-white shadow-md'
              : 'border-hairline bg-card text-muted opacity-55'
          }`}
        >
          <span className="text-[22px]">★</span>
          <span>{locale === 'tr' ? 'Yıldız' : 'Star'}</span>
        </button>

        <button
          type="button"
          disabled={phase !== 'ASK_SYMBOL'}
          onClick={() => handleSymbolTap('DIAMOND')}
          className={`flex items-center justify-center gap-2 rounded-2xl border-2 py-3.5 text-[16px] font-extrabold transition-all active:scale-95 ${
            phase === 'ASK_SYMBOL'
              ? 'border-indigo-500 bg-indigo-600 text-white shadow-md'
              : 'border-hairline bg-card text-muted opacity-55'
          }`}
        >
          <span className="text-[22px]">◆</span>
          <span>{locale === 'tr' ? 'Elmas' : 'Diamond'}</span>
        </button>
      </div>
    </div>
  );
};
