import React, { useEffect, useRef } from 'react';
import {
  ChronometryCanvasRunner,
  drawRoundedRect,
} from '../engine/ChronometryCanvasRunner';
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

          const padX = 22;
          const topY = 34;

          ctx.fillStyle = colors.accentPrimary;
          ctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(badgeLabel, padX, topY);

          const remSec = Math.max(0, Math.ceil((25000 - elapsedMs) / 1000));
          ctx.fillStyle = colors.textPrimary;
          ctx.font = '700 15px "JetBrains Mono", monospace';
          ctx.textAlign = 'right';
          ctx.fillText(`00:${String(remSec).padStart(2, '0')} s`, w - padX, topY);

          const progress = Math.min(1, elapsedMs / 25000);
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

          // Rule cues
          ctx.fillStyle = colors.signalOptimal;
          ctx.font = '800 14px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(ruleTopText, w / 2, topY + 52, w - 44);
          ctx.fillStyle = colors.textSecondary;
          ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
          ctx.fillText(ruleBottomText, w / 2, topY + 74, w - 44);

          if ((elapsedMs >= 25000 && state !== 'COUNTER_ACTIVE') || stimIdx >= isis.length) {
            finalizePvt(hz);
            return;
          }
          if (elapsedMs >= 26500) {
            finalizePvt(hz);
            return;
          }

          // Center Rounded Timer Card
          const boxW = Math.min(w - 56, 268);
          const boxH = 128;
          const boxX = (w - boxW) / 2;
          const boxY = h * 0.44 - boxH / 2;

          const currentIsi = isis[stimIdx] ?? 2200;

          if (state === 'WAITING_ISI') {
            if (nowMs - stateStartMs >= currentIsi) {
              state = 'COUNTER_ACTIVE';
              drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 28);
              ctx.fillStyle = colors.signalOptimalSoft;
              ctx.fill();
              ctx.strokeStyle = colors.signalOptimal;
              ctx.lineWidth = 3;
              ctx.stroke();

              ctx.fillStyle = colors.signalOptimal;
              ctx.font = '700 38px "JetBrains Mono", monospace';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText('0000 ms', w / 2, boxY + boxH / 2);
              stimOnsetMs = performance.now();
            } else {
              drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 28);
              ctx.fillStyle = colors.bgCard;
              ctx.fill();
              ctx.strokeStyle = colors.borderHairline;
              ctx.lineWidth = 2;
              ctx.stroke();

              ctx.fillStyle = colors.signalCaution;
              ctx.font = '800 20px "Plus Jakarta Sans", sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(waitText, w / 2, boxY + boxH / 2);
            }
          } else if (state === 'COUNTER_ACTIVE') {
            const liveMs = Math.max(0, Math.floor(nowMs - stimOnsetMs));
            if (liveMs >= 2000) {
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
              const slow = liveMs > 355;
              drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 28);
              ctx.fillStyle = slow ? colors.signalDeviationSoft : colors.signalOptimalSoft;
              ctx.fill();
              ctx.strokeStyle = slow ? colors.signalDeviation : colors.signalOptimal;
              ctx.lineWidth = 3;
              ctx.stroke();

              ctx.fillStyle = slow ? colors.signalDeviation : colors.signalOptimal;
              ctx.font = '700 38px "JetBrains Mono", monospace';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(`${String(liveMs).padStart(4, '0')} ms`, w / 2, boxY + boxH / 2);
            }
          } else if (state === 'FROZEN_FEEDBACK') {
            const slow = frozenRtMs > 355;
            drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 28);
            ctx.fillStyle = colors.bgCard;
            ctx.fill();
            ctx.strokeStyle = slow ? colors.signalCaution : colors.signalOptimal;
            ctx.lineWidth = 3;
            ctx.stroke();

            ctx.fillStyle = slow ? colors.signalCaution : colors.signalOptimal;
            ctx.font = '700 38px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`${String(frozenRtMs)} ms`, w / 2, boxY + boxH / 2);

            if (nowMs - stateStartMs >= 380) {
              stimIdx += 1;
              state = 'WAITING_ISI';
              stateStartMs = nowMs;
            }
          } else if (state === 'FALSE_START') {
            drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 28);
            ctx.fillStyle = colors.signalDeviationSoft;
            ctx.fill();
            ctx.strokeStyle = colors.signalDeviation;
            ctx.lineWidth = 3;
            ctx.stroke();

            ctx.fillStyle = colors.signalDeviation;
            ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(falseStartText, w / 2, boxY + boxH / 2, boxW - 24);

            if (nowMs - stateStartMs >= 450) {
              state = 'WAITING_ISI';
              stateStartMs = nowMs;
            }
          }

          ctx.textBaseline = 'alphabetic';

          // Bottom Tactile Touch Zone
          const padHeight = 132;
          const padTop = h - padHeight - 30;
          const isFlashing = nowMs < tapFlashUntil;
          drawRoundedRect(ctx, padX, padTop, w - padX * 2, padHeight, 24);
          ctx.fillStyle = isFlashing ? colors.signalOptimal : colors.accentPrimary;
          ctx.fill();

          ctx.fillStyle = '#FFFFFF';
          ctx.font = '800 20px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(touchZoneLabel, w / 2, padTop + padHeight / 2 - 4);

          ctx.fillStyle = 'rgba(255,255,255,0.86)';
          ctx.font = '600 13.5px "Plus Jakarta Sans", sans-serif';
          ctx.fillText(touchZoneSub, w / 2, padTop + padHeight / 2 + 20);
        },
        (touchPerfMs) => {
          if (finished) return;
          tapFlashUntil = touchPerfMs + 90;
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
