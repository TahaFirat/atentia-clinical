import React, { useEffect, useRef, useState } from 'react';
import { ChronometryCanvasRunner } from '../engine/ChronometryCanvasRunner';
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

  // Check if user's last 2 Spatial 2-Back sessions achieved >= 88% to unlock optional 3-Back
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

        const padX = 24;
        const topY = 28;
        ctx.fillStyle = colors.textPrimary;
        ctx.font = '600 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`SPATIAL ${nBackLevel}-BACK · WORKING MEMORY`, padX, topY);

        const currentStep = Math.min(targetTrials, Math.floor(elapsedMs / soaMs) + 1);
        ctx.textAlign = 'right';
        ctx.fillText(`${currentStep} / ${targetTrials}`, w - padX, topY);

        const progress = Math.min(1, elapsedMs / totalDurationMs);
        ctx.fillStyle = colors.borderHairline;
        ctx.fillRect(padX, topY + 12, w - padX * 2, 2);
        ctx.fillStyle = colors.textPrimary;
        ctx.fillRect(padX, topY + 12, (w - padX * 2) * progress, 2);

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

          // Log-linear Hautus (1995) adjustment for SDT d'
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

        // Draw 3x3 Grid
        const gridSize = Math.min(w - 72, 264);
        const cellSize = gridSize / 3;
        const gridX = (w - gridSize) / 2;
        const gridY = h * 0.42 - gridSize / 2;

        const litCell = withinMs <= 500 ? positions[idx]! : -1;

        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 3; c++) {
            const cellIdx = r * 3 + c;
            const cx = gridX + c * cellSize;
            const cy = gridY + r * cellSize;

            if (cellIdx === litCell) {
              ctx.fillStyle = colors.textPrimary;
              ctx.fillRect(cx + 4, cy + 4, cellSize - 8, cellSize - 8);
            }
            ctx.strokeStyle = colors.borderHairline;
            ctx.lineWidth = 1;
            ctx.strokeRect(cx, cy, cellSize, cellSize);
          }
        }

        // Bottom Match Button
        const btnH = 88;
        const btnY = h - btnH - 32;
        const isTappedForTrial = Boolean(responded[idx]);
        ctx.fillStyle =
          nowMs < tapFlashUntil || isTappedForTrial
            ? colors.bgElevated
            : colors.bgPrimary;
        ctx.fillRect(padX, btnY, w - padX * 2, btnH);
        ctx.strokeStyle = isTappedForTrial ? colors.textPrimary : colors.borderHairline;
        ctx.lineWidth = isTappedForTrial ? 1.5 : 1;
        ctx.strokeRect(padX, btnY, w - padX * 2, btnH);

        ctx.fillStyle = colors.textPrimary;
        ctx.font = '600 13px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(
          `${nBackLevel}-BACK · ${t.protocol.exercises.SPATIAL_2BACK.matchBtn}`,
          w / 2,
          btnY + btnH / 2 + 4
        );
      },
      (touchPerfMs, _x, logicalY, _w, height) => {
        if (finished || logicalY < height - 140) return;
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
      <div className="safe-screen flex flex-col justify-between bg-surface text-ink">
        <div>
          <div className="flex items-center justify-between border-b border-hairline pb-3">
            <span className="clinical-metric text-xs uppercase tracking-wider text-muted">
              {t.protocol.exercises.SPATIAL_2BACK.title}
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
            {t.protocol.exercises.SPATIAL_2BACK.title}
          </h1>
          <p className="mt-1 text-xs text-muted">
            {t.protocol.exercises.SPATIAL_2BACK.subtitle}
          </p>

          <div className="mt-6 border border-hairline bg-elevated p-4 text-sm leading-relaxed">
            {t.protocol.exercises.SPATIAL_2BACK.instruction}
          </div>

          {threeBackUnlocked && (
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setNBackLevel(2)}
                className={`border py-2.5 text-xs font-semibold ${
                  nBackLevel === 2
                    ? 'border-ink bg-actionFill text-actionText'
                    : 'border-hairline text-muted'
                }`}
              >
                {t.protocol.exercises.SPATIAL_2BACK.mode2Back}
              </button>
              <button
                type="button"
                onClick={() => setNBackLevel(3)}
                className={`border py-2.5 text-xs font-semibold ${
                  nBackLevel === 3
                    ? 'border-ink bg-actionFill text-actionText'
                    : 'border-hairline text-muted'
                }`}
              >
                {t.protocol.exercises.SPATIAL_2BACK.mode3BackUnlocked}
              </button>
            </div>
          )}

          <div className="mt-4 flex items-center justify-between border border-hairline px-4 py-3 text-xs">
            <span className="text-muted">{t.welcome.specDurationLabel}</span>
            <span className="clinical-metric font-semibold">
              {targetTrials} {t.common.trialsUnit} (~{Math.round(targetTrials * 2.8)}{' '}
              {t.common.secUnit})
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
                {t.protocol.exercises.SPATIAL_2BACK.metricDPrime}
              </span>
              <span className="clinical-metric font-semibold">
                {summary?.dPrime.toFixed(2) ?? '0.00'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">
                {t.protocol.exercises.SPATIAL_2BACK.metricHits}
              </span>
              <span className="clinical-metric font-semibold">
                {summary?.hitCount ?? 0} / {summary?.targetTotal ?? 0}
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
        className="w-full bg-actionFill py-4 text-sm font-semibold uppercase tracking-wider text-actionText"
      >
        {t.protocol.exercises.saveAndReturnBtn} →
      </button>
    </div>
  );
};
