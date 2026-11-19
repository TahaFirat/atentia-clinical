import React, { useEffect, useRef } from 'react';
import { ChronometryCanvasRunner } from '../engine/ChronometryCanvasRunner';
import { generateTaskSwitchSequence } from './sequenceGenerators';
import type { RawTrialRecord } from '../types/battery';

interface TaskSwitchCanvasProps {
  sessionId: string;
  badgeLabel: string;
  activeRuleLabel: string;
  ruleParityTitle: string;
  ruleMagnitudeTitle: string;
  leftButtonTitle: string;
  leftButtonSub: string;
  rightButtonTitle: string;
  rightButtonSub: string;
  initialHz: number;
  onComplete: (trials: RawTrialRecord[], detectedHz: number) => void;
}

/**
 * Imperative Task-Switching Canvas (25.0s window, 150ms CSI rule cue, 2200ms max RT, 220ms ITI).
 * Zero React re-renders and zero haptics/audio during measurement.
 */
export const TaskSwitchCanvas: React.FC<TaskSwitchCanvasProps> = React.memo(
  ({
    sessionId,
    badgeLabel,
    activeRuleLabel,
    ruleParityTitle,
    ruleMagnitudeTitle,
    leftButtonTitle,
    leftButtonSub,
    rightButtonTitle,
    rightButtonSub,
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
      const sequence = generateTaskSwitchSequence(36);
      const recorded: RawTrialRecord[] = [];

      let blockStartMs: number | null = null;
      let trialIdx = 0;
      let phase: 'CUE_150' | 'STIMULUS' | 'ITI_220' = 'CUE_150';
      let phaseStartMs = 0;
      let stimOnsetMs = 0;
      let onsetCapturedForTrial = false;
      let leftFlashUntil = 0;
      let rightFlashUntil = 0;
      let finished = false;

      const finalizeSwitch = (finalHz: number) => {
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
            phaseStartMs = nowMs;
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

          if (elapsedMs >= 25000 || trialIdx >= sequence.length) {
            finalizeSwitch(hz);
            return;
          }

          const currentItem = sequence[trialIdx]!;
          const isParityActive = currentItem.rule === 'PARITY';

          // Rule Indicator Boxes (Upper Cue Zone)
          const ruleTop = topY + 34;
          ctx.fillStyle = colors.textSecondary;
          ctx.font = '600 10px "Inter", sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(activeRuleLabel, padX, ruleTop);

          const drawRuleBox = (
            y: number,
            title: string,
            isActive: boolean
          ) => {
            const boxH = 38;
            ctx.fillStyle = isActive && phase !== 'ITI_220' ? colors.bgElevated : colors.bgPrimary;
            ctx.fillRect(padX, y, w - padX * 2, boxH);
            ctx.strokeStyle =
              isActive && phase !== 'ITI_220' ? colors.textPrimary : colors.borderHairline;
            ctx.lineWidth = isActive && phase !== 'ITI_220' ? 1.5 : 1;
            ctx.strokeRect(padX, y, w - padX * 2, boxH);

            ctx.fillStyle =
              isActive && phase !== 'ITI_220' ? colors.textPrimary : colors.textSecondary;
            ctx.font = `${isActive ? '600' : '400'} 12px "Inter", sans-serif`;
            ctx.textAlign = 'left';
            const dot = isActive && phase !== 'ITI_220' ? '●  ' : '○  ';
            ctx.fillText(`${dot}${title}`, padX + 12, y + 23, w - padX * 2 - 24);
          };

          drawRuleBox(ruleTop + 10, ruleParityTitle, isParityActive);
          drawRuleBox(ruleTop + 54, ruleMagnitudeTitle, !isParityActive);

          // Phase Machine
          const centerY = h * 0.52;
          if (phase === 'CUE_150') {
            if (nowMs - phaseStartMs >= 150) {
              phase = 'STIMULUS';
              phaseStartMs = nowMs;
              onsetCapturedForTrial = false;
            }
          }

          if (phase === 'STIMULUS') {
            ctx.fillStyle = colors.textPrimary;
            ctx.font = '600 76px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(currentItem.digit, w / 2, centerY);
            ctx.textBaseline = 'alphabetic';

            if (!onsetCapturedForTrial) {
              stimOnsetMs = performance.now();
              onsetCapturedForTrial = true;
            }

            if (nowMs - stimOnsetMs >= 2200) {
              recorded.push({
                sessionId,
                module: 'TASK_SWITCH',
                trialIndex: trialIdx,
                isCalibration: false,
                stimulusValue: currentItem.digit,
                trialCondition: currentItem.condition,
                activeRule: currentItem.rule,
                expectedResponse: currentItem.expectedResponse,
                actualResponse: 'NONE',
                isCorrect: false,
                tOnsetPerfMs: stimOnsetMs,
                tTouchPerfMs: null,
                rtMs: null,
                isAnticipatory: false,
                isMicroLapse: false,
                isOutlierTimeout: true,
                displayRefreshHz: hz || initialHz,
              });
              trialIdx += 1;
              phase = 'ITI_220';
              phaseStartMs = nowMs;
            }
          } else if (phase === 'ITI_220') {
            if (nowMs - phaseStartMs >= 220) {
              phase = 'CUE_150';
              phaseStartMs = nowMs;
            }
          }

          // Bivalent Bottom Touch Pads (Left 48%, Right 48%, Height 88px)
          const gap = 12;
          const btnW = (w - padX * 2 - gap) / 2;
          const btnH = 88;
          const btnTop = h - btnH - 28;
          const leftX = padX;
          const rightX = padX + btnW + gap;

          const drawChoicePad = (
            x: number,
            title: string,
            sub: string,
            flashing: boolean
          ) => {
            ctx.fillStyle = flashing ? colors.bgElevated : colors.bgPrimary;
            ctx.fillRect(x, btnTop, btnW, btnH);
            ctx.strokeStyle = flashing ? colors.textPrimary : colors.borderHairline;
            ctx.lineWidth = 1;
            ctx.strokeRect(x, btnTop, btnW, btnH);

            ctx.fillStyle = colors.textPrimary;
            ctx.font = '600 14px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.fillText(title, x + btnW / 2, btnTop + 36);

            ctx.fillStyle = colors.textSecondary;
            ctx.font = '500 12px "JetBrains Mono", monospace';
            ctx.fillText(sub, x + btnW / 2, btnTop + 58);
          };

          drawChoicePad(leftX, leftButtonTitle, leftButtonSub, nowMs < leftFlashUntil);
          drawChoicePad(rightX, rightButtonTitle, rightButtonSub, nowMs < rightFlashUntil);
        },
        (touchPerfMs, logicalX, logicalY, width, height) => {
          if (finished || phase !== 'STIMULUS' || !onsetCapturedForTrial) return;
          // Accept taps in lower half of screen split left/right for thumb ergonomics
          if (logicalY < height * 0.45) return;

          const chosenSide: 'LEFT' | 'RIGHT' = logicalX < width / 2 ? 'LEFT' : 'RIGHT';
          if (chosenSide === 'LEFT') {
            leftFlashUntil = touchPerfMs + 90;
          } else {
            rightFlashUntil = touchPerfMs + 90;
          }

          const currentItem = sequence[trialIdx]!;
          const rtMs = Math.max(0, Math.round(touchPerfMs - stimOnsetMs));
          const isAnticipatory = rtMs < 100;
          const isCorrect = !isAnticipatory && chosenSide === currentItem.expectedResponse;

          recorded.push({
            sessionId,
            module: 'TASK_SWITCH',
            trialIndex: trialIdx,
            isCalibration: false,
            stimulusValue: currentItem.digit,
            trialCondition: currentItem.condition,
            activeRule: currentItem.rule,
            expectedResponse: currentItem.expectedResponse,
            actualResponse: chosenSide,
            isCorrect,
            tOnsetPerfMs: stimOnsetMs,
            tTouchPerfMs: touchPerfMs,
            rtMs,
            isAnticipatory,
            isMicroLapse: false,
            isOutlierTimeout: false,
            displayRefreshHz: runner.getEstimatedHz() || initialHz,
          });

          trialIdx += 1;
          phase = 'ITI_220';
          phaseStartMs = touchPerfMs;
        }
      );

      return () => {
        runner.destroy();
      };
    }, [
      sessionId,
      badgeLabel,
      activeRuleLabel,
      ruleParityTitle,
      ruleMagnitudeTitle,
      leftButtonTitle,
      leftButtonSub,
      rightButtonTitle,
      rightButtonSub,
      initialHz,
    ]);

    return <canvas ref={canvasRef} className="chronometry-surface" />;
  },
  () => true
);
