import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Flame, ShieldAlert, Star, X } from 'lucide-react';
import { triggerLightClinicalHaptic } from '../services/hapticsService';
import { playHitChime, playMissTone } from '../services/soundService';
import type { ActiveGameProps } from './BoardMemoryGames';

/* ============================================================================
 * 5. STROOP CLASH (Ink Color Pick + Yes/No Card Duel Mutator)
 * ========================================================================== */
const STROOP_PALETTE = [
  { id: 'RED', tr: 'KIRMIZI', en: 'RED', hex: '#E11D48', btnCls: 'bg-rose-600 text-white' },
  { id: 'BLUE', tr: 'MAVİ', en: 'BLUE', hex: '#2563EB', btnCls: 'bg-blue-600 text-white' },
  { id: 'GREEN', tr: 'YEŞİL', en: 'GREEN', hex: '#059669', btnCls: 'bg-emerald-600 text-white' },
  { id: 'AMBER', tr: 'SARI', en: 'YELLOW', hex: '#D97706', btnCls: 'bg-amber-500 text-white' },
] as const;

export const StroopClashGame: React.FC<ActiveGameProps> = ({
  level,
  variantSeed,
  locale,
  onCompleteGame,
}) => {
  const isDuelMode = (level + variantSeed) % 2 === 1;
  const [wordIdx, setWordIdx] = useState(0);
  const [inkIdx, setInkIdx] = useState(1);
  const [duelMeaningIdx, setDuelMeaningIdx] = useState(1);
  const [askMeaningInstead, setAskMeaningInstead] = useState(false);

  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(1);
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [remainingSec, setRemainingSec] = useState(45);
  const [flash, setFlash] = useState<'OK' | 'ERR' | null>(null);
  const doneRef = useRef(false);

  const rollNext = useCallback(() => {
    const w = Math.floor(Math.random() * 4);
    let ink = Math.floor(Math.random() * 4);
    if (Math.random() < 0.72 && ink === w) {
      ink = (w + 1 + Math.floor(Math.random() * 3)) % 4;
    }
    const duelMatch = Math.random() < 0.5;
    const dm = duelMatch ? ink : (ink + 1 + Math.floor(Math.random() * 3)) % 4;
    setWordIdx(w);
    setInkIdx(ink);
    setDuelMeaningIdx(dm);
    setAskMeaningInstead(level >= 4 && !isDuelMode && Math.random() < 0.35);
  }, [level, isDuelMode]);

  useEffect(() => {
    rollNext();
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
  }, [rollNext]);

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

  const registerAnswer = (ok: boolean) => {
    if (remainingSec <= 0) return;
    if (ok) {
      playHitChime(combo);
      void triggerLightClinicalHaptic();
      const nextC = Math.min(8, combo + 1);
      setCombo(nextC);
      setHits((h) => h + 1);
      setScore((s) => s + 65 + nextC * 12);
      setFlash('OK');
    } else {
      playMissTone();
      setCombo(1);
      setMisses((m) => m + 1);
      setFlash('ERR');
    }
    window.setTimeout(() => setFlash(null), 180);
    rollNext();
  };

  const wordObj = STROOP_PALETTE[wordIdx]!;
  const inkObj = STROOP_PALETTE[inkIdx]!;
  const duelObj = STROOP_PALETTE[duelMeaningIdx]!;

  return (
    <div className="flex flex-1 flex-col justify-between py-2">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between rounded-2xl bg-card px-4 py-2.5 shadow-sm">
          <span className="clinical-metric text-[15px] font-extrabold text-ink">
            ⏱ {remainingSec}s
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-3 py-0.5 text-xs font-extrabold text-rose-600">
            <Flame className="h-3.5 w-3.5" />
            <span>x{combo}</span>
          </span>
          <span className="clinical-metric text-[15px] font-extrabold text-accent">
            {score} XP
          </span>
        </div>

        <div
          className={`rounded-2xl border-2 px-4 py-3 text-center font-extrabold shadow-sm ${
            askMeaningInstead
              ? 'border-amber-500 bg-amber-500/12 text-amber-700 dark:text-amber-300'
              : 'border-accent bg-accentSoft text-accent'
          }`}
        >
          {isDuelMode
            ? locale === 'tr'
              ? '⚡ Üstteki ANLAM ile Alttaki YAZI RENGİ Eşleşiyor mu?'
              : '⚡ Does Top MEANING Match Bottom INK COLOR?'
            : askMeaningInstead
              ? locale === 'tr'
                ? '🔄 DİKKAT: Kelimenin NE YAZDIĞINI (Anlamını) Seç!'
                : '🔄 SWITCH: Tap What the Word SAYS (Meaning)!'
              : locale === 'tr'
                ? '🎨 Yazıyı Okuma — YAZILDIĞI RENGİ Seç!'
                : '🎨 Ignore Text — Tap the INK COLOR!'}
        </div>
      </div>

      {/* Center Stimulus Stage */}
      <div className="my-auto space-y-3">
        {isDuelMode ? (
          <>
            <div className="app-card mx-auto max-w-xs p-5 text-center">
              <div className="text-xs font-bold text-muted">
                {locale === 'tr' ? 'ANLAM' : 'MEANING'}
              </div>
              <div className="mt-1 text-[32px] font-extrabold tracking-tight text-ink">
                {duelObj[locale]}
              </div>
            </div>
            <div className="app-card mx-auto max-w-xs p-5 text-center">
              <div className="text-xs font-bold text-muted">
                {locale === 'tr' ? 'YAZI RENGİ' : 'INK COLOR'}
              </div>
              <div
                className="mt-1 text-[34px] font-extrabold tracking-tight"
                style={{ color: inkObj.hex }}
              >
                {wordObj[locale]}
              </div>
            </div>
          </>
        ) : (
          <div
            className={`app-card mx-auto flex h-44 max-w-xs items-center justify-center p-6 transition-transform ${
              flash === 'OK' ? 'scale-105 ring-2 ring-optimal' : flash === 'ERR' ? 'ring-2 ring-deviation' : ''
            }`}
          >
            <span
              className="text-[40px] font-extrabold tracking-tight"
              style={{ color: inkObj.hex }}
            >
              {wordObj[locale]}
            </span>
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      {isDuelMode ? (
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => registerAnswer(duelMeaningIdx !== inkIdx)}
            className="flex items-center justify-center gap-2 rounded-2xl bg-rose-600 py-4 text-[17px] font-extrabold text-white shadow-md active:scale-95"
          >
            <X className="h-5 w-5" />
            <span>{locale === 'tr' ? 'HAYIR' : 'NO'}</span>
          </button>
          <button
            type="button"
            onClick={() => registerAnswer(duelMeaningIdx === inkIdx)}
            className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-4 text-[17px] font-extrabold text-white shadow-md active:scale-95"
          >
            <Check className="h-5 w-5" />
            <span>{locale === 'tr' ? 'EVET' : 'YES'}</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5">
          {STROOP_PALETTE.map((col, idx) => (
            <button
              key={col.id}
              type="button"
              onClick={() =>
                registerAnswer(askMeaningInstead ? idx === wordIdx : idx === inkIdx)
              }
              className={`rounded-2xl py-4 text-[16px] font-extrabold shadow-md transition-transform active:scale-95 ${col.btnCls}`}
            >
              {col[locale]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 6. FLANKER SWARM (Directional Arrow Filter + Opposite Mutator)
 * ========================================================================== */
type DirKey = 'LEFT' | 'UP' | 'DOWN' | 'RIGHT';
const DIR_ARROWS: Record<DirKey, string> = {
  LEFT: '←',
  UP: '↑',
  DOWN: '↓',
  RIGHT: '→',
};
const DIR_LIST: readonly DirKey[] = ['LEFT', 'UP', 'DOWN', 'RIGHT'];
const OPPOSITE_DIR: Record<DirKey, DirKey> = {
  LEFT: 'RIGHT',
  RIGHT: 'LEFT',
  UP: 'DOWN',
  DOWN: 'UP',
};

export const FlankerSwarmGame: React.FC<ActiveGameProps> = ({
  level,
  variantSeed,
  locale,
  onCompleteGame,
}) => {
  const [centerDir, setCenterDir] = useState<DirKey>('RIGHT');
  const [flankDir, setFlankDir] = useState<DirKey>('LEFT');
  const [crossLayout, setCrossLayout] = useState(false);
  const [oppositeRule, setOppositeRule] = useState(false);

  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(1);
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [remainingSec, setRemainingSec] = useState(45);
  const doneRef = useRef(false);

  const nextTrial = useCallback(() => {
    const c = DIR_LIST[Math.floor(Math.random() * 4)]!;
    const f =
      Math.random() < 0.75
        ? DIR_LIST.filter((d) => d !== c)[Math.floor(Math.random() * 3)]!
        : c;
    setCenterDir(c);
    setFlankDir(f);
    setCrossLayout((variantSeed + Math.floor(Math.random() * 10)) % 2 === 0);
    setOppositeRule(level >= 4 && Math.random() < 0.3);
  }, [level, variantSeed]);

  useEffect(() => {
    nextTrial();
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
  }, [nextTrial]);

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

  const handlePick = (picked: DirKey) => {
    if (remainingSec <= 0) return;
    const expected = oppositeRule ? OPPOSITE_DIR[centerDir] : centerDir;
    if (picked === expected) {
      playHitChime(combo);
      void triggerLightClinicalHaptic();
      const nextC = Math.min(8, combo + 1);
      setCombo(nextC);
      setHits((h) => h + 1);
      setScore((s) => s + 60 + nextC * 12);
    } else {
      playMissTone();
      setCombo(1);
      setMisses((m) => m + 1);
    }
    nextTrial();
  };

  return (
    <div className="flex flex-1 flex-col justify-between py-2">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between rounded-2xl bg-card px-4 py-2.5 shadow-sm">
          <span className="clinical-metric text-[15px] font-extrabold text-ink">
            ⏱ {remainingSec}s
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-3 py-0.5 text-xs font-extrabold text-violet-600">
            <Flame className="h-3.5 w-3.5" />
            <span>x{combo}</span>
          </span>
          <span className="clinical-metric text-[15px] font-extrabold text-accent">
            {score} XP
          </span>
        </div>

        <div
          className={`rounded-2xl border-2 px-4 py-3 text-center text-[14.5px] font-extrabold ${
            oppositeRule
              ? 'border-rose-500 bg-rose-500/12 text-rose-600'
              : 'border-accent bg-accentSoft text-accent'
          }`}
        >
          {oppositeRule
            ? locale === 'tr'
              ? '🔄 KIRMIZI MOD: Ortadaki Okun TAM TERSİ Yönü Seç!'
              : '🔄 RED MODE: Tap the OPPOSITE of the Center Arrow!'
            : locale === 'tr'
              ? '🎯 Sadece ORTADAKİ KUTULU OKUN Yönünü Seç!'
              : '🎯 Tap ONLY the Boxed CENTER Arrow Direction!'}
        </div>
      </div>

      {/* Swarm Display */}
      <div className="app-card mx-auto my-auto flex h-56 w-full max-w-xs items-center justify-center p-6">
        {crossLayout ? (
          <div className="grid grid-cols-3 items-center justify-items-center gap-3 text-[34px] font-extrabold">
            <span />
            <span className="text-muted/65">{DIR_ARROWS[flankDir]}</span>
            <span />
            <span className="text-muted/65">{DIR_ARROWS[flankDir]}</span>
            <span
              className={`flex h-16 w-16 items-center justify-center rounded-2xl text-[38px] text-white shadow-md ${
                oppositeRule ? 'bg-rose-600' : 'bg-accent'
              }`}
            >
              {DIR_ARROWS[centerDir]}
            </span>
            <span className="text-muted/65">{DIR_ARROWS[flankDir]}</span>
            <span />
            <span className="text-muted/65">{DIR_ARROWS[flankDir]}</span>
            <span />
          </div>
        ) : (
          <div className="flex items-center gap-3 text-[34px] font-extrabold">
            <span className="text-muted/65">{DIR_ARROWS[flankDir]}</span>
            <span className="text-muted/65">{DIR_ARROWS[flankDir]}</span>
            <span
              className={`flex h-16 w-16 items-center justify-center rounded-2xl text-[38px] text-white shadow-md ${
                oppositeRule ? 'bg-rose-600' : 'bg-accent'
              }`}
            >
              {DIR_ARROWS[centerDir]}
            </span>
            <span className="text-muted/65">{DIR_ARROWS[flankDir]}</span>
            <span className="text-muted/65">{DIR_ARROWS[flankDir]}</span>
          </div>
        )}
      </div>

      {/* 4 Ergonomic Direction Pads */}
      <div className="grid grid-cols-4 gap-2.5">
        {DIR_LIST.map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => handlePick(d)}
            className="clinical-metric flex h-20 items-center justify-center rounded-2xl border-2 border-accent bg-card text-[32px] font-extrabold text-accent shadow-card active:scale-95 active:bg-accent active:text-white"
          >
            {DIR_ARROWS[d]}
          </button>
        ))}
      </div>
    </div>
  );
};

/* ============================================================================
 * 7. ODD ONE OUT (Infinite Visual Anomaly Search)
 * ========================================================================== */
const ANOMALY_PAIRS: ReadonlyArray<[string, string]> = [
  ['O', 'Q'],
  ['8', 'B'],
  ['M', 'N'],
  ['6', '9'],
  ['●', '◆'],
  ['▲', '▼'],
  ['◢', '◣'],
  ['★', '✦'],
  ['E', 'F'],
  ['C', 'G'],
  ['5', 'S'],
  ['⬢', '⬟'],
];

export const OddOneOutGame: React.FC<ActiveGameProps> = ({
  level,
  locale,
  onCompleteGame,
}) => {
  const [roundNum, setRoundNum] = useState(0);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(1);
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [remainingSec, setRemainingSec] = useState(45);
  const doneRef = useRef(false);

  const boardSpec = useMemo(() => {
    const dim = level + Math.floor(roundNum / 4) >= 5 ? 5 : level >= 2 || roundNum >= 2 ? 4 : 3;
    const total = dim * dim;
    const pair = ANOMALY_PAIRS[(roundNum * 3 + level) % ANOMALY_PAIRS.length]!;
    const flip = roundNum % 2 === 1;
    const common = flip ? pair[1] : pair[0];
    const odd = flip ? pair[0] : pair[1];
    const oddIdx = Math.floor(Math.random() * total);
    return { dim, total, common, odd, oddIdx };
  }, [level, roundNum]);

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
        accuracyPercent: Math.max(35, Math.round((hits / total) * 100)),
        durationSec: 45,
      });
    }
  }, [remainingSec, hits, misses, score, onCompleteGame]);

  const handleTap = (idx: number) => {
    if (remainingSec <= 0) return;
    if (idx === boardSpec.oddIdx) {
      playHitChime(combo);
      void triggerLightClinicalHaptic();
      const nextC = Math.min(8, combo + 1);
      setCombo(nextC);
      setHits((h) => h + 1);
      setScore((s) => s + 70 + nextC * 12);
      setRoundNum((r) => r + 1);
    } else {
      playMissTone();
      setCombo(1);
      setMisses((m) => m + 1);
    }
  };

  return (
    <div className="flex flex-1 flex-col justify-between py-2">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between rounded-2xl bg-card px-4 py-2.5 shadow-sm">
          <span className="clinical-metric text-[15px] font-extrabold text-ink">
            ⏱ {remainingSec}s
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-3 py-0.5 text-xs font-extrabold text-amber-600">
            <Flame className="h-3.5 w-3.5" />
            <span>x{combo}</span>
          </span>
          <span className="clinical-metric text-[15px] font-extrabold text-accent">
            {score} XP
          </span>
        </div>

        <div className="rounded-2xl border border-hairline bg-card px-4 py-3 text-center text-[15px] font-extrabold text-ink shadow-sm">
          {locale === 'tr'
            ? '👁️ Diğerlerinden FARKLI Olan Tek Kutucuğa Dokun!'
            : '👁️ Tap the Single DIFFERENT Tile in the Grid!'}
        </div>
      </div>

      <div
        className="mx-auto my-auto grid w-full max-w-[345px] gap-2"
        style={{ gridTemplateColumns: `repeat(${boardSpec.dim}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: boardSpec.total }, (_, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => handleTap(idx)}
            className="clinical-metric flex aspect-square items-center justify-center rounded-2xl border border-hairline bg-card text-[24px] font-extrabold text-ink shadow-sm active:scale-95 hover:border-accent"
          >
            {idx === boardSpec.oddIdx ? boardSpec.odd : boardSpec.common}
          </button>
        ))}
      </div>

      <div className="text-center text-xs font-bold text-muted">
        {locale === 'tr' ? `Yakalanan Fark: ${hits}` : `Anomalies Caught: ${hits}`}
      </div>
    </div>
  );
};

/* ============================================================================
 * 8. SYMBOL SNAP (Speed N-Back Card Stream: 1-Back & 2-Back)
 * ========================================================================== */
const SNAP_CARDS = [
  { id: 'STAR', icon: '★', color: '#4F46E5', labelTr: 'Yıldız', labelEn: 'Star' },
  { id: 'DIAMOND', icon: '◆', color: '#059669', labelTr: 'Elmas', labelEn: 'Diamond' },
  { id: 'TRIANGLE', icon: '▲', color: '#E11D48', labelTr: 'Üçgen', labelEn: 'Triangle' },
  { id: 'HEX', icon: '⬢', color: '#D97706', labelTr: 'Altıgen', labelEn: 'Hexagon' },
] as const;

export const SymbolSnapGame: React.FC<ActiveGameProps> = ({
  level,
  locale,
  onCompleteGame,
}) => {
  const nStep = level >= 5 ? 2 : 1;
  const [history, setHistory] = useState<number[]>(() => {
    const first = Math.floor(Math.random() * SNAP_CARDS.length);
    const second = Math.floor(Math.random() * SNAP_CARDS.length);
    return nStep === 2
      ? [first, second, Math.random() < 0.45 ? first : second]
      : [first, Math.random() < 0.45 ? first : second];
  });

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

  const currentIdx = history[history.length - 1]!;
  const compareIdx = history[history.length - 1 - nStep]!;
  const currentCard = SNAP_CARDS[currentIdx]!;

  const handleDecision = (saidMatch: boolean) => {
    if (remainingSec <= 0) return;
    const isMatch = currentIdx === compareIdx;
    if (saidMatch === isMatch) {
      playHitChime(combo);
      void triggerLightClinicalHaptic();
      const nextC = Math.min(8, combo + 1);
      setCombo(nextC);
      setHits((h) => h + 1);
      setScore((s) => s + 60 + nextC * 10);
    } else {
      playMissTone();
      setCombo(1);
      setMisses((m) => m + 1);
    }

    setHistory((prev) => {
      const refTarget = prev[prev.length - nStep]!;
      const makeSame = Math.random() < 0.45;
      const nextVal = makeSame
        ? refTarget
        : [0, 1, 2, 3].filter((x) => x !== refTarget)[Math.floor(Math.random() * 3)]!;
      return [...prev.slice(-4), nextVal];
    });
  };

  return (
    <div className="flex flex-1 flex-col justify-between py-2">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between rounded-2xl bg-card px-4 py-2.5 shadow-sm">
          <span className="clinical-metric text-[15px] font-extrabold text-ink">
            ⏱ {remainingSec}s
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/15 px-3 py-0.5 text-xs font-extrabold text-blue-600">
            <Flame className="h-3.5 w-3.5" />
            <span>x{combo}</span>
          </span>
          <span className="clinical-metric text-[15px] font-extrabold text-accent">
            {score} XP
          </span>
        </div>

        <div className="rounded-2xl border-2 border-accent bg-accentSoft px-4 py-3 text-center text-[14.5px] font-extrabold text-accent">
          {nStep === 2
            ? locale === 'tr'
              ? '🧠 Bu Kart, 2 ADIM ÖNCEKİ Kartla Aynı mı?'
              : '🧠 Does This Match the Card 2 STEPS AGO?'
            : locale === 'tr'
              ? '⚡ Bu Kart, BİR ÖNCEKİ Kartla Aynı mı?'
              : '⚡ Does This Match the PREVIOUS Card?'}
        </div>
      </div>

      <div
        key={history.length}
        className="app-card mx-auto my-auto flex h-56 w-56 flex-col items-center justify-center p-6 shadow-lg"
      >
        <span className="text-[84px] leading-none" style={{ color: currentCard.color }}>
          {currentCard.icon}
        </span>
        <span className="mt-3 text-[16px] font-extrabold text-ink">
          {locale === 'tr' ? currentCard.labelTr : currentCard.labelEn}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => handleDecision(false)}
          className="flex items-center justify-center gap-2 rounded-2xl bg-rose-600 py-4 text-[17px] font-extrabold text-white shadow-md active:scale-95"
        >
          <X className="h-5 w-5" />
          <span>{locale === 'tr' ? 'FARKLI' : 'DIFFERENT'}</span>
        </button>
        <button
          type="button"
          onClick={() => handleDecision(true)}
          className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-4 text-[17px] font-extrabold text-white shadow-md active:scale-95"
        >
          <Check className="h-5 w-5" />
          <span>{locale === 'tr' ? 'AYNI' : 'SAME'}</span>
        </button>
      </div>
    </div>
  );
};

/* ============================================================================
 * 9. IMPULSE SHIELD (9-Pad Go / No-Go Arcade)
 * ========================================================================== */
interface ActivePadToken {
  cell: number;
  kind: 'GO_STAR' | 'STOP_BOMB';
  bornAt: number;
}

export const ImpulseShieldGame: React.FC<ActiveGameProps> = ({
  level,
  locale,
  onCompleteGame,
}) => {
  const [token, setToken] = useState<ActivePadToken | null>(null);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(1);
  const [hits, setHits] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [lastRt, setLastRt] = useState<number | null>(null);
  const [remainingSec, setRemainingSec] = useState(45);
  const doneRef = useRef(false);

  const lifetimeMs = Math.max(720, 1250 - level * 55);

  const spawnToken = useCallback(() => {
    const cell = Math.floor(Math.random() * 9);
    const kind = Math.random() < 0.28 ? 'STOP_BOMB' : 'GO_STAR';
    setToken({ cell, kind, bornAt: performance.now() });
  }, []);

  useEffect(() => {
    spawnToken();
    const start = Date.now();
    const timer = window.setInterval(() => {
      const rem = Math.max(0, 45 - Math.floor((Date.now() - start) / 1000));
      setRemainingSec(rem);
      if (rem <= 0 && !doneRef.current) {
        doneRef.current = true;
        window.clearInterval(timer);
      }
    }, 200);
    return () => window.clearInterval(timer);
  }, [spawnToken]);

  useEffect(() => {
    if (!token || remainingSec <= 0) return;
    const t = window.setTimeout(() => {
      if (token.kind === 'STOP_BOMB') {
        // Successfully resisted red decoy!
        setHits((h) => h + 1);
        setScore((s) => s + 45);
      } else {
        setMistakes((m) => m + 1);
        setCombo(1);
      }
      spawnToken();
    }, lifetimeMs);
    return () => window.clearTimeout(t);
  }, [token, lifetimeMs, remainingSec, spawnToken]);

  useEffect(() => {
    if (remainingSec <= 0) {
      const total = Math.max(1, hits + mistakes);
      onCompleteGame({
        scorePoints: Math.max(85, score),
        accuracyPercent: Math.max(30, Math.round((hits / total) * 100)),
        durationSec: 45,
      });
    }
  }, [remainingSec, hits, mistakes, score, onCompleteGame]);

  const handleCellTap = (idx: number) => {
    if (!token || token.cell !== idx || remainingSec <= 0) return;
    if (token.kind === 'GO_STAR') {
      const rt = Math.round(performance.now() - token.bornAt);
      setLastRt(rt);
      playHitChime(combo);
      void triggerLightClinicalHaptic();
      const nextC = Math.min(8, combo + 1);
      setCombo(nextC);
      setHits((h) => h + 1);
      setScore((s) => s + 70 + nextC * 12);
      spawnToken();
    } else {
      playMissTone();
      setCombo(1);
      setMistakes((m) => m + 1);
      spawnToken();
    }
  };

  return (
    <div className="flex flex-1 flex-col justify-between py-2">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between rounded-2xl bg-card px-4 py-2.5 shadow-sm">
          <span className="clinical-metric text-[15px] font-extrabold text-ink">
            ⏱ {remainingSec}s
          </span>
          <span className="clinical-metric text-xs font-extrabold text-emerald-600">
            {lastRt ? `⚡ ${lastRt} ms` : `🔥 x${combo}`}
          </span>
          <span className="clinical-metric text-[15px] font-extrabold text-accent">
            {score} XP
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 text-center text-xs font-extrabold">
          <div className="rounded-xl bg-optimalSoft py-2 text-optimal">
            {locale === 'tr' ? '★ Yeşil Yıldız: DOKUN!' : '★ Green Star: TAP!'}
          </div>
          <div className="rounded-xl bg-deviationSoft py-2 text-deviation">
            {locale === 'tr' ? '🛡️ Kırmızı: DOKUNMA!' : '🛡️ Red Trap: HOLD!'}
          </div>
        </div>
      </div>

      <div className="mx-auto my-auto grid w-full max-w-[330px] grid-cols-3 gap-3">
        {Array.from({ length: 9 }, (_, idx) => {
          const active = token?.cell === idx ? token : null;
          return (
            <button
              key={idx}
              type="button"
              onPointerDown={() => handleCellTap(idx)}
              className={`flex aspect-square items-center justify-center rounded-2xl border-2 transition-all active:scale-95 ${
                active?.kind === 'GO_STAR'
                  ? 'scale-105 border-optimal bg-optimal text-white shadow-lg'
                  : active?.kind === 'STOP_BOMB'
                    ? 'scale-105 border-deviation bg-deviation text-white shadow-lg'
                    : 'border-hairline bg-card'
              }`}
            >
              {active?.kind === 'GO_STAR' && <Star className="h-9 w-9 fill-current" />}
              {active?.kind === 'STOP_BOMB' && <ShieldAlert className="h-9 w-9" />}
            </button>
          );
        })}
      </div>

      <div className="text-center text-xs font-bold text-muted">
        {locale === 'tr'
          ? `Doğru Tepki: ${hits} · Hata: ${mistakes}`
          : `Clean Hits: ${hits} · Mistakes: ${mistakes}`}
      </div>
    </div>
  );
};

/* ============================================================================
 * 10. MIND SCALE (Elevate / Peak Rapid Expression Comparison)
 * ========================================================================== */
function makeMathExpr(level: number): { text: string; val: number } {
  const maxBase = Math.min(45, 12 + level * 4);
  const mode = Math.floor(Math.random() * (level >= 3 ? 3 : 2));
  if (mode === 2) {
    const a = 2 + Math.floor(Math.random() * 8);
    const b = 2 + Math.floor(Math.random() * 8);
    return { text: `${a} × ${b}`, val: a * b };
  }
  if (mode === 1) {
    const a = 10 + Math.floor(Math.random() * maxBase);
    const b = 2 + Math.floor(Math.random() * Math.min(a - 1, 18));
    return { text: `${a} − ${b}`, val: a - b };
  }
  const a = 4 + Math.floor(Math.random() * maxBase);
  const b = 3 + Math.floor(Math.random() * 19);
  return { text: `${a} + ${b}`, val: a + b };
}

export const MindScaleGame: React.FC<ActiveGameProps> = ({
  level,
  locale,
  onCompleteGame,
}) => {
  const [pair, setPair] = useState(() => ({
    left: makeMathExpr(level),
    right: makeMathExpr(level),
  }));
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

  const choose = (choice: 'LEFT' | 'EQUAL' | 'RIGHT') => {
    if (remainingSec <= 0) return;
    const actual =
      pair.left.val > pair.right.val
        ? 'LEFT'
        : pair.right.val > pair.left.val
          ? 'RIGHT'
          : 'EQUAL';
    if (choice === actual) {
      playHitChime(combo);
      void triggerLightClinicalHaptic();
      const nextC = Math.min(8, combo + 1);
      setCombo(nextC);
      setHits((h) => h + 1);
      setScore((s) => s + 70 + nextC * 12);
    } else {
      playMissTone();
      setCombo(1);
      setMisses((m) => m + 1);
    }

    const l = makeMathExpr(level);
    let r = makeMathExpr(level);
    if (Math.random() < 0.18) {
      r = { text: `${l.val - 2} + 2`, val: l.val };
    }
    setPair({ left: l, right: r });
  };

  return (
    <div className="flex flex-1 flex-col justify-between py-2">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between rounded-2xl bg-card px-4 py-2.5 shadow-sm">
          <span className="clinical-metric text-[15px] font-extrabold text-ink">
            ⏱ {remainingSec}s
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/15 px-3 py-0.5 text-xs font-extrabold text-orange-600">
            <Flame className="h-3.5 w-3.5" />
            <span>x{combo}</span>
          </span>
          <span className="clinical-metric text-[15px] font-extrabold text-accent">
            {score} XP
          </span>
        </div>

        <div className="rounded-2xl border border-hairline bg-card px-4 py-3 text-center text-[15px] font-extrabold text-ink shadow-sm">
          {locale === 'tr'
            ? '⚖️ Hangi Kartın Sonucu DAHA BÜYÜK? Hemen Dokun!'
            : '⚖️ Tap Whichever Expression Has the GREATER Value!'}
        </div>
      </div>

      <div className="my-auto grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => choose('LEFT')}
          className="app-card flex h-44 flex-col items-center justify-center border-2 border-accent/40 p-4 active:scale-95"
        >
          <span className="text-xs font-bold text-muted">
            {locale === 'tr' ? 'SOL KART' : 'LEFT'}
          </span>
          <span className="clinical-metric mt-2 text-[28px] font-extrabold text-ink">
            {pair.left.text}
          </span>
        </button>

        <button
          type="button"
          onClick={() => choose('RIGHT')}
          className="app-card flex h-44 flex-col items-center justify-center border-2 border-accent/40 p-4 active:scale-95"
        >
          <span className="text-xs font-bold text-muted">
            {locale === 'tr' ? 'SAĞ KART' : 'RIGHT'}
          </span>
          <span className="clinical-metric mt-2 text-[28px] font-extrabold text-ink">
            {pair.right.text}
          </span>
        </button>
      </div>

      <button
        type="button"
        onClick={() => choose('EQUAL')}
        className="w-full rounded-2xl border-2 border-hairline bg-card py-4 text-[16px] font-extrabold text-ink shadow-sm active:scale-95"
      >
        = {locale === 'tr' ? 'İKİSİ EŞİT' : 'BOTH ARE EQUAL'}
      </button>
    </div>
  );
};

/* ============================================================================
 * 11. RULE SHIFTER (Wisconsin-Style Color / Shape / Count Dynamic Sorting)
 * ========================================================================== */
const SORT_COLORS = ['#E11D48', '#2563EB', '#059669'] as const;
const SORT_SHAPES = ['●', '▲', '■'] as const;
type SortRule = 'COLOR' | 'SHAPE' | 'COUNT';

const BINS = [
  { colorIdx: 0, shapeIdx: 0, count: 1 },
  { colorIdx: 1, shapeIdx: 1, count: 2 },
  { colorIdx: 2, shapeIdx: 2, count: 3 },
] as const;

export const RuleShifterGame: React.FC<ActiveGameProps> = ({
  locale,
  onCompleteGame,
}) => {
  const [rule, setRule] = useState<SortRule>('COLOR');
  const [card, setCard] = useState(() => ({ colorIdx: 1, shapeIdx: 0, count: 3 }));
  const [trialCount, setTrialCount] = useState(0);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(1);
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [remainingSec, setRemainingSec] = useState(45);
  const doneRef = useRef(false);

  const rollNext = useCallback(
    (nextNum: number) => {
      const rules: SortRule[] = ['COLOR', 'SHAPE', 'COUNT'];
      if (nextNum > 0 && nextNum % 4 === 0) {
        setRule(rules[Math.floor(Math.random() * 3)]!);
      }
      setCard({
        colorIdx: Math.floor(Math.random() * 3),
        shapeIdx: Math.floor(Math.random() * 3),
        count: 1 + Math.floor(Math.random() * 3),
      });
    },
    []
  );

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

  const handleBinTap = (binIdx: number) => {
    if (remainingSec <= 0) return;
    const bin = BINS[binIdx]!;
    const ok =
      (rule === 'COLOR' && bin.colorIdx === card.colorIdx) ||
      (rule === 'SHAPE' && bin.shapeIdx === card.shapeIdx) ||
      (rule === 'COUNT' && bin.count === card.count);

    if (ok) {
      playHitChime(combo);
      void triggerLightClinicalHaptic();
      const nextC = Math.min(8, combo + 1);
      setCombo(nextC);
      setHits((h) => h + 1);
      setScore((s) => s + 65 + nextC * 12);
    } else {
      playMissTone();
      setCombo(1);
      setMisses((m) => m + 1);
    }
    const n = trialCount + 1;
    setTrialCount(n);
    rollNext(n);
  };

  const ruleText =
    rule === 'COLOR'
      ? locale === 'tr'
        ? '🎨 KURAL: RENGİNE GÖRE EŞLEŞTİR!'
        : '🎨 RULE: MATCH BY COLOR!'
      : rule === 'SHAPE'
        ? locale === 'tr'
          ? '🔷 KURAL: ŞEKLİNE GÖRE EŞLEŞTİR!'
          : '🔷 RULE: MATCH BY SHAPE!'
        : locale === 'tr'
          ? '🔢 KURAL: ADEDİNE (SAYISINA) GÖRE EŞLEŞTİR!'
          : '🔢 RULE: MATCH BY COUNT!';

  return (
    <div className="flex flex-1 flex-col justify-between py-2">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between rounded-2xl bg-card px-4 py-2.5 shadow-sm">
          <span className="clinical-metric text-[15px] font-extrabold text-ink">
            ⏱ {remainingSec}s
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/15 px-3 py-0.5 text-xs font-extrabold text-indigo-600">
            <Flame className="h-3.5 w-3.5" />
            <span>x{combo}</span>
          </span>
          <span className="clinical-metric text-[15px] font-extrabold text-accent">
            {score} XP
          </span>
        </div>

        <div className="rounded-2xl border-2 border-accent bg-accent px-4 py-3 text-center text-[15px] font-extrabold text-white shadow-md">
          {ruleText}
        </div>
      </div>

      {/* Active Center Card */}
      <div className="app-card mx-auto my-auto flex h-44 w-52 items-center justify-center gap-2 border-2 border-accent/30 p-6 shadow-lg">
        {Array.from({ length: card.count }, (_, i) => (
          <span
            key={i}
            className="text-[46px] leading-none"
            style={{ color: SORT_COLORS[card.colorIdx] }}
          >
            {SORT_SHAPES[card.shapeIdx]}
          </span>
        ))}
      </div>

      {/* 3 Target Sorting Bins */}
      <div className="grid grid-cols-3 gap-2.5">
        {BINS.map((b, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => handleBinTap(idx)}
            className="app-card flex h-24 items-center justify-center gap-1 border-2 border-hairline text-[28px] active:scale-95 hover:border-accent"
          >
            {Array.from({ length: b.count }, (_, i) => (
              <span key={i} style={{ color: SORT_COLORS[b.colorIdx] }}>
                {SORT_SHAPES[b.shapeIdx]}
              </span>
            ))}
          </button>
        ))}
      </div>
    </div>
  );
};
