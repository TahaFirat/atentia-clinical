import React, { useEffect, useRef } from 'react';
import {
  ChronometryCanvasRunner,
  drawRoundedRect,
} from '../engine/ChronometryCanvasRunner';
import { generateSartSequence, generateWarmupIsisMs } from './sequenceGenerators';
import type { RawTrialRecord } from '../types/battery';

interface WarmupCanvasProps {
  sessionId: string;
  badgeLabel: string;
  instructionText: string;
  touchZoneLabel: string;
  onComplete: (warmupTrials: RawTrialRecord[], detectedHz: number) => void;
}

export const WarmupCanvas: React.FC<WarmupCanvasProps> = React.memo(
  ({ sessionId, badgeLabel, instructionText, touchZoneLabel, onComplete }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const onCompleteRef = useRef(onComplete);
    onCompleteRef.current = onComplete;

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const runner = new ChronometryCanvasRunner(canvas);
      const isis = generateWarmupIsisMs();
      const recorded: RawTrialRecord[] = [];

      let startMs: number | null = null;
      let trialIdx = 0;
      let phase: 'ISI' | 'STIMULUS' | 'DONE' = 'ISI';
      let phaseStartMs = 0;
      let stimOnsetMs = 0;
      let tapFlashUntil = 0;
      let finished = false;
      let destroyed = false;
      let completeTimerId: number | null = null;

      runner.start(
        (ctx, w, h, nowMs, hz, colors) => {
          if (startMs === null) {
            startMs = nowMs;
            phaseStartMs = nowMs;
          }

          const totalElapsed = nowMs - startMs;
          ctx.fillStyle = colors.bgPrimary;
          ctx.fillRect(0, 0, w, h);

          const padX = 22;
          const topY = 34;

          // Header badge & timer
          ctx.fillStyle = colors.accentPrimary;
          ctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(badgeLabel, padX, topY);

          const remainingSec = Math.max(0, (4000 - totalElapsed) / 1000).toFixed(1);
          ctx.fillStyle = colors.textPrimary;
          ctx.font = '700 14px "JetBrains Mono", monospace';
          ctx.textAlign = 'right';
          ctx.fillText(`${remainingSec}s · ${hz}Hz`, w - padX, topY);

          // Rounded Progress Bar
          const progress = Math.min(1, totalElapsed / 4000);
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

          // Instruction Pill
          ctx.fillStyle = colors.textPrimary;
          ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(instructionText, w / 2, topY + 56, w - 44);

          const centerY = h * 0.44;
          drawRoundedRect(ctx, w / 2 - 96, centerY - 96, 192, 192, 36);
          ctx.fillStyle = colors.bgCard;
          ctx.fill();
          ctx.strokeStyle = colors.borderHairline;
          ctx.lineWidth = 1.5;
          ctx.stroke();

          if (!finished && !destroyed) {
            if (trialIdx >= isis.length || totalElapsed >= 4000) {
              phase = 'DONE';
              finished = true;
              const finalHz = runner.getEstimatedHz();
              completeTimerId = window.setTimeout(() => {
                completeTimerId = null;
                if (destroyed) return;
                onCompleteRef.current(recorded, finalHz);
              }, 0);
            } else if (phase === 'ISI') {
              const targetIsi = isis[trialIdx] ?? 850;
              if (nowMs - phaseStartMs >= targetIsi) {
                phase = 'STIMULUS';
                ctx.fillStyle = colors.accentPrimary;
                ctx.beginPath();
                ctx.arc(w / 2, centerY, 44, 0, Math.PI * 2);
                ctx.fill();
                stimOnsetMs = performance.now();
              } else {
                ctx.strokeStyle = colors.borderHairline;
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.arc(w / 2, centerY, 44, 0, Math.PI * 2);
                ctx.stroke();
              }
            } else if (phase === 'STIMULUS') {
              ctx.fillStyle = colors.accentPrimary;
              ctx.beginPath();
              ctx.arc(w / 2, centerY, 44, 0, Math.PI * 2);
              ctx.fill();

              if (nowMs - stimOnsetMs > 650) {
                recorded.push({
                  sessionId,
                  module: 'CALIBRATION',
                  trialIndex: trialIdx,
                  isCalibration: true,
                  stimulusValue: 'WARMUP_CIRCLE',
                  trialCondition: 'WARMUP',
                  expectedResponse: 'TAP',
                  actualResponse: 'NONE',
                  isCorrect: false,
                  tOnsetPerfMs: stimOnsetMs,
                  tTouchPerfMs: null,
                  rtMs: null,
                  isAnticipatory: false,
                  isMicroLapse: false,
                  isOutlierTimeout: true,
                  displayRefreshHz: hz,
                });
                trialIdx += 1;
                phase = 'ISI';
                phaseStartMs = nowMs;
              }
            }
          }

          // Bottom Tactile Touch Button
          const padHeight = 128;
          const padTop = h - padHeight - 30;
          const isFlashing = nowMs < tapFlashUntil;
          drawRoundedRect(ctx, padX, padTop, w - padX * 2, padHeight, 24);
          ctx.fillStyle = isFlashing ? colors.signalOptimal : colors.accentPrimary;
          ctx.fill();

          ctx.fillStyle = '#FFFFFF';
          ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(touchZoneLabel, w / 2, padTop + padHeight / 2 + 6);
        },
        (touchPerfMs) => {
          tapFlashUntil = touchPerfMs + 95;
          if (phase === 'STIMULUS' && !finished) {
            const rtMs = Math.max(0, touchPerfMs - stimOnsetMs);
            recorded.push({
              sessionId,
              module: 'CALIBRATION',
              trialIndex: trialIdx,
              isCalibration: true,
              stimulusValue: 'WARMUP_CIRCLE',
              trialCondition: 'WARMUP',
              expectedResponse: 'TAP',
              actualResponse: 'TAP',
              isCorrect: true,
              tOnsetPerfMs: stimOnsetMs,
              tTouchPerfMs: touchPerfMs,
              rtMs,
              isAnticipatory: rtMs < 100,
              isMicroLapse: false,
              isOutlierTimeout: false,
              displayRefreshHz: runner.getEstimatedHz(),
            });
            trialIdx += 1;
            phase = 'ISI';
            phaseStartMs = touchPerfMs;
          }
        }
      );

      return () => {
        destroyed = true;
        if (completeTimerId !== null) {
          window.clearTimeout(completeTimerId);
          completeTimerId = null;
        }
        runner.destroy();
      };
    }, [sessionId, badgeLabel, instructionText, touchZoneLabel]);

    return <canvas ref={canvasRef} className="chronometry-surface" />;
  },
  () => true
);

