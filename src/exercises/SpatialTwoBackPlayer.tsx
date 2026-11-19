import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Grid3X3, X } from 'lucide-react';
import {
  ChronometryCanvasRunner,
  drawRoundedRect,
} from '../engine/ChronometryCanvasRunner';
import { normalInverseCdf } from '../engine/math/compositeIndex';
import {
  setChronometryHapticsLock,
  triggerLightClinicalHaptic,
} from '../services/hapticsService';
import { db } from '../db/database';
import { useI18n } from '../i18n/I18nProvider';
import type { ExerciseSessionRecord } from '../types/protocol';

interface SpatialTwoBackPlayerProps {
  dayNumber: number;
  targetTrials: number;
  onFinish: (record: ExerciseSessionRecord) => Promise<void>;
  onCancel: () => void;
}

function generateSpatialNBackPositions(
  totalTrials: number,
  nBack: 2 | 3
): { positions: number[]; isTarget: boolean[] } {
  const targetMatchCount = Math.max(4, Math.round(totalTrials * 0.3));
  const lureCount = Math.max(2, Math.round(totalTrials * 0.1));

  const candidateIndices: number[] = [];
  for (let i = nBack; i < totalTrials; i++) {
    candidateIndices.push(i);
  }

  for (let i = candidateIndices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = candidateIndices[i]!;
    candidateIndices[i] = candidateIndices[j]!;
    candidateIndices[j] = tmp;
  }

  const matchSet = new Set<number>(candidateIndices.slice(0, targetMatchCount));
  const lureSet = new Set<number>(
    candidateIndices.slice(targetMatchCount, targetMatchCount + lureCount)
  );

  const positions: number[] = [];
  const isTarget: boolean[] = [];

  for (let i = 0; i < totalTrials; i++) {
    if (i >= nBack && matchSet.has(i)) {
      positions.push(positions[i - nBack]!);
      isTarget.push(true);
      continue;
    }

    if (i >= 1 && lureSet.has(i)) {
      const lurePos = positions[i - 1]!;
      if (i < nBack || lurePos !== positions[i - nBack]) {
        positions.push(lurePos);
        isTarget.push(false);
        continue;
      }
    }

    const forbidden = i >= nBack ? positions[i - nBack]! : -1;
    const allowed = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((p) => p !== forbidden);
    const chosen = allowed[Math.floor(Math.random() * allowed.length)] ?? 0;
    positions.push(chosen);
    isTarget.push(false);
  }

  return { positions, isTarget };
}

