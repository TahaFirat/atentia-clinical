import React, { useEffect, useRef, useState } from 'react';
import { ChronometryCanvasRunner } from '../engine/ChronometryCanvasRunner';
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

        // Header
        const padX = 24;
        const topY = 28;
        ctx.fillStyle = colors.textPrimary;
        ctx.font = '600 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText('QUIET EYE · FOVEAL FIXATION', padX, topY);

        const remSec = Math.max(0, Math.ceil((totalMs - elapsedMs) / 1000));
        ctx.textAlign = 'right';
        ctx.fillText(`${remSec} ${t.common.secUnit}`, w - padX, topY);

        const progress = Math.min(1, elapsedMs / totalMs);
        ctx.fillStyle = colors.borderHairline;
        ctx.fillRect(padX, topY + 12, w - padX * 2, 2);
        ctx.fillStyle = colors.textPrimary;
        ctx.fillRect(padX, topY + 12, (w - padX * 2) * progress, 2);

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

        // Spawn peripheral scrolling distractors (>110px away from center)
        if (nowMs >= nextDistractorAtMs) {
          const leftSide = Math.random() < 0.5;
          const distW = 46 + Math.random() * 28;
          const distH = 18 + Math.random() * 22;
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

        // Render active distractors
        for (let i = distractors.length - 1; i >= 0; i--) {
          const d = distractors[i]!;
          const age = nowMs - d.bornMs;
          if (age > d.ttlMs) {
            distractors.splice(i, 1);
            continue;
          }
          const curY = d.y + d.vy * age;
          ctx.strokeStyle = colors.textPrimary;
          ctx.lineWidth = 1.25;
          ctx.strokeRect(d.x, curY, d.w, d.h);
          ctx.fillStyle = colors.borderHairline;
          ctx.fillRect(d.x + 6, curY + 6, d.w - 12, 3);
        }

        // Foveal Diamond Verification Pulse every 3000 - 5500ms while holding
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

        // Draw Anchor Reticle (r = 32px)
        ctx.strokeStyle = isHolding ? colors.textPrimary : colors.borderHairline;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(centerX, centerY, 32, 0, Math.PI * 2);
        ctx.stroke();

        // Center Anchor Point (2px radius dot OR 180ms foveal hollow diamond ◇)
        const showDiamond =
          diamondActiveOnsetMs !== null && nowMs - diamondActiveOnsetMs <= 180;

        if (showDiamond) {
          ctx.strokeStyle = colors.textPrimary;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(centerX, centerY - 6);
          ctx.lineTo(centerX + 6, centerY);
          ctx.lineTo(centerX, centerY + 6);
          ctx.lineTo(centerX - 6, centerY);
          ctx.closePath();
          ctx.stroke();
        } else {
          ctx.fillStyle = colors.textPrimary;
          ctx.beginPath();
          ctx.arc(centerX, centerY, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }

        // Hint line
        ctx.fillStyle = colors.textSecondary;
        ctx.font = '400 11px "Inter", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(t.protocol.exercises.QUIET_EYE.releaseVerifyHint, centerX, h - 178, w - 48);

        // Bottom Hold Pad Ring
        const padCenterY = h - 98;
        ctx.fillStyle = isHolding ? colors.bgElevated : colors.bgPrimary;
        ctx.beginPath();
        ctx.arc(centerX, padCenterY, 52, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isHolding ? colors.textPrimary : colors.borderHairline;
        ctx.lineWidth = isHolding ? 2 : 1;
        ctx.stroke();

        ctx.fillStyle = colors.textPrimary;
        ctx.font = '600 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(
          isHolding ? 'LOCKED' : 'HOLD',
          centerX,
          padCenterY + 4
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
      <div className="safe-screen flex flex-col justify-between bg-surface text-ink">
        <div>
          <div className="flex items-center justify-between border-b border-hairline pb-3">
            <span className="clinical-metric text-xs uppercase tracking-wider text-muted">
              {t.protocol.exercises.QUIET_EYE.title}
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
            {t.protocol.exercises.QUIET_EYE.title}
          </h1>
          <p className="mt-1 text-xs text-muted">{t.protocol.exercises.QUIET_EYE.subtitle}</p>

          <div className="mt-6 border border-hairline bg-elevated p-4 text-sm leading-relaxed">
            {t.protocol.exercises.QUIET_EYE.instruction}
          </div>

          <div className="mt-4 flex items-center justify-between border border-hairline px-4 py-3 text-xs">
            <span className="text-muted">{t.welcome.specDurationLabel}</span>
            <span className="clinical-metric font-semibold">
              {targetDurationSec} {t.common.secUnit}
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

  const finalScore = summary
    ? Math.round(
        0.6 * summary.holdStabilityPercent +
          0.4 * summary.fovealHitRatePercent -
          Math.min(20, summary.peripheralFalseAlarms * 4)
      )
    : 85;
  const clampedScore = Math.max(0, Math.min(100, finalScore));

  return (
    <div className="safe-screen flex flex-col justify-between bg-surface text-ink">
      <div>
        <div className="border-b border-hairline pb-3">
          <span className="clinical-metric text-xs uppercase tracking-wider text-muted">
            {t.protocol.exercises.finishSummaryTitle}
          </span>
        </div>

        <div className="mt-6 border border-hairline bg-elevated p-5">
          <div className="clinical-metric text-4xl font-semibold">{clampedScore}%</div>
          <div className="mt-4 space-y-2 border-t border-hairline pt-4 text-xs">
            <div className="flex justify-between">
              <span className="text-muted">{t.protocol.exercises.QUIET_EYE.metricStability}</span>
              <span className="clinical-metric font-semibold">
                {summary?.holdStabilityPercent ?? 0}%
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">{t.protocol.exercises.QUIET_EYE.metricHitRate}</span>
              <span className="clinical-metric font-semibold">
                {summary?.fovealHitRatePercent ?? 100}%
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
        className="w-full bg-actionFill py-4 text-sm font-semibold uppercase tracking-wider text-actionText"
      >
        {t.protocol.exercises.saveAndReturnBtn} →
      </button>
    </div>
  );
};
