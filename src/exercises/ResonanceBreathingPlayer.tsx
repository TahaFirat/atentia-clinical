import React, { useEffect, useRef, useState } from 'react';
import { ChronometryCanvasRunner } from '../engine/ChronometryCanvasRunner';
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

/**
 * 4-2-6 Second Paced Resonance Breathing Regulator (5.0 breaths/min — Lehrer et al., 2000).
 * Smooth cosine radius interpolation (44px <-> 112px) with subtle phase-transition haptics.
 */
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

    // Ensure haptics are UNLOCKED for breathing phase cues
    setChronometryHapticsLock(false);
    const runner = new ChronometryCanvasRunner(canvas);

    const cycleMs = 12000; // 4000ms Inhale + 2000ms Hold + 6000ms Exhale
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

        // Header
        const padX = 24;
        const topY = 28;
        ctx.fillStyle = colors.textPrimary;
        ctx.font = '600 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText('4-2-6 RESONANCE · 5.0 BPM', padX, topY);

        const cycleIdx = Math.min(targetCycles, Math.floor(elapsedMs / cycleMs) + 1);
        ctx.textAlign = 'right';
        ctx.fillText(`${cycleIdx} / ${targetCycles}`, w - padX, topY);

        const progress = Math.min(1, elapsedMs / totalMs);
        ctx.fillStyle = colors.borderHairline;
        ctx.fillRect(padX, topY + 12, w - padX * 2, 2);
        ctx.fillStyle = colors.textPrimary;
        ctx.fillRect(padX, topY + 12, (w - padX * 2) * progress, 2);

        if (elapsedMs >= totalMs && !finished) {
          finished = true;
          void triggerLightClinicalHaptic();
          window.setTimeout(() => {
            setStage('SUMMARY');
          }, 0);
          return;
        }

        const withinCycleMs = elapsedMs % cycleMs;
        let radius = 44;
        let phaseLabel = t.protocol.exercises.RESONANCE_BREATHING.phaseInhale;
        let phaseRemainingSec = '4.0';
        let phaseTag = 'INHALE';

        if (withinCycleMs < 4000) {
          const p = withinCycleMs / 4000;
          radius = 44 + (112 - 44) * 0.5 * (1 - Math.cos(Math.PI * p));
          phaseLabel = t.protocol.exercises.RESONANCE_BREATHING.phaseInhale;
          phaseRemainingSec = ((4000 - withinCycleMs) / 1000).toFixed(1);
          phaseTag = `C${cycleIdx}_INHALE`;
        } else if (withinCycleMs < 6000) {
          radius = 112;
          phaseLabel = t.protocol.exercises.RESONANCE_BREATHING.phaseHold;
          phaseRemainingSec = ((6000 - withinCycleMs) / 1000).toFixed(1);
          phaseTag = `C${cycleIdx}_HOLD`;
        } else {
          const p = (withinCycleMs - 6000) / 6000;
          radius = 112 - (112 - 44) * 0.5 * (1 - Math.cos(Math.PI * p));
          phaseLabel = t.protocol.exercises.RESONANCE_BREATHING.phaseExhale;
          phaseRemainingSec = ((12000 - withinCycleMs) / 1000).toFixed(1);
          phaseTag = `C${cycleIdx}_EXHALE`;
        }

        if (phaseTag !== lastPhaseKey) {
          lastPhaseKey = phaseTag;
          void triggerLightClinicalHaptic();
        }

        const cx = w / 2;
        const cy = h * 0.48;

        // Outer reference boundary (r = 112) and inner floor (r = 44)
        ctx.strokeStyle = colors.borderHairline;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, 112, 0, Math.PI * 2);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(cx, cy, 44, 0, Math.PI * 2);
        ctx.stroke();

        // Active breathing circle
        ctx.fillStyle = colors.bgElevated;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = colors.textPrimary;
        ctx.lineWidth = 1.75;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.stroke();

        // Tabular-nums timer inside circle
        ctx.fillStyle = colors.textPrimary;
        ctx.font = '600 22px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${phaseRemainingSec}s`, cx, cy);
        ctx.textBaseline = 'alphabetic';

        // Phase cue below circle
        ctx.font = '600 13px "JetBrains Mono", monospace';
        ctx.fillText(phaseLabel, cx, cy + 154);
      },
      () => undefined
    );

    return () => {
      runner.destroy();
    };
  }, [stage, targetCycles, t]);

  if (stage === 'BRIEFING') {
    return (
      <div className="safe-screen flex flex-col justify-between bg-surface text-ink">
        <div>
          <div className="flex items-center justify-between border-b border-hairline pb-3">
            <span className="clinical-metric text-xs uppercase tracking-wider text-muted">
              {t.protocol.exercises.RESONANCE_BREATHING.title}
            </span>
            <button
              type="button"
              onClick={onCancel}
              className="clinical-metric text-xs uppercase text-muted hover:text-ink"
            >
              {t.common.close}
            </button>
          </div>

          <h1 className="mt-6 text-xl font-semibold tracking-tight">
            {t.protocol.exercises.RESONANCE_BREATHING.title}
          </h1>
          <p className="mt-1 text-xs text-muted">
            {t.protocol.exercises.RESONANCE_BREATHING.subtitle}
          </p>

          <div className="mt-6 border border-hairline bg-elevated p-4 text-sm leading-relaxed">
            {t.protocol.exercises.RESONANCE_BREATHING.instruction}
          </div>

          <div className="mt-4 flex items-center justify-between border border-hairline px-4 py-3 text-xs">
            <span className="text-muted">{t.welcome.specDurationLabel}</span>
            <span className="clinical-metric font-semibold">
              {targetCycles} {t.common.cyclesUnit} ({targetCycles * 12} {t.common.secUnit})
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setStage('ACTIVE')}
          className="w-full bg-actionFill py-4 text-sm font-semibold uppercase tracking-wider text-actionText"
        >
          {t.protocol.startExerciseBtn} →
        </button>
      </div>
    );
  }

  if (stage === 'ACTIVE') {
    return <canvas ref={canvasRef} className="chronometry-surface" />;
  }

  return (
    <div className="safe-screen flex flex-col justify-between bg-surface text-ink">
      <div>
        <div className="border-b border-hairline pb-3">
          <span className="clinical-metric text-xs uppercase tracking-wider text-muted">
            {t.protocol.exercises.finishSummaryTitle}
          </span>
        </div>

        <div className="mt-6 border border-hairline bg-elevated p-5">
          <div className="clinical-metric text-4xl font-semibold">100%</div>
          <div className="mt-4 space-y-2 border-t border-hairline pt-4 text-xs">
            <div className="flex justify-between">
              <span className="text-muted">
                {t.protocol.exercises.RESONANCE_BREATHING.metricCycles}
              </span>
              <span className="clinical-metric font-semibold">
                {targetCycles} / {targetCycles}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">
                {t.protocol.exercises.RESONANCE_BREATHING.metricAdherence}
              </span>
              <span className="clinical-metric font-semibold">100%</span>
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
        className="w-full bg-actionFill py-4 text-sm font-semibold uppercase tracking-wider text-actionText"
      >
        {t.protocol.exercises.saveAndReturnBtn} →
      </button>
    </div>
  );
};
