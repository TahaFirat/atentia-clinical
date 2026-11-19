import React, { useEffect, useRef } from 'react';
import { ChronometryCanvasRunner } from '../engine/ChronometryCanvasRunner';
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

      runner.start(
        (ctx, w, h, nowMs, hz, colors) => {
          if (startMs === null) {
            startMs = nowMs;
            phaseStartMs = nowMs;
          }

          const totalElapsed = nowMs - startMs;
          ctx.fillStyle = colors.bgPrimary;
          ctx.fillRect(0, 0, w, h);

          // Top clinical bar
          const padX = 24;
          const topY = 28;
          ctx.fillStyle = colors.textPrimary;
          ctx.font = '600 12px "JetBrains Mono", monospace';
          ctx.textAlign = 'left';
          ctx.fillText(badgeLabel, padX, topY);

          const remainingSec = Math.max(0, (4000 - totalElapsed) / 1000).toFixed(1);
          ctx.textAlign = 'right';
          ctx.fillText(`${remainingSec}s · ${hz}Hz`, w - padX, topY);

          // Progress bar
          const progress = Math.min(1, totalElapsed / 4000);
          ctx.fillStyle = colors.borderHairline;
          ctx.fillRect(padX, topY + 12, w - padX * 2, 2);
          ctx.fillStyle = colors.textPrimary;
          ctx.fillRect(padX, topY + 12, (w - padX * 2) * progress, 2);

          // Instruction
          ctx.fillStyle = colors.textSecondary;
          ctx.font = '500 13px "Inter", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(instructionText, w / 2, topY + 50, w - 48);

          // State transitions
          if (!finished) {
            if (trialIdx >= isis.length || totalElapsed >= 4000) {
              phase = 'DONE';
              finished = true;
              const finalHz = runner.getEstimatedHz();
              window.setTimeout(() => {
                onCompleteRef.current(recorded, finalHz);
              }, 0);
            } else if (phase === 'ISI') {
              const targetIsi = isis[trialIdx] ?? 850;
              if (nowMs - phaseStartMs >= targetIsi) {
                phase = 'STIMULUS';
                // Draw target circle immediately and capture VSync onset
                ctx.fillStyle = colors.textPrimary;
                ctx.beginPath();
                ctx.arc(w / 2, h * 0.44, 34, 0, Math.PI * 2);
                ctx.fill();
                stimOnsetMs = performance.now();
              } else {
                ctx.strokeStyle = colors.borderHairline;
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.arc(w / 2, h * 0.44, 34, 0, Math.PI * 2);
                ctx.stroke();
              }
            } else if (phase === 'STIMULUS') {
              ctx.fillStyle = colors.textPrimary;
              ctx.beginPath();
              ctx.arc(w / 2, h * 0.44, 34, 0, Math.PI * 2);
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

          // Bottom Touch Pad
          const padHeight = 128;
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
          ctx.fillText(touchZoneLabel, w / 2, padTop + padHeight / 2 + 4);
        },
        (touchPerfMs) => {
          tapFlashUntil = touchPerfMs + 90;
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

/**
 * Imperative High-DPI Rhythmic SART Canvas (25.0s, 25 trials, 1000ms SOA: 250ms digit + 750ms neutral mask).
 * Zero React re-renders and zero haptics/audio during measurement.
 */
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

      const finalizeSart = (finalHz: number) => {
        if (finished) return;
        finished = true;
        const output: RawTrialRecord[] = sequence.map((item, idx) => {
          const state = trialRecords[idx]!;
          const tapped = state.tapped && state.tTouchPerfMs !== null;
          const rtMs =
            tapped && state.tTouchPerfMs !== null
              ? Math.round(state.tTouchPerfMs - state.tOnsetPerfMs)
              : null;
          const isAnticipatory = rtMs !== null && rtMs < 100;
          const validWindowTap = tapped && rtMs !== null && rtMs >= 100 && rtMs <= 950;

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

        window.setTimeout(() => {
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

          // Rule cue lines
          ctx.fillStyle = colors.textSecondary;
          ctx.font = '600 11px "Inter", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(ruleTopText, w / 2, topY + 46);
          ctx.fillStyle = colors.textPrimary;
          ctx.fillText(ruleBottomText, w / 2, topY + 64);

          if (elapsedMs >= 25000) {
            finalizeSart(hz);
            return;
          }

          const currentIdx = Math.min(24, Math.floor(elapsedMs / 1000));
          const withinTrialMs = elapsedMs - currentIdx * 1000;
          activeIndex = currentIdx;

          const item = sequence[currentIdx]!;
          const rec = trialRecords[currentIdx]!;
          const centerY = h * 0.45;

          if (withinTrialMs <= 250) {
            // Stimulus Digit Phase (0 - 250ms)
            ctx.fillStyle = colors.textPrimary;
            ctx.font = `500 ${item.fontSizePx}px "JetBrains Mono", monospace`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(item.digit, w / 2, centerY);

            if (!rec.onsetRecorded) {
              rec.tOnsetPerfMs = performance.now();
              rec.onsetRecorded = true;
            }
          } else {
            // Neutral Fixation Mask Phase (250 - 1000ms): 56px ring + crosshair (⊕)
            if (!rec.onsetRecorded) {
              rec.tOnsetPerfMs = blockStartMs + currentIdx * 1000;
              rec.onsetRecorded = true;
            }
            ctx.strokeStyle = colors.textSecondary;
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            ctx.arc(w / 2, centerY, 28, 0, Math.PI * 2);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(w / 2 - 10, centerY);
            ctx.lineTo(w / 2 + 10, centerY);
            ctx.moveTo(w / 2, centerY - 10);
            ctx.lineTo(w / 2, centerY + 10);
            ctx.stroke();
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
          if (finished || activeIndex < 0 || activeIndex >= 25) return;
          tapFlashUntil = touchPerfMs + 85;
          const rec = trialRecords[activeIndex]!;
          if (!rec.tapped && rec.onsetRecorded) {
            const delta = touchPerfMs - rec.tOnsetPerfMs;
            if (delta >= 0 && delta <= 950) {
              rec.tapped = true;
              rec.tTouchPerfMs = touchPerfMs;
            }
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
      touchZoneLabel,
      touchZoneSub,
      initialHz,
    ]);

    return <canvas ref={canvasRef} className="chronometry-surface" />;
  },
  () => true
);
