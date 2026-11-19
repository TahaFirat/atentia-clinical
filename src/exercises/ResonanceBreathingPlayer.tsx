import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Wind, X } from 'lucide-react';
import {
  ChronometryCanvasRunner,
  drawRoundedRect,
} from '../engine/ChronometryCanvasRunner';
import {
  setChronometryHapticsLock,
  triggerLightClinicalHaptic,
} from '../services/hapticsService';
import { useI18n } from '../i18n/I18nProvider';
import type { ExerciseSessionRecord } from '../types/protocol';

interface ResonanceBreathingPlayerProps {
  dayNumber: number;
  targetCycles: number;
  onFinish: (record: ExerciseSessionRecord) => Promise<void>;
  onCancel: () => void;
}

export const ResonanceBreathingPlayer: React.FC<ResonanceBreathingPlayerProps> = ({
  dayNumber,
  targetCycles,
  onFinish,
  onCancel,
}) => {
  const { t } = useI18n();
  const [stage, setStage] = useState<'BRIEFING' | 'ACTIVE' | 'SUMMARY'>('BRIEFING');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (stage !== 'ACTIVE') return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    setChronometryHapticsLock(false);
    const runner = new ChronometryCanvasRunner(canvas);

    const cycleMs = 12000;
    const totalMs = targetCycles * cycleMs;

    let startMs: number | null = null;
    let lastPhaseKey = '';
    let finished = false;

    runner.start(
      (ctx, w, h, nowMs, _hz, colors) => {
        if (startMs === null) {
          startMs = nowMs;
        }
        const elapsedMs = nowMs - startMs;

        ctx.fillStyle = colors.bgPrimary;
        ctx.fillRect(0, 0, w, h);

        const padX = 22;
        const topY = 34;
        ctx.fillStyle = colors.accentPrimary;
        ctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(t.protocol.exercises.RESONANCE_BREATHING.title, padX, topY);

        const cycleIdx = Math.min(targetCycles, Math.floor(elapsedMs / cycleMs) + 1);
        ctx.fillStyle = colors.textPrimary;
        ctx.font = '700 15px "JetBrains Mono", monospace';
        ctx.textAlign = 'right';
        ctx.fillText(`${cycleIdx} / ${targetCycles}`, w - padX, topY);

        const progress = Math.min(1, elapsedMs / totalMs);
        drawRoundedRect(ctx, padX, topY + 14, w - padX * 2, 8, 4);
        ctx.fillStyle = colors.bgElevated;
        ctx.fill();
        drawRoundedRect(
          ctx,
          padX,
          topY + 14,
          Math.max(10, (w - padX * 2) * progress),
          8,
          4
        );
        ctx.fillStyle = colors.accentPrimary;
        ctx.fill();

        if (elapsedMs >= totalMs && !finished) {
          finished = true;
          void triggerLightClinicalHaptic();
          window.setTimeout(() => {
            setStage('SUMMARY');
          }, 0);
          return;
        }

        const withinCycleMs = elapsedMs % cycleMs;
        let radius = 48;
        let phaseLabel = t.protocol.exercises.RESONANCE_BREATHING.phaseInhale;
        let phaseRemainingSec = '4.0';
        let phaseTag = 'INHALE';

        if (withinCycleMs < 4000) {
          const p = withinCycleMs / 4000;
          radius = 48 + (116 - 48) * 0.5 * (1 - Math.cos(Math.PI * p));
          phaseLabel = t.protocol.exercises.RESONANCE_BREATHING.phaseInhale;
          phaseRemainingSec = ((4000 - withinCycleMs) / 1000).toFixed(1);
          phaseTag = `C${cycleIdx}_INHALE`;
        } else if (withinCycleMs < 6000) {
          radius = 116;
          phaseLabel = t.protocol.exercises.RESONANCE_BREATHING.phaseHold;
          phaseRemainingSec = ((6000 - withinCycleMs) / 1000).toFixed(1);
          phaseTag = `C${cycleIdx}_HOLD`;
        } else {
          const p = (withinCycleMs - 6000) / 6000;
          radius = 116 - (116 - 48) * 0.5 * (1 - Math.cos(Math.PI * p));
          phaseLabel = t.protocol.exercises.RESONANCE_BREATHING.phaseExhale;
          phaseRemainingSec = ((12000 - withinCycleMs) / 1000).toFixed(1);
          phaseTag = `C${cycleIdx}_EXHALE`;
        }

        if (phaseTag !== lastPhaseKey) {
          lastPhaseKey = phaseTag;
          void triggerLightClinicalHaptic();
        }

        const cx = w / 2;
        const cy = h * 0.47;

        ctx.strokeStyle = colors.borderHairline;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, 116, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = colors.accentSoft;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = colors.accentPrimary;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = colors.accentPrimary;
        ctx.font = '700 26px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${phaseRemainingSec}s`, cx, cy);
        ctx.textBaseline = 'alphabetic';

        ctx.fillStyle = colors.textPrimary;
        ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(phaseLabel, cx, cy + 162);
      },
      () => undefined
    );

    return () => {
      runner.destroy();
    };
  }, [stage, targetCycles, t]);

  if (stage === 'BRIEFING') {
    return (
      <div className="safe-screen mx-auto flex max-w-lg flex-col justify-between bg-surface text-ink">
        <div>
          <div className="flex items-center justify-between pb-3">
            <span className="rounded-full bg-accentSoft px-3.5 py-1.5 text-xs font-bold text-accent">
              {targetCycles} {t.common.cyclesUnit}
            </span>
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1 rounded-xl border border-hairline bg-card px-3 py-1.5 text-xs font-bold text-ink"
            >
              <X className="h-4 w-4" />
              <span>{t.common.close}</span>
            </button>
          </div>

          <div className="app-card mt-4 p-6 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-accentSoft text-accent">
              <Wind className="h-8 w-8" />
            </div>
            <h1 className="mt-4 text-[23px] font-extrabold tracking-tight text-ink">
              {t.protocol.exercises.RESONANCE_BREATHING.title}
            </h1>
            <p className="mt-1.5 text-[14px] font-semibold text-muted">
              {t.protocol.exercises.RESONANCE_BREATHING.subtitle}
            </p>
            <div className="mt-5 rounded-2xl bg-surface p-4 text-left text-[15px] font-semibold leading-relaxed text-ink">
              {t.protocol.exercises.RESONANCE_BREATHING.instruction}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setStage('ACTIVE')}
          className="primary-cta flex w-full items-center justify-center gap-2 py-4 text-[16px] font-extrabold"
        >
          <span>{t.common.readyStartBtn}</span>
          <ArrowRight className="h-5 w-5" />
        </button>
      </div>
    );
  }

  if (stage === 'ACTIVE') {
    return <canvas ref={canvasRef} className="chronometry-surface" />;
  }

  return (
    <div className="safe-screen mx-auto flex max-w-lg flex-col justify-between bg-surface text-ink">
      <div className="my-auto">
        <div className="app-card p-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-optimalSoft text-optimal">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <div className="mt-3 text-[15px] font-extrabold text-optimal">
            {t.protocol.exercises.finishSummaryTitle}
          </div>
          <div className="clinical-metric mt-2 text-[48px] font-extrabold text-ink">
            %100
          </div>
          <div className="mt-5 space-y-2.5 border-t border-hairline pt-4 text-[14px]">
            <div className="flex justify-between">
              <span className="font-semibold text-muted">
                {t.protocol.exercises.RESONANCE_BREATHING.metricCycles}
              </span>
              <span className="clinical-metric font-extrabold text-ink">
                {targetCycles} / {targetCycles}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="font-semibold text-muted">
                {t.protocol.exercises.RESONANCE_BREATHING.metricAdherence}
              </span>
              <span className="clinical-metric font-extrabold text-ink">%100</span>
            </div>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => {
          void onFinish({
            id: `ex-rb-${Date.now()}`,
            dayNumber,
            exerciseType: 'RESONANCE_BREATHING',
            durationSec: targetCycles * 12,
            primaryScorePercent: 100,
            metrics: {
              completedCycles: targetCycles,
              totalDurationSec: targetCycles * 12,
              adherenceRatioPercent: 100,
            },
            completedAtEpochMs: Date.now(),
          });
        }}
        className="primary-cta flex w-full items-center justify-center gap-2 py-4 text-[16px] font-extrabold"
      >
        <span>{t.protocol.exercises.saveAndReturnBtn}</span>
        <ArrowRight className="h-5 w-5" />
      </button>
    </div>
  );
};
