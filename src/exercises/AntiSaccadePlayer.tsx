import React, { useEffect, useRef, useState } from 'react';
import { ChronometryCanvasRunner } from '../engine/ChronometryCanvasRunner';
import { computeMedian } from '../engine/math/exGaussian';
import {
  setChronometryHapticsLock,
  triggerLightClinicalHaptic,
} from '../services/hapticsService';
import { useI18n } from '../i18n/I18nProvider';
import type { ExerciseSessionRecord } from '../types/protocol';

interface AntiSaccadePlayerProps {
  dayNumber: number;
  targetTrials: number;
  onFinish: (record: ExerciseSessionRecord) => Promise<void>;
  onCancel: () => void;
}

interface AntiTrialSpec {
  distractorSide: 'LEFT' | 'RIGHT';
  arrowDir: 'UP' | 'DOWN';
  fixationMs: number;
}

export const AntiSaccadePlayer: React.FC<AntiSaccadePlayerProps> = ({
  dayNumber,
  targetTrials,
  onFinish,
  onCancel,
}) => {
  const { t } = useI18n();
  const [stage, setStage] = useState<'BRIEFING' | 'ACTIVE' | 'SUMMARY'>('BRIEFING');
  const [summary, setSummary] = useState<{
    accuracyPercent: number;
    reflexiveErrors: number;
    medianCorrectAntiRtMs: number;
    durationSec: number;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (stage !== 'ACTIVE') return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    setChronometryHapticsLock(true);
    const runner = new ChronometryCanvasRunner(canvas);

    const trials: AntiTrialSpec[] = Array.from({ length: targetTrials }, () => ({
      distractorSide: Math.random() < 0.5 ? 'LEFT' : 'RIGHT',
      arrowDir: Math.random() < 0.5 ? 'UP' : 'DOWN',
      fixationMs: 1000 + Math.round(Math.random() * 600),
    }));

    let sessionStartMs: number | null = null;
    let idx = 0;
    let phase: 'FIXATION' | 'GAP_200' | 'DISTRACTOR_120' | 'ARROW_150' | 'RESPONSE' =
      'FIXATION';
    let phaseStartMs = 0;
    let arrowOnsetMs = 0;
    let correctCount = 0;
    let reflexiveErrors = 0;
    const correctRts: number[] = [];
    let finished = false;

    const completeSession = (nowMs: number) => {
      if (finished) return;
      finished = true;
      setChronometryHapticsLock(false);
      void triggerLightClinicalHaptic();

      const accuracyPercent = Math.round((correctCount / Math.max(1, targetTrials)) * 100);
      const medianRt =
        correctRts.length > 0 ? Math.round(computeMedian(correctRts)) : 0;
      const durationSec =
        sessionStartMs !== null ? Math.max(10, Math.round((nowMs - sessionStartMs) / 1000)) : 80;

      window.setTimeout(() => {
        setSummary({
          accuracyPercent,
          reflexiveErrors,
          medianCorrectAntiRtMs: medianRt,
          durationSec,
        });
        setStage('SUMMARY');
      }, 0);
    };

    runner.start(
      (ctx, w, h, nowMs, _hz, colors) => {
        if (sessionStartMs === null) {
          sessionStartMs = nowMs;
          phaseStartMs = nowMs;
        }

        ctx.fillStyle = colors.bgPrimary;
        ctx.fillRect(0, 0, w, h);

        // Header
        const padX = 24;
        const topY = 28;
        ctx.fillStyle = colors.textPrimary;
        ctx.font = '600 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText('ANTI-SACCADE · FEF INHIBITION', padX, topY);

        ctx.textAlign = 'right';
        ctx.fillText(
          `${Math.min(targetTrials, idx + 1)} / ${targetTrials}`,
          w - padX,
          topY
        );

        const progress = Math.min(1, idx / Math.max(1, targetTrials));
        ctx.fillStyle = colors.borderHairline;
        ctx.fillRect(padX, topY + 12, w - padX * 2, 2);
        ctx.fillStyle = colors.textPrimary;
        ctx.fillRect(padX, topY + 12, (w - padX * 2) * progress, 2);

        if (idx >= trials.length) {
          completeSession(nowMs);
          return;
        }

        const spec = trials[idx]!;
        const centerY = h * 0.44;
        const leftEdgeX = w * 0.14;
        const rightEdgeX = w * 0.86;
        const distractorX = spec.distractorSide === 'LEFT' ? leftEdgeX : rightEdgeX;
        const targetX = spec.distractorSide === 'LEFT' ? rightEdgeX : leftEdgeX;

        const dt = nowMs - phaseStartMs;

        if (phase === 'FIXATION') {
          ctx.strokeStyle = colors.textPrimary;
          ctx.lineWidth = 1.75;
          ctx.beginPath();
          ctx.moveTo(w / 2 - 12, centerY);
          ctx.lineTo(w / 2 + 12, centerY);
          ctx.moveTo(w / 2, centerY - 12);
          ctx.lineTo(w / 2, centerY + 12);
          ctx.stroke();

          if (dt >= spec.fixationMs) {
            phase = 'GAP_200';
            phaseStartMs = nowMs;
          }
        } else if (phase === 'GAP_200') {
          // 200ms completely blank gap (Munoz & Everling, 2004 gap effect)
          if (dt >= 200) {
            phase = 'DISTRACTOR_120';
            phaseStartMs = nowMs;
          }
        } else if (phase === 'DISTRACTOR_120') {
          ctx.strokeStyle = colors.signalDeviation;
          ctx.lineWidth = 3;
          ctx.strokeRect(distractorX - 24, centerY - 24, 48, 48);

          if (dt >= 120) {
            phase = 'ARROW_150';
            phaseStartMs = nowMs;
            arrowOnsetMs = performance.now();
          }
        } else if (phase === 'ARROW_150') {
          ctx.fillStyle = colors.textPrimary;
          ctx.font = '600 28px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(spec.arrowDir === 'UP' ? '↑' : '↓', targetX, centerY);
          ctx.textBaseline = 'alphabetic';

          if (dt >= 150) {
            phase = 'RESPONSE';
            phaseStartMs = nowMs;
          }
        } else if (phase === 'RESPONSE') {
          // Mask at target position
          ctx.strokeStyle = colors.borderHairline;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(targetX - 22, centerY - 22, 44, 44);
          ctx.fillStyle = colors.textSecondary;
          ctx.font = '500 18px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('#', targetX, centerY);
          ctx.textBaseline = 'alphabetic';

          ctx.fillStyle = colors.textSecondary;
          ctx.font = '600 11px "Inter", sans-serif';
          ctx.fillText(t.protocol.exercises.ANTI_SACCADE.chooseArrowPrompt, w / 2, h - 148);

          // Response buttons [ ↑ ] and [ ↓ ]
          const gap = 14;
          const btnW = (w - padX * 2 - gap) / 2;
          const btnH = 86;
          const btnY = h - btnH - 32;

          ctx.strokeStyle = colors.textPrimary;
          ctx.lineWidth = 1.25;
          ctx.strokeRect(padX, btnY, btnW, btnH);
          ctx.strokeRect(padX + btnW + gap, btnY, btnW, btnH);

          ctx.fillStyle = colors.textPrimary;
          ctx.font = '600 28px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText('↑', padX + btnW / 2, btnY + 52);
          ctx.fillText('↓', padX + btnW + gap + btnW / 2, btnY + 52);

          if (dt >= 2500) {
            idx += 1;
            phase = 'FIXATION';
            phaseStartMs = nowMs;
          }
        }
      },
      (touchPerfMs, logicalX, logicalY, width, height) => {
        if (finished || idx >= trials.length) return;
        const spec = trials[idx]!;

        // Detect prosaccade reflexive tap on distractor edge
        if (
          (phase === 'DISTRACTOR_120' || phase === 'ARROW_150') &&
          logicalY < height * 0.65
        ) {
          const tappedLeft = logicalX < width / 2;
          if (
            (spec.distractorSide === 'LEFT' && tappedLeft) ||
            (spec.distractorSide === 'RIGHT' && !tappedLeft)
          ) {
            reflexiveErrors += 1;
            idx += 1;
            phase = 'FIXATION';
            phaseStartMs = touchPerfMs;
            return;
          }
        }

        if (phase === 'RESPONSE' && logicalY >= height - 135) {
          const picked: 'UP' | 'DOWN' = logicalX < width / 2 ? 'UP' : 'DOWN';
          if (picked === spec.arrowDir) {
            correctCount += 1;
            correctRts.push(Math.max(100, Math.round(touchPerfMs - arrowOnsetMs)));
          }
          idx += 1;
          phase = 'FIXATION';
          phaseStartMs = touchPerfMs;
        }
      }
    );

    return () => {
      setChronometryHapticsLock(false);
      runner.destroy();
    };
  }, [stage, targetTrials, t]);

  if (stage === 'BRIEFING') {
    return (
      <div className="safe-screen flex flex-col justify-between bg-surface text-ink">
        <div>
          <div className="flex items-center justify-between border-b border-hairline pb-3">
            <span className="clinical-metric text-xs uppercase tracking-wider text-muted">
              {t.protocol.exercises.ANTI_SACCADE.title}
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
            {t.protocol.exercises.ANTI_SACCADE.title}
          </h1>
          <p className="mt-1 text-xs text-muted">
            {t.protocol.exercises.ANTI_SACCADE.subtitle}
          </p>

          <div className="mt-6 border border-hairline bg-elevated p-4 text-sm leading-relaxed">
            {t.protocol.exercises.ANTI_SACCADE.instruction}
          </div>

          <div className="mt-4 flex items-center justify-between border border-hairline px-4 py-3 text-xs">
            <span className="text-muted">{t.welcome.specDurationLabel}</span>
            <span className="clinical-metric font-semibold">
              {targetTrials} {t.common.trialsUnit}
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

  const acc = summary?.accuracyPercent ?? 0;

  return (
    <div className="safe-screen flex flex-col justify-between bg-surface text-ink">
      <div>
        <div className="border-b border-hairline pb-3">
          <span className="clinical-metric text-xs uppercase tracking-wider text-muted">
            {t.protocol.exercises.finishSummaryTitle}
          </span>
        </div>

        <div className="mt-6 border border-hairline bg-elevated p-5">
          <div className="clinical-metric text-4xl font-semibold">{acc}%</div>
          <div className="mt-4 space-y-2 border-t border-hairline pt-4 text-xs">
            <div className="flex justify-between">
              <span className="text-muted">
                {t.protocol.exercises.ANTI_SACCADE.metricAccuracy}
              </span>
              <span className="clinical-metric font-semibold">{acc}%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">
                {t.protocol.exercises.ANTI_SACCADE.metricReflexErrors}
              </span>
              <span className="clinical-metric font-semibold">
                {summary?.reflexiveErrors ?? 0}
              </span>
            </div>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => {
          void onFinish({
            id: `ex-as-${Date.now()}`,
            dayNumber,
            exerciseType: 'ANTI_SACCADE',
            durationSec: summary?.durationSec ?? 85,
            primaryScorePercent: acc,
            metrics: {
              antiSaccadeAccuracyPercent: acc,
              reflexiveErrors: summary?.reflexiveErrors ?? 0,
              medianCorrectAntiRtMs: summary?.medianCorrectAntiRtMs ?? 0,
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
