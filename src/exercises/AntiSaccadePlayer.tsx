import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, ShieldAlert, X } from 'lucide-react';
import {
  ChronometryCanvasRunner,
  drawRoundedRect,
} from '../engine/ChronometryCanvasRunner';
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

        const padX = 22;
        const topY = 34;
        ctx.fillStyle = colors.accentPrimary;
        ctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(t.protocol.exercises.ANTI_SACCADE.title, padX, topY);

        ctx.fillStyle = colors.textPrimary;
        ctx.font = '700 15px "JetBrains Mono", monospace';
        ctx.textAlign = 'right';
        ctx.fillText(
          `${Math.min(targetTrials, idx + 1)} / ${targetTrials}`,
          w - padX,
          topY
        );

        const progress = Math.min(1, idx / Math.max(1, targetTrials));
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

        if (idx >= trials.length) {
          completeSession(nowMs);
          return;
        }

        const spec = trials[idx]!;
        const centerY = h * 0.44;
        const leftEdgeX = w * 0.16;
        const rightEdgeX = w * 0.84;
        const distractorX = spec.distractorSide === 'LEFT' ? leftEdgeX : rightEdgeX;
        const targetX = spec.distractorSide === 'LEFT' ? rightEdgeX : leftEdgeX;

        const dt = nowMs - phaseStartMs;

        if (phase === 'FIXATION') {
          ctx.strokeStyle = colors.accentPrimary;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(w / 2 - 14, centerY);
          ctx.lineTo(w / 2 + 14, centerY);
          ctx.moveTo(w / 2, centerY - 14);
          ctx.lineTo(w / 2, centerY + 14);
          ctx.stroke();

          if (dt >= spec.fixationMs) {
            phase = 'GAP_200';
            phaseStartMs = nowMs;
          }
        } else if (phase === 'GAP_200') {
          if (dt >= 200) {
            phase = 'DISTRACTOR_120';
            phaseStartMs = nowMs;
          }
        } else if (phase === 'DISTRACTOR_120') {
          drawRoundedRect(ctx, distractorX - 28, centerY - 28, 56, 56, 14);
          ctx.fillStyle = colors.signalDeviationSoft;
          ctx.fill();
          ctx.strokeStyle = colors.signalDeviation;
          ctx.lineWidth = 3.5;
          ctx.stroke();

          if (dt >= 120) {
            phase = 'ARROW_150';
            phaseStartMs = nowMs;
            arrowOnsetMs = performance.now();
          }
        } else if (phase === 'ARROW_150') {
          ctx.fillStyle = colors.textPrimary;
          ctx.font = '800 34px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(spec.arrowDir === 'UP' ? '↑' : '↓', targetX, centerY);
          ctx.textBaseline = 'alphabetic';

          if (dt >= 170) {
            phase = 'RESPONSE';
            phaseStartMs = nowMs;
          }
        } else if (phase === 'RESPONSE') {
          drawRoundedRect(ctx, targetX - 24, centerY - 24, 48, 48, 12);
          ctx.fillStyle = colors.bgCard;
          ctx.fill();
          ctx.strokeStyle = colors.borderHairline;
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.fillStyle = colors.textSecondary;
          ctx.font = '700 18px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('?', targetX, centerY);
          ctx.textBaseline = 'alphabetic';

          ctx.fillStyle = colors.textPrimary;
          ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
          ctx.fillText(t.protocol.exercises.ANTI_SACCADE.chooseArrowPrompt, w / 2, h - 156);

          const gap = 14;
          const btnW = (w - padX * 2 - gap) / 2;
          const btnH = 100;
          const btnY = h - btnH - 32;

          drawRoundedRect(ctx, padX, btnY, btnW, btnH, 22);
          ctx.fillStyle = colors.bgCard;
          ctx.fill();
          ctx.strokeStyle = colors.accentPrimary;
          ctx.lineWidth = 2.5;
          ctx.stroke();

          drawRoundedRect(ctx, padX + btnW + gap, btnY, btnW, btnH, 22);
          ctx.fillStyle = colors.bgCard;
          ctx.fill();
          ctx.strokeStyle = colors.accentPrimary;
          ctx.lineWidth = 2.5;
          ctx.stroke();

          ctx.fillStyle = colors.accentPrimary;
          ctx.font = '800 34px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText('↑', padX + btnW / 2, btnY + 62);
          ctx.fillText('↓', padX + btnW + gap + btnW / 2, btnY + 62);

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

        if (phase === 'RESPONSE' && logicalY >= height - 145) {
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
      <div className="safe-screen mx-auto flex max-w-lg flex-col justify-between bg-surface text-ink">
        <div>
          <div className="flex items-center justify-between pb-3">
            <span className="rounded-full bg-accentSoft px-3.5 py-1.5 text-xs font-bold text-accent">
              {targetTrials} {t.common.trialsUnit}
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
              <ShieldAlert className="h-8 w-8" />
            </div>
            <h1 className="mt-4 text-[23px] font-extrabold tracking-tight text-ink">
              {t.protocol.exercises.ANTI_SACCADE.title}
            </h1>
            <p className="mt-1.5 text-[14px] font-semibold text-muted">
              {t.protocol.exercises.ANTI_SACCADE.subtitle}
            </p>
            <div className="mt-5 rounded-2xl bg-surface p-4 text-left text-[15px] font-semibold leading-relaxed text-ink">
              {t.protocol.exercises.ANTI_SACCADE.instruction}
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

  const acc = summary?.accuracyPercent ?? 0;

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
            %{acc}
          </div>
          <div className="mt-5 space-y-2.5 border-t border-hairline pt-4 text-[14px]">
            <div className="flex justify-between">
              <span className="font-semibold text-muted">
                {t.protocol.exercises.ANTI_SACCADE.metricAccuracy}
              </span>
              <span className="clinical-metric font-extrabold text-ink">%{acc}</span>
            </div>
            <div className="flex justify-between">
              <span className="font-semibold text-muted">
                {t.protocol.exercises.ANTI_SACCADE.metricReflexErrors}
              </span>
              <span className="clinical-metric font-extrabold text-ink">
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
        className="primary-cta flex w-full items-center justify-center gap-2 py-4 text-[16px] font-extrabold"
      >
        <span>{t.protocol.exercises.saveAndReturnBtn}</span>
        <ArrowRight className="h-5 w-5" />
      </button>
    </div>
  );
};
