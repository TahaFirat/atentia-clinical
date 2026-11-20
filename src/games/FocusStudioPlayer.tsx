import React, { useEffect, useState } from 'react';
import { Check, Pause, Play, ShieldCheck, Timer, Wind } from 'lucide-react';
import { triggerLightClinicalHaptic } from '../services/hapticsService';
import { scheduleSocialBreakCompletionAlert } from '../services/notificationScheduler';
import { playHitChime } from '../services/soundService';
import type { ActiveGameProps } from './BoardMemoryGames';

type BreathPatternKey = 'CALM_426' | 'BOX_4444' | 'NIGHT_478';

const BREATH_PATTERNS: Record<
  BreathPatternKey,
  {
    name: { tr: string; en: string };
    desc: { tr: string; en: string };
    inhale: number;
    hold1: number;
    exhale: number;
    hold2: number;
    cycles: number;
  }
> = {
  CALM_426: {
    name: { tr: '4-2-6 Sakinlik Nefesi', en: '4-2-6 Calm Reset' },
    desc: {
      tr: 'Zihinsel dağınıklığı yatıştıran rezonans nefesi',
      en: 'Vagal resonance breathing to settle distraction',
    },
    inhale: 4,
    hold1: 2,
    exhale: 6,
    hold2: 0,
    cycles: 8,
  },
  BOX_4444: {
    name: { tr: '4-4-4-4 Kutu Nefesi', en: '4-4-4-4 Box Breathing' },
    desc: {
      tr: 'Ders veya iş öncesi odak keskinliği sağlayan ritim',
      en: 'Tactical focus breathing before deep work or study',
    },
    inhale: 4,
    hold1: 4,
    exhale: 4,
    hold2: 4,
    cycles: 6,
  },
  NIGHT_478: {
    name: { tr: '4-7-8 Gece Rahatlama', en: '4-7-8 Evening Wind-Down' },
    desc: {
      tr: 'Ekran sonrası göz ve sinir sistemini dinlendirir',
      en: 'Calms the nervous system after evening screen use',
    },
    inhale: 4,
    hold1: 7,
    exhale: 8,
    hold2: 0,
    cycles: 5,
  },
};

