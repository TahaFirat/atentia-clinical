import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Eye, X } from 'lucide-react';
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

interface QuietEyePlayerProps {
  dayNumber: number;
  targetDurationSec: number;
  onFinish: (record: ExerciseSessionRecord) => Promise<void>;
  onCancel: () => void;
}

interface DistractorParticle {
  x: number;
  y: number;
  w: number;
  h: number;
  vy: number;
  bornMs: number;
  ttlMs: number;
}

export const QuietEyePlayer: React.FC<QuietEyePlayerProps> = ({
  dayNumber,
  targetDurationSec,
  onFinish,
  onCancel,
}) => {
  const { t } = useI18n();
  const [stage, setStage] = useState<'BRIEFING' | 'ACTIVE' | 'SUMMARY'>('BRIEFING');
  const [summary, setSummary] = useState<{
    holdStabilityPercent: number;
    fovealHitRatePercent: number;
    peripheralFalseAlarms: number;
    meanDetectionRtMs: number;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (stage !== 'ACTIVE') return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    setChronometryHapticsLock(true);
    const runner = new ChronometryCanvasRunner(canvas);
    const totalMs = targetDurationSec * 1000;

    let startMs: number | null = null;
    let prevFrameMs: number | null = null;
    let heldAccumulatedMs = 0;
    let isHolding = false;
    let finished = false;

    const distractors: DistractorParticle[] = [];
    let nextDistractorAtMs = 950;
    let nextDiamondAtMs = 3400;
    let diamondActiveOnsetMs: number | null = null;
    let diamondVerifiedThisPulse = false;
    let totalDiamondsShown = 0;
    let fovealHits = 0;
    let peripheralFalseAlarms = 0;
    const hitRts: number[] = [];

    runner.start(
      (ctx, w, h, nowMs, _hz, colors) => {
        if (startMs === null) {
          startMs = nowMs;
          prevFrameMs = nowMs;
          nextDistractorAtMs = nowMs + 1000;
          nextDiamondAtMs = nowMs + 3400;
        }

        const dt = prevFrameMs !== null ? Math.min(50, Math.max(0, nowMs - prevFrameMs)) : 16;
        prevFrameMs = nowMs;
        if (isHolding) {
          heldAccumulatedMs += dt;
        }

        const elapsedMs = nowMs - startMs;
        ctx.fillStyle = colors.bgPrimary;
        ctx.fillRect(0, 0, w, h);

        const padX = 22;
        const topY = 34;
        ctx.fillStyle = colors.accentPrimary;
        ctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(t.protocol.exercises.QUIET_EYE.title, padX, topY);

        const remSec = Math.max(0, Math.ceil((totalMs - elapsedMs) / 1000));
        ctx.fillStyle = colors.textPrimary;
        ctx.font = '700 15px "JetBrains Mono", monospace';
        ctx.textAlign = 'right';
        ctx.fillText(`${remSec} ${t.common.secUnit}`, w - padX, topY);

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
          setChronometryHapticsLock(false);
          void triggerLightClinicalHaptic();

          const holdStabilityPercent = Math.min(
            100,
            Math.round((heldAccumulatedMs / Math.max(1, totalMs)) * 100)
          );
          const fovealHitRatePercent =
            totalDiamondsShown > 0
              ? Math.round((fovealHits / totalDiamondsShown) * 100)
              : 100;
          const meanDetectionRtMs =
            hitRts.length > 0
              ? Math.round(hitRts.reduce((a, b) => a + b, 0) / hitRts.length)
              : 0;

          window.setTimeout(() => {
            setSummary({
              holdStabilityPercent,
              fovealHitRatePercent,
              peripheralFalseAlarms,
              meanDetectionRtMs,
            });
            setStage('SUMMARY');
          }, 0);
          return;
        }

        const centerX = w / 2;
        const centerY = h * 0.42;

        if (nowMs >= nextDistractorAtMs) {
          const leftSide = Math.random() < 0.5;
          const distW = 46 + Math.random() * 28;
          const distH = 20 + Math.random() * 22;
          const minX = leftSide ? 18 : Math.min(w - distW - 18, centerX + 115);
          const maxX = leftSide ? Math.max(20, centerX - 115 - distW) : w - distW - 18;
          const spawnX = minX + Math.random() * Math.max(4, maxX - minX);
          distractors.push({
            x: spawnX,
            y: h * 0.68,
            w: distW,
            h: distH,
            vy: -0.22 - Math.random() * 0.16,
            bornMs: nowMs,
            ttlMs: 1400,
          });
          nextDistractorAtMs = nowMs + 900 + Math.random() * 700;
        }

        for (let i = distractors.length - 1; i >= 0; i--) {
          const d = distractors[i]!;
          const age = nowMs - d.bornMs;
          if (age > d.ttlMs) {
            distractors.splice(i, 1);
            continue;
          }
          const curY = d.y + d.vy * age;
          drawRoundedRect(ctx, d.x, curY, d.w, d.h, 8);
          ctx.fillStyle = colors.bgCard;
          ctx.fill();
          ctx.strokeStyle = colors.borderHairline;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }

        if (diamondActiveOnsetMs === null && nowMs >= nextDiamondAtMs) {
          if (isHolding) {
            diamondActiveOnsetMs = nowMs;
            diamondVerifiedThisPulse = false;
            totalDiamondsShown += 1;
          } else {
            nextDiamondAtMs = nowMs + 800;
          }
        }

        if (diamondActiveOnsetMs !== null && nowMs - diamondActiveOnsetMs > 650) {
          diamondActiveOnsetMs = null;
          nextDiamondAtMs = nowMs + 3000 + Math.random() * 2500;
        }

        ctx.strokeStyle = isHolding ? colors.accentPrimary : colors.borderHairline;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(centerX, centerY, 42, 0, Math.PI * 2);
        ctx.stroke();

        const showDiamond =
          diamondActiveOnsetMs !== null && nowMs - diamondActiveOnsetMs <= 220;

        if (showDiamond) {
          ctx.strokeStyle = colors.signalOptimal;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(centerX, centerY - 9);
          ctx.lineTo(centerX + 9, centerY);
          ctx.lineTo(centerX, centerY + 9);
          ctx.lineTo(centerX - 9, centerY);
          ctx.closePath();
          ctx.stroke();
        } else {
          ctx.fillStyle = colors.accentPrimary;
          ctx.beginPath();
          ctx.arc(centerX, centerY, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = colors.textSecondary;
        ctx.font = '600 13.5px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          t.protocol.exercises.QUIET_EYE.releaseVerifyHint,
          centerX,
          h - 186,
          w - 44
        );

        const padCenterY = h - 98;
        ctx.fillStyle = isHolding ? colors.signalOptimal : colors.accentPrimary;
        ctx.beginPath();
        ctx.arc(centerX, padCenterY, 56, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 13px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          isHolding ? 'ODAKLANDI' : t.protocol.exercises.QUIET_EYE.holdPadLabel,
          centerX,
          padCenterY + 5
        );
      },
      (_touchPerfMs, _x, y, _w, height) => {
        if (y >= height - 175) {
          isHolding = true;
        } else {
          peripheralFalseAlarms += 1;
        }
      },
      (releasePerfMs) => {
        if (isHolding) {
          isHolding = false;
          if (
            diamondActiveOnsetMs !== null &&
            !diamondVerifiedThisPulse &&
            releasePerfMs - diamondActiveOnsetMs <= 650
          ) {
            diamondVerifiedThisPulse = true;
            fovealHits += 1;
            hitRts.push(Math.max(80, Math.round(releasePerfMs - diamondActiveOnsetMs)));
          }
        }
      }
    );

    return () => {
      setChronometryHapticsLock(false);
      runner.destroy();
    };
  }, [stage, targetDurationSec, t]);

  if (stage === 'BRIEFING') {
    return (
      <div className="safe-screen mx-auto flex max-w-lg flex-col justify-between bg-surface text-ink">
        <div>
          <div className="flex items-center justify-between pb-3">
            <span className="rounded-full bg-accentSoft px-3.5 py-1.5 text-xs font-bold text-accent">
              {targetDurationSec} {t.common.secUnit}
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
              <Eye className="h-8 w-8" />
            </div>
            <h1 className="mt-4 text-[23px] font-extrabold tracking-tight text-ink">
              {t.protocol.exercises.QUIET_EYE.title}
            </h1>
            <p className="mt-1.5 text-[14px] font-semibold text-muted">
              {t.protocol.exercises.QUIET_EYE.subtitle}
            </p>
            <div className="mt-5 rounded-2xl bg-surface p-4 text-left text-[15px] font-semibold leading-relaxed text-ink">
              {t.protocol.exercises.QUIET_EYE.instruction}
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

  const finalScore = summary
    ? Math.round(
        0.6 * summary.holdStabilityPercent +
          0.4 * summary.fovealHitRatePercent -
          Math.min(20, summary.peripheralFalseAlarms * 4)
      )
    : 85;
  const clampedScore = Math.max(0, Math.min(100, finalScore));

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
            %{clampedScore}
          </div>
          <div className="mt-5 space-y-2.5 border-t border-hairline pt-4 text-[14px]">
            <div className="flex justify-between">
              <span className="font-semibold text-muted">
                {t.protocol.exercises.QUIET_EYE.metricStability}
              </span>
              <span className="clinical-metric font-extrabold text-ink">
                %{summary?.holdStabilityPercent ?? 0}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="font-semibold text-muted">
                {t.protocol.exercises.QUIET_EYE.metricHitRate}
              </span>
              <span className="clinical-metric font-extrabold text-ink">
                %{summary?.fovealHitRatePercent ?? 100}
              </span>
            </div>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => {
          void onFinish({
            id: `ex-qe-${Date.now()}`,
            dayNumber,
            exerciseType: 'QUIET_EYE',
            durationSec: targetDurationSec,
            primaryScorePercent: clampedScore,
            metrics: {
              holdStabilityPercent: summary?.holdStabilityPercent ?? 0,
              fovealHitRatePercent: summary?.fovealHitRatePercent ?? 100,
              peripheralFalseAlarms: summary?.peripheralFalseAlarms ?? 0,
              meanDetectionRtMs: summary?.meanDetectionRtMs ?? 0,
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