export const SpatialTwoBackPlayer: React.FC<SpatialTwoBackPlayerProps> = ({
  dayNumber,
  targetTrials,
  onFinish,
  onCancel,
}) => {
  const { t } = useI18n();
  const [stage, setStage] = useState<'BRIEFING' | 'ACTIVE' | 'SUMMARY'>('BRIEFING');
  const [threeBackUnlocked, setThreeBackUnlocked] = useState(false);
  const [nBackLevel, setNBackLevel] = useState<2 | 3>(2);
  const [summary, setSummary] = useState<{
    hitCount: number;
    targetTotal: number;
    falseAlarmCount: number;
    omissionCount: number;
    dPrime: number;
    accuracyPercent: number;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const recent = await db.exerciseSessions
          .where('exerciseType')
          .equals('SPATIAL_2BACK')
          .reverse()
          .sortBy('completedAtEpochMs');
        if (
          recent.length >= 2 &&
          (recent[0]?.primaryScorePercent ?? 0) >= 88 &&
          (recent[1]?.primaryScorePercent ?? 0) >= 88
        ) {
          setThreeBackUnlocked(true);
        }
      } catch {
        // Default 2-Back
      }
    })();
  }, []);

  useEffect(() => {
    if (stage !== 'ACTIVE') return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    setChronometryHapticsLock(true);
    const runner = new ChronometryCanvasRunner(canvas);
    const { positions, isTarget } = generateSpatialNBackPositions(targetTrials, nBackLevel);
    const responded: boolean[] = Array<boolean>(targetTrials).fill(false);

    const soaMs = 2800;
    const totalDurationMs = targetTrials * soaMs;
    let startMs: number | null = null;
    let activeIdx = 0;
    let tapFlashUntil = 0;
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
        ctx.fillText(t.protocol.exercises.SPATIAL_2BACK.title, padX, topY);

        const currentStep = Math.min(targetTrials, Math.floor(elapsedMs / soaMs) + 1);
        ctx.fillStyle = colors.textPrimary;
        ctx.font = '700 15px "JetBrains Mono", monospace';
        ctx.textAlign = 'right';
        ctx.fillText(`${currentStep} / ${targetTrials}`, w - padX, topY);

        const progress = Math.min(1, elapsedMs / totalDurationMs);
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

        if (elapsedMs >= totalDurationMs && !finished) {
          finished = true;
          setChronometryHapticsLock(false);
          void triggerLightClinicalHaptic();

          let hitCount = 0;
          let falseAlarmCount = 0;
          let omissionCount = 0;
          let targetTotal = 0;
          let nonTargetTotal = 0;

          for (let i = 0; i < targetTrials; i++) {
            if (isTarget[i]) {
              targetTotal += 1;
              if (responded[i]) hitCount += 1;
              else omissionCount += 1;
            } else {
              nonTargetTotal += 1;
              if (responded[i]) falseAlarmCount += 1;
            }
          }

          const hitRateAdj = (hitCount + 0.5) / (targetTotal + 1);
          const faRateAdj = (falseAlarmCount + 0.5) / (Math.max(1, nonTargetTotal) + 1);
          const dPrime = Number(
            (normalInverseCdf(hitRateAdj) - normalInverseCdf(faRateAdj)).toFixed(2)
          );

          const correctDecisions =
            hitCount + Math.max(0, nonTargetTotal - falseAlarmCount);
          const accuracyPercent = Math.round(
            (correctDecisions / Math.max(1, targetTrials)) * 100
          );

          window.setTimeout(() => {
            setSummary({
              hitCount,
              targetTotal,
              falseAlarmCount,
              omissionCount,
              dPrime,
              accuracyPercent,
            });
            setStage('SUMMARY');
          }, 0);
          return;
        }

        const idx = Math.min(targetTrials - 1, Math.floor(elapsedMs / soaMs));
        const withinMs = elapsedMs - idx * soaMs;
        activeIdx = idx;

        const gridSize = Math.min(w - 64, 276);
        const gap = 8;
        const cellSize = (gridSize - gap * 2) / 3;
        const gridX = (w - gridSize) / 2;
        const gridY = h * 0.42 - gridSize / 2;

        const litCell = withinMs <= 550 ? positions[idx]! : -1;

        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 3; c++) {
            const cellIdx = r * 3 + c;
            const cx = gridX + c * (cellSize + gap);
            const cy = gridY + r * (cellSize + gap);

            drawRoundedRect(ctx, cx, cy, cellSize, cellSize, 16);
            ctx.fillStyle = cellIdx === litCell ? colors.accentPrimary : colors.bgCard;
            ctx.fill();
            ctx.strokeStyle =
              cellIdx === litCell ? colors.accentPrimary : colors.borderHairline;
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
        }

        const btnH = 104;
        const btnY = h - btnH - 32;
        const isTappedForTrial = Boolean(responded[idx]);
        drawRoundedRect(ctx, padX, btnY, w - padX * 2, btnH, 24);
        ctx.fillStyle =
          nowMs < tapFlashUntil || isTappedForTrial
            ? colors.signalOptimal
            : colors.accentPrimary;
        ctx.fill();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 17px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          t.protocol.exercises.SPATIAL_2BACK.matchBtn,
          w / 2,
          btnY + btnH / 2 + 6
        );
      },
      (touchPerfMs, _x, logicalY, _w, height) => {
        if (finished || logicalY < height - 150) return;
        tapFlashUntil = touchPerfMs + 100;
        responded[activeIdx] = true;
      }
    );

    return () => {
      setChronometryHapticsLock(false);
      runner.destroy();
    };
  }, [stage, targetTrials, nBackLevel, t]);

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
              <Grid3X3 className="h-8 w-8" />
            </div>
            <h1 className="mt-4 text-[23px] font-extrabold tracking-tight text-ink">
              {t.protocol.exercises.SPATIAL_2BACK.title}
            </h1>
            <p className="mt-1.5 text-[14px] font-semibold text-muted">
              {t.protocol.exercises.SPATIAL_2BACK.subtitle}
            </p>
            <div className="mt-5 rounded-2xl bg-surface p-4 text-left text-[15px] font-semibold leading-relaxed text-ink">
              {t.protocol.exercises.SPATIAL_2BACK.instruction}
            </div>

            {threeBackUnlocked && (
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setNBackLevel(2)}
                  className={`rounded-xl py-2.5 text-xs font-extrabold ${
                    nBackLevel === 2
                      ? 'bg-accent text-white'
                      : 'border border-hairline bg-surface text-muted'
                  }`}
                >
                  {t.protocol.exercises.SPATIAL_2BACK.mode2Back}
                </button>
                <button
                  type="button"
                  onClick={() => setNBackLevel(3)}
                  className={`rounded-xl py-2.5 text-xs font-extrabold ${
                    nBackLevel === 3
                      ? 'bg-accent text-white'
                      : 'border border-hairline bg-surface text-muted'
                  }`}
                >
                  {t.protocol.exercises.SPATIAL_2BACK.mode3BackUnlocked}
                </button>
              </div>
            )}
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
                {t.protocol.exercises.SPATIAL_2BACK.metricHits}
              </span>
              <span className="clinical-metric font-extrabold text-ink">
                {summary?.hitCount ?? 0} / {summary?.targetTotal ?? 0}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="font-semibold text-muted">
                {t.protocol.exercises.SPATIAL_2BACK.metricDPrime}
              </span>
              <span className="clinical-metric font-extrabold text-ink">
                {summary?.dPrime.toFixed(2) ?? '0.00'}
              </span>
            </div>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => {
          void onFinish({
            id: `ex-nback-${Date.now()}`,
            dayNumber,
            exerciseType: 'SPATIAL_2BACK',
            durationSec: Math.round(targetTrials * 2.8),
            primaryScorePercent: acc,
            metrics: {
              nBackLevel,
              hitCount: summary?.hitCount ?? 0,
              falseAlarmCount: summary?.falseAlarmCount ?? 0,
              omissionCount: summary?.omissionCount ?? 0,
              dPrime: summary?.dPrime ?? 0,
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