export const FocusStudioGame: React.FC<ActiveGameProps> = ({
  locale,
  onCompleteGame,
}) => {
  const [studioTab, setStudioTab] = useState<'BREATH' | 'POMODORO'>('BREATH');
  const [patternKey, setPatternKey] = useState<BreathPatternKey>('CALM_426');
  const [focusMins, setFocusMins] = useState<15 | 25 | 45>(25);
  const [running, setRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);

  const spec = BREATH_PATTERNS[patternKey];
  const cycleSec = spec.inhale + spec.hold1 + spec.exhale + spec.hold2;
  const totalTargetSec =
    studioTab === 'BREATH' ? cycleSec * spec.cycles : focusMins * 60;

  useEffect(() => {
    if (!running) return;
    const start = Date.now() - elapsedMs;
    const timer = window.setInterval(() => {
      const next = Date.now() - start;
      setElapsedMs(next);
      if (next >= totalTargetSec * 1000) {
        window.clearInterval(timer);
        setRunning(false);
        playHitChime(5);
        void triggerLightClinicalHaptic();
        onCompleteGame({
          scorePoints: studioTab === 'POMODORO' ? 240 : 140,
          accuracyPercent: 100,
          durationSec: totalTargetSec,
        });
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [running, totalTargetSec, studioTab, onCompleteGame, elapsedMs]);

  const elapsedSec = elapsedMs / 1000;
  const remTotalSec = Math.max(0, Math.ceil(totalTargetSec - elapsedSec));
  const mm = String(Math.floor(remTotalSec / 60)).padStart(2, '0');
  const ss = String(remTotalSec % 60).padStart(2, '0');

  // Breath phase calculation
  const inCycle = elapsedSec % cycleSec;
  let phaseLabel = locale === 'tr' ? 'Hazır' : 'Ready';
  let scaleVal = 1;
  if (running && studioTab === 'BREATH') {
    if (inCycle < spec.inhale) {
      phaseLabel = locale === 'tr' ? 'Burnundan Nefes Al...' : 'Inhale Slowly...';
      scaleVal = 0.78 + 0.42 * (inCycle / spec.inhale);
    } else if (inCycle < spec.inhale + spec.hold1) {
      phaseLabel = locale === 'tr' ? 'Nefesini Tut...' : 'Hold Gently...';
      scaleVal = 1.2;
    } else if (inCycle < spec.inhale + spec.hold1 + spec.exhale) {
      const p = (inCycle - spec.inhale - spec.hold1) / spec.exhale;
      phaseLabel = locale === 'tr' ? 'Yavaşça Nefes Ver...' : 'Exhale Smoothly...';
      scaleVal = 1.2 - 0.42 * p;
    } else {
      phaseLabel = locale === 'tr' ? 'Sakin Bekle...' : 'Hold Empty...';
      scaleVal = 0.78;
    }
  }

  return (
    <div className="flex flex-1 flex-col justify-between py-2">
      {/* Mode Switcher */}
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-hairline bg-card p-1 shadow-sm">
          <button
            type="button"
            disabled={running}
            onClick={() => {
              setElapsedMs(0);
              setStudioTab('BREATH');
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-[13.5px] font-extrabold ${
              studioTab === 'BREATH' ? 'bg-actionFill text-white shadow-sm' : 'text-muted'
            }`}
          >
            <Wind className="h-4 w-4" />
            <span>{locale === 'tr' ? 'Nefes Ritimleri' : 'Breath Pacer'}</span>
          </button>
          <button
            type="button"
            disabled={running}
            onClick={() => {
              setElapsedMs(0);
              setStudioTab('POMODORO');
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-[13.5px] font-extrabold ${
              studioTab === 'POMODORO' ? 'bg-actionFill text-white shadow-sm' : 'text-muted'
            }`}
          >
            <Timer className="h-4 w-4" />
            <span>{locale === 'tr' ? 'Derin Odak Sayacı' : 'Deep Focus Timer'}</span>
          </button>
        </div>

        {studioTab === 'BREATH' ? (
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(BREATH_PATTERNS) as BreathPatternKey[]).map((k) => {
              const active = patternKey === k;
              return (
                <button
                  key={k}
                  type="button"
                  disabled={running}
                  onClick={() => {
                    setElapsedMs(0);
                    setPatternKey(k);
                  }}
                  className={`rounded-xl border p-2.5 text-center text-xs font-extrabold ${
                    active
                      ? 'border-accent bg-accentSoft text-accent'
                      : 'border-hairline bg-card text-muted'
                  }`}
                >
                  {BREATH_PATTERNS[k].name[locale]}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {([15, 25, 45] as const).map((m) => (
              <button
                key={m}
                type="button"
                disabled={running}
                onClick={() => {
                  setElapsedMs(0);
                  setFocusMins(m);
                }}
                className={`clinical-metric rounded-xl border py-2.5 text-[14px] font-extrabold ${
                  focusMins === m
                    ? 'border-accent bg-accentSoft text-accent'
                    : 'border-hairline bg-card text-muted'
                }`}
              >
                {m} {locale === 'tr' ? 'Dakika' : 'Min'}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Center Animated Orb */}
      <div className="my-auto flex flex-col items-center justify-center py-6">
        <div
          className="flex h-52 w-52 flex-col items-center justify-center rounded-full border-4 border-accent bg-accentSoft shadow-lg transition-transform duration-300"
          style={{ transform: `scale(${scaleVal})` }}
        >
          <span className="clinical-metric text-[36px] font-extrabold text-accent">
            {mm}:{ss}
          </span>
          <span className="mt-1 px-4 text-center text-[13.5px] font-extrabold text-ink">
            {studioTab === 'BREATH'
              ? phaseLabel
              : running
                ? locale === 'tr'
                  ? 'Sosyal Medyadan Uzak Odak'
                  : 'Distraction-Free Focus'
                : locale === 'tr'
                  ? 'Odak Seansına Hazır'
                  : 'Ready for Deep Focus'}
          </span>
        </div>

        <p className="mt-6 max-w-xs text-center text-[13.5px] font-semibold text-muted">
          {studioTab === 'BREATH'
            ? spec.desc[locale]
            : locale === 'tr'
              ? 'Telefonu sessize al, sosyal medyayı kapat ve süre bitene kadar tek bir işe odaklan.'
              : 'Silence distractions, stay off social feeds, and lock onto one meaningful task.'}
        </p>
      </div>

      <div className="space-y-2.5">
        <button
          type="button"
          onClick={() => {
            if (!running && studioTab === 'POMODORO' && elapsedMs === 0) {
              void scheduleSocialBreakCompletionAlert(focusMins, locale);
            }
            setRunning((r) => !r);
          }}
          className="primary-cta flex w-full items-center justify-center gap-2 py-4 text-[16px] font-extrabold"
        >
          {running ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 fill-current" />}
          <span>
            {running
              ? locale === 'tr'
                ? 'Duraklat'
                : 'Pause'
              : locale === 'tr'
                ? 'Seansı Başlat'
                : 'Start Session'}
          </span>
        </button>

        {elapsedMs >= 15000 && (
          <button
            type="button"
            onClick={() =>
              onCompleteGame({
                scorePoints: 120,
                accuracyPercent: 100,
                durationSec: Math.max(15, Math.round(elapsedSec)),
              })
            }
            className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-optimal bg-optimalSoft py-3 text-[14px] font-extrabold text-optimal"
          >
            <Check className="h-4 w-4" />
            <span>
              {locale === 'tr' ? 'Seansı Tamamla & Kaydet' : 'Complete & Log Session'}
            </span>
          </button>
        )}

        <div className="flex items-center justify-center gap-1.5 text-center text-xs font-semibold text-muted">
          <ShieldCheck className="h-3.5 w-3.5 text-optimal" />
          <span>
            {locale === 'tr'
              ? 'Kestirme kurulumu gerekmez — süre bitince bildirim gelir.'
              : 'Zero setup needed — local alert chimes when complete.'}
          </span>
        </div>
      </div>
    </div>
  );
};
