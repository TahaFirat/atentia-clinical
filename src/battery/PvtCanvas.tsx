import React, { useEffect, useRef } from 'react';
import { ChronometryCanvasRunner } from '../engine/ChronometryCanvasRunner';
import { generatePvtIsiSequenceMs } from './sequenceGenerators';
import type { RawTrialRecord } from '../types/battery';

interface PvtCanvasProps {
  sessionId: string;
  badgeLabel: string;
  ruleTopText: string;
  ruleBottomText: string;
  falseStartText: string;
  waitText: string;
  touchZoneLabel: string;
  touchZoneSub: string;
  initialHz: number;
  onComplete: (trials: RawTrialRecord[], detectedHz: number) => void;
}

/**
 * Imperative Ultra-Short PVT-B Canvas (25.0s, 8 stratified stimuli, live ms counter, 355ms micro-lapse threshold).
 * Zero React re-renders and zero haptics/audio during measurement.
 */
export const PvtCanvas: React.FC<PvtCanvasProps> = React.memo(
  ({
    sessionId,
    badgeLabel,
    ruleTopText,
    ruleBottomText,
    falseStartText,
    waitText,
    touchZoneLabel,
    touchZoneSub,
    initialHz,
    onComplete,
  }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const onCompleteRef = useRef(onComplete);
    onCompleteRef.current = onComplete;

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const runner = new ChronometryCanvasRunner(canvas);
      const isis = generatePvtIsiSequenceMs();
      const recorded: RawTrialRecord[] = [];

      let blockStartMs: number | null = null;
      let stimIdx = 0;
      let trialRecordCounter = 0;
      let state: 'WAITING_ISI' | 'COUNTER_ACTIVE' | 'FROZEN_FEEDBACK' | 'FALSE_START' =
        'WAITING_ISI';
      let stateStartMs = 0;
      let stimOnsetMs = 0;
      let frozenRtMs = 0;
      let tapFlashUntil = 0;
      let finished = false;

      const finalizePvt = (finalHz: number) => {
        if (finished) return;
        finished = true;
        window.setTimeout(() => {
          onCompleteRef.current(recorded, finalHz || initialHz);
        }, 0);
      };

      runner.start(
        (ctx, w, h, nowMs, hz, colors) => {
          if (blockStartMs === null) {
            blockStartMs = nowMs;
            stateStartMs = nowMs;
          }

          const elapsedMs = nowMs - blockStartMs;
          ctx.fillStyle = colors.bgPrimary;
          ctx.fillRect(0, 0, w, h);

          // Header & Progress
          const padX = 24;
          const topY = 28;
          ctx.fillStyle = colors.textPrimary;
          ctx.font = '600 12px "JetBrains Mono", monospace';
          ctx.textAlign = 'left';
          ctx.fillText(badgeLabel, padX, topY);

          const remSec = Math.max(0, Math.ceil((25000 - elapsedMs) / 1000));
          ctx.textAlign = 'right';
          ctx.fillText(`00:${String(remSec).padStart(2, '0')} s`, w - padX, topY);

          const progress = Math.min(1, elapsedMs / 25000);
          ctx.fillStyle = colors.borderHairline;
          ctx.fillRect(padX, topY + 12, w - padX * 2, 2);
          ctx.fillStyle = colors.textPrimary;
          ctx.fillRect(padX, topY + 12, (w - padX * 2) * progress, 2);

          // Rule cues
          ctx.fillStyle = colors.textPrimary;
          ctx.font = '600 11px "Inter", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(ruleTopText, w / 2, topY + 46);
          ctx.fillStyle = colors.textSecondary;
          ctx.fillText(ruleBottomText, w / 2, topY + 64);

          if ((elapsedMs >= 25000 && state !== 'COUNTER_ACTIVE') || stimIdx >= isis.length) {
            finalizePvt(hz);
            return;
          }
          if (elapsedMs >= 26500) {
            finalizePvt(hz);
            return;
          }

          // Center 160x72px stimulus box
          const boxW = 192;
          const boxH = 80;
          const boxX = (w - boxW) / 2;
          const boxY = h * 0.42 - boxH / 2;

          const currentIsi = isis[stimIdx] ?? 2200;

          if (state === 'WAITING_ISI') {
            if (nowMs - stateStartMs >= currentIsi) {
              state = 'COUNTER_ACTIVE';
              ctx.strokeStyle = colors.textPrimary;
              ctx.lineWidth = 1.5;
              ctx.strokeRect(boxX, boxY, boxW, boxH);

              ctx.fillStyle = colors.textPrimary;
              ctx.font = '600 30px "JetBrains Mono", monospace';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText('000 ms', w / 2, boxY + boxH / 2);
              stimOnsetMs = performance.now();
            } else {
              ctx.strokeStyle = colors.borderHairline;
              ctx.lineWidth = 1;
              ctx.strokeRect(boxX, boxY, boxW, boxH);

              ctx.fillStyle = colors.textSecondary;
              ctx.font = '500 12px "JetBrains Mono", monospace';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(waitText, w / 2, boxY + boxH / 2);
            }
          } else if (state === 'COUNTER_ACTIVE') {
            const liveMs = Math.max(0, Math.floor(nowMs - stimOnsetMs));
            if (liveMs >= 2000) {
              // Auto-timeout at 2000ms
              recorded.push({
                sessionId,
                module: 'PVT_B',
                trialIndex: trialRecordCounter++,
                isCalibration: false,
                stimulusValue: 'PVT_COUNTER',
                trialCondition: 'PVT_STANDARD',
                expectedResponse: 'TAP',
                actualResponse: 'NONE',
                isCorrect: false,
                tOnsetPerfMs: stimOnsetMs,
                tTouchPerfMs: null,
                rtMs: 1500,
                isiMs: currentIsi,
                isAnticipatory: false,
                isMicroLapse: true,
                isOutlierTimeout: true,
                displayRefreshHz: hz || initialHz,
              });
              stimIdx += 1;
              state = 'WAITING_ISI';
              stateStartMs = nowMs;
            } else {
              ctx.strokeStyle = colors.textPrimary;
              ctx.lineWidth = 1.5;
              ctx.strokeRect(boxX, boxY, boxW, boxH);

              ctx.fillStyle =
                liveMs > 355 ? colors.signalDeviation : colors.textPrimary;
              ctx.font = '600 30px "JetBrains Mono", monospace';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(`${String(liveMs).padStart(4, '0')} ms`, w / 2, boxY + boxH / 2);
            }
          } else if (state === 'FROZEN_FEEDBACK') {
            ctx.strokeStyle = colors.textPrimary;
            ctx.lineWidth = 1.5;
            ctx.strokeRect(boxX, boxY, boxW, boxH);

            ctx.fillStyle =
              frozenRtMs > 355 ? colors.signalDeviation : colors.textPrimary;
            ctx.font = '600 30px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`${String(frozenRtMs).padStart(4, '0')} ms`, w / 2, boxY + boxH / 2);

            if (nowMs - stateStartMs >= 350) {
              stimIdx += 1;
              state = 'WAITING_ISI';
              stateStartMs = nowMs;
            }
          } else if (state === 'FALSE_START') {
            ctx.strokeStyle = colors.signalDeviation;
            ctx.lineWidth = 1.5;
            ctx.strokeRect(boxX, boxY, boxW, boxH);

            ctx.fillStyle = colors.signalDeviation;
            ctx.font = '600 14px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(falseStartText, w / 2, boxY + boxH / 2);

            if (nowMs - stateStartMs >= 300) {
              // Restart current ISI cleanly
              state = 'WAITING_ISI';
              stateStartMs = nowMs;
            }
          }

          ctx.textBaseline = 'alphabetic';

          // Bottom Touch Zone
          const padHeight = 136;
          const padTop = h - padHeight - 28;
          ctx.fillStyle = nowMs < tapFlashUntil ? colors.bgElevated : colors.bgPrimary;
          ctx.fillRect(padX, padTop, w - padX * 2, padHeight);
          ctx.strokeStyle =
            nowMs < tapFlashUntil ? colors.textPrimary : colors.borderHairline;
          ctx.lineWidth = 1;
          ctx.strokeRect(padX, padTop, w - padX * 2, padHeight);

          ctx.fillStyle = colors.textPrimary;
          ctx.font = '600 13px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(touchZoneLabel, w / 2, padTop + padHeight / 2 - 4);

          ctx.fillStyle = colors.textSecondary;
          ctx.font = '400 11px "Inter", sans-serif';
          ctx.fillText(touchZoneSub, w / 2, padTop + padHeight / 2 + 16);
        },
        (touchPerfMs) => {
          if (finished) return;
          tapFlashUntil = touchPerfMs + 85;
          const currentIsi = isis[stimIdx] ?? 2200;

          if (state === 'WAITING_ISI') {
            recorded.push({
              sessionId,
              module: 'PVT_B',
              trialIndex: trialRecordCounter++,
              isCalibration: false,
              stimulusValue: 'PVT_COUNTER',
              trialCondition: 'PVT_STANDARD',
              expectedResponse: 'TAP',
              actualResponse: 'FALSE_START',
              isCorrect: false,
              tOnsetPerfMs: stateStartMs,
              tTouchPerfMs: touchPerfMs,
              rtMs: null,
              isiMs: currentIsi,
              isAnticipatory: true,
              isMicroLapse: false,
              isOutlierTimeout: false,
              displayRefreshHz: runner.getEstimatedHz() || initialHz,
            });
            state = 'FALSE_START';
            stateStartMs = touchPerfMs;
            return;
          }

          if (state === 'COUNTER_ACTIVE') {
            const rawRt = Math.round(touchPerfMs - stimOnsetMs);
            if (rawRt < 100) {
              recorded.push({
                sessionId,
                module: 'PVT_B',
                trialIndex: trialRecordCounter++,
                isCalibration: false,
                stimulusValue: 'PVT_COUNTER',
                trialCondition: 'PVT_STANDARD',
                expectedResponse: 'TAP',
                actualResponse: 'FALSE_START',
                isCorrect: false,
                tOnsetPerfMs: stimOnsetMs,
                tTouchPerfMs: touchPerfMs,
                rtMs: rawRt,
                isiMs: currentIsi,
                isAnticipatory: true,
                isMicroLapse: false,
                isOutlierTimeout: false,
                displayRefreshHz: runner.getEstimatedHz() || initialHz,
              });
              state = 'FALSE_START';
              stateStartMs = touchPerfMs;
              return;
            }

            const winsorizedRt = Math.min(1500, rawRt);
            recorded.push({
              sessionId,
              module: 'PVT_B',
              trialIndex: trialRecordCounter++,
              isCalibration: false,
              stimulusValue: 'PVT_COUNTER',
              trialCondition: 'PVT_STANDARD',
              expectedResponse: 'TAP',
              actualResponse: 'TAP',
              isCorrect: rawRt <= 1500,
              tOnsetPerfMs: stimOnsetMs,
              tTouchPerfMs: touchPerfMs,
              rtMs: winsorizedRt,
              isiMs: currentIsi,
              isAnticipatory: false,
              isMicroLapse: rawRt > 355,
              isOutlierTimeout: rawRt > 1500,
              displayRefreshHz: runner.getEstimatedHz() || initialHz,
            });
            frozenRtMs = rawRt;
            state = 'FROZEN_FEEDBACK';
            stateStartMs = touchPerfMs;
          }
        }
      );

      return () => {
        runner.destroy();
      };
    }, [
      sessionId,
      badgeLabel,
      ruleTopText,
      ruleBottomText,
      falseStartText,
      waitText,
      touchZoneLabel,
      touchZoneSub,
      initialHz,
    ]);

    return <canvas ref={canvasRef} className="chronometry-surface" />;
  },
  () => true
);