interface SartCanvasProps {
  sessionId: string;
  badgeLabel: string;
  ruleTopText: string;
  ruleBottomText: string;
  touchZoneLabel: string;
  touchZoneSub: string;
  initialHz: number;
  onComplete: (trials: RawTrialRecord[], detectedHz: number) => void;
}

export const SartCanvas: React.FC<SartCanvasProps> = React.memo(
  ({
    sessionId,
    badgeLabel,
    ruleTopText,
    ruleBottomText,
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
      const sequence = generateSartSequence();
      const trialRecords: Array<{
        onsetRecorded: boolean;
        tOnsetPerfMs: number;
        tTouchPerfMs: number | null;
        tapped: boolean;
      }> = sequence.map(() => ({
        onsetRecorded: false,
        tOnsetPerfMs: 0,
        tTouchPerfMs: null,
        tapped: false,
      }));

      let blockStartMs: number | null = null;
      let activeIndex = -1;
      let tapFlashUntil = 0;
      let finished = false;
      let destroyed = false;
      let completeTimerId: number | null = null;

      const finalizeSart = (finalHz: number) => {
        if (finished || destroyed) return;
        finished = true;
        const output: RawTrialRecord[] = sequence.map((item, idx) => {
          const state = trialRecords[idx]!;
          const tapped = state.tapped && state.tTouchPerfMs !== null;
          const rtMs =
            tapped && state.tTouchPerfMs !== null
              ? Math.round(state.tTouchPerfMs - state.tOnsetPerfMs)
              : null;
          const isAnticipatory = rtMs !== null && rtMs < 100;
          const validWindowTap = tapped && rtMs !== null && rtMs >= 100 && rtMs <= 1000;
          const isCorrect = item.isNoGo ? !validWindowTap : validWindowTap;

          return {
            sessionId,
            module: 'SART',
            trialIndex: idx,
            isCalibration: false,
            stimulusValue: item.digit,
            stimulusFontSizePx: item.fontSizePx,
            trialCondition: item.condition,
            expectedResponse: item.expectedResponse,
            actualResponse: tapped ? 'TAP' : 'NONE',
            isCorrect,
            tOnsetPerfMs: state.tOnsetPerfMs,
            tTouchPerfMs: state.tTouchPerfMs,
            rtMs,
            isAnticipatory,
            isMicroLapse: false,
            isOutlierTimeout: !item.isNoGo && !tapped,
            displayRefreshHz: finalHz || initialHz,
          };
        });

        completeTimerId = window.setTimeout(() => {
          completeTimerId = null;
          if (destroyed) return;
          onCompleteRef.current(output, finalHz || initialHz);
        }, 0);
      };

      runner.start(
        (ctx, w, h, nowMs, hz, colors) => {
          if (blockStartMs === null) {
            blockStartMs = nowMs;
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

          // Dual Color-Coded Rule Pills
          const pillY = topY + 34;
          const gap = 10;
          const pillW = (w - padX * 2 - gap) / 2;
          drawRoundedRect(ctx, padX, pillY, pillW, 38, 12);
          ctx.fillStyle = colors.signalOptimalSoft;
          ctx.fill();
          ctx.fillStyle = colors.signalOptimal;
          ctx.font = '800 12.5px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(ruleTopText, padX + pillW / 2, pillY + 24, pillW - 12);

          drawRoundedRect(ctx, padX + pillW + gap, pillY, pillW, 38, 12);
          ctx.fillStyle = colors.signalDeviationSoft;
          ctx.fill();
          ctx.fillStyle = colors.signalDeviation;
          ctx.font = '800 12.5px "Plus Jakarta Sans", sans-serif';
          ctx.fillText(
            ruleBottomText,
            padX + pillW + gap + pillW / 2,
            pillY + 24,
            pillW - 12
          );

          if (elapsedMs >= 25000) {
            finalizeSart(hz);
            return;
          }

          const currentIdx = Math.min(24, Math.floor(elapsedMs / 1000));
          const withinTrialMs = elapsedMs - currentIdx * 1000;
          activeIndex = currentIdx;

          const item = sequence[currentIdx]!;
          const rec = trialRecords[currentIdx]!;
          const centerY = h * 0.46;

          // Stimulus Stage Card
          drawRoundedRect(ctx, w / 2 - 104, centerY - 104, 208, 208, 36);
          ctx.fillStyle = colors.bgCard;
          ctx.fill();
          ctx.strokeStyle = colors.borderHairline;
          ctx.lineWidth = 1.5;
          ctx.stroke();

          if (withinTrialMs <= 250) {
            ctx.fillStyle = colors.textPrimary;
            ctx.font = `700 ${item.fontSizePx}px "JetBrains Mono", monospace`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(item.digit, w / 2, centerY);

            if (!rec.onsetRecorded) {
              rec.tOnsetPerfMs = performance.now();
              rec.onsetRecorded = true;
            }
          } else {
            if (!rec.onsetRecorded) {
              rec.tOnsetPerfMs = blockStartMs + currentIdx * 1000;
              rec.onsetRecorded = true;
            }
            ctx.strokeStyle = colors.borderHairline;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(w / 2, centerY, 26, 0, Math.PI * 2);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(w / 2 - 9, centerY);
            ctx.lineTo(w / 2 + 9, centerY);
            ctx.moveTo(w / 2, centerY - 9);
            ctx.lineTo(w / 2, centerY + 9);
            ctx.stroke();
          }

          ctx.textBaseline = 'alphabetic';

          // Bottom Tactile Touch Pad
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
          if (finished || destroyed || activeIndex < 0 || activeIndex >= 25) return;
          const currRec = trialRecords[activeIndex]!;

          if (activeIndex > 0 && currRec.onsetRecorded) {
            const currDelta = touchPerfMs - currRec.tOnsetPerfMs;
            const prevRec = trialRecords[activeIndex - 1]!;
            const prevDelta = touchPerfMs - prevRec.tOnsetPerfMs;
            if (
              !prevRec.tapped &&
              prevRec.onsetRecorded &&
              currDelta < 80 &&
              prevDelta >= 0 &&
              prevDelta <= 1000
            ) {
              prevRec.tapped = true;
              prevRec.tTouchPerfMs = touchPerfMs;
              tapFlashUntil = touchPerfMs + 90;
              return;
            }
          }

          if (!currRec.tapped && currRec.onsetRecorded) {
            const delta = touchPerfMs - currRec.tOnsetPerfMs;
            if (delta >= -5 && delta <= 1000) {
              currRec.tapped = true;
              currRec.tTouchPerfMs = Math.max(currRec.tOnsetPerfMs, touchPerfMs);
              tapFlashUntil = touchPerfMs + 90;
            }
          }
        }
      );

      return () => {
        destroyed = true;
        if (completeTimerId !== null) {
          window.clearTimeout(completeTimerId);
          completeTimerId = null;
        }
        runner.destroy();
      };
    }, [
      sessionId,
      badgeLabel,
      ruleTopText,
      ruleBottomText,
      touchZoneLabel,
      touchZoneSub,
      initialHz,
    ]);

    return <canvas ref={canvasRef} className="chronometry-surface" />;
  },
  () => true
);
