import React, { useEffect, useRef } from 'react';
import {
  ChronometryCanvasRunner,
  drawRoundedRect,
} from '../engine/ChronometryCanvasRunner';
import { generateTaskSwitchSequence } from './sequenceGenerators';
import type { RawTrialRecord } from '../types/battery';

const PAD_X = 22;
const BTN_GAP = 14;
const BTN_H = 112;
const BTN_BOTTOM_MARGIN = 28;
const HITBOX_SLOP_PX = 16;

interface TaskSwitchCanvasProps {
  sessionId: string;
  badgeLabel: string;
  activeRuleLabel: string;
  ruleParityTitle: string;
  ruleMagnitudeTitle: string;
  parityLeftMain?: string;
  parityLeftSub?: string;
  parityRightMain?: string;
  parityRightSub?: string;
  magLeftMain?: string;
  magLeftSub?: string;
  magRightMain?: string;
  magRightSub?: string;
  leftButtonTitle: string;
  leftButtonSub: string;
  rightButtonTitle: string;
  rightButtonSub: string;
  initialHz: number;
  onComplete: (trials: RawTrialRecord[], detectedHz: number) => void;
}

export const TaskSwitchCanvas: React.FC<TaskSwitchCanvasProps> = React.memo(
  ({
    sessionId,
    badgeLabel,
    activeRuleLabel,
    ruleParityTitle,
    ruleMagnitudeTitle,
    parityLeftMain,
    parityLeftSub,
    parityRightMain,
    parityRightSub,
    magLeftMain,
    magLeftSub,
    magRightMain,
    magRightSub,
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
      let destroyed = false;
      let completeTimerId: number | null = null;

      const finalizeSwitch = (finalHz: number) => {
        if (finished || destroyed) return;
        finished = true;
        completeTimerId = window.setTimeout(() => {
          completeTimerId = null;
          if (destroyed) return;
          onCompleteRef.current(recorded, finalHz || initialHz);
        }, 0);
      };

      const submitChoice = (chosenSide: 'LEFT' | 'RIGHT', eventPerfMs: number) => {
        if (finished || destroyed || phase !== 'STIMULUS' || !onsetCapturedForTrial) return;

        if (chosenSide === 'LEFT') {
          leftFlashUntil = eventPerfMs + 95;
        } else {
          rightFlashUntil = eventPerfMs + 95;
        }

        const currentItem = sequence[trialIdx]!;
        const rtMs = Math.max(0, Math.round(eventPerfMs - stimOnsetMs));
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
          tTouchPerfMs: eventPerfMs,
          rtMs,
          isAnticipatory,
          isMicroLapse: false,
          isOutlierTimeout: false,
          displayRefreshHz: runner.getEstimatedHz() || initialHz,
        });

        trialIdx += 1;
        phase = 'ITI_220';
        phaseStartMs = eventPerfMs;
      };

      const onKeyDown = (ev: KeyboardEvent) => {
        if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
        let side: 'LEFT' | 'RIGHT' | null = null;
        if (ev.code === 'ArrowLeft' || ev.key === 'ArrowLeft' || ev.code === 'KeyA') {
          side = 'LEFT';
        } else if (ev.code === 'ArrowRight' || ev.key === 'ArrowRight' || ev.code === 'KeyD') {
          side = 'RIGHT';
        }
        if (side === null) return;
        ev.preventDefault();
        submitChoice(side, performance.now());
      };
      window.addEventListener('keydown', onKeyDown);

      runner.start(
        (ctx, w, h, nowMs, hz, colors) => {
          if (blockStartMs === null) {
            blockStartMs = nowMs;
            phaseStartMs = nowMs;
          }

          const elapsedMs = nowMs - blockStartMs;
          ctx.fillStyle = colors.bgPrimary;
          ctx.fillRect(0, 0, w, h);

          const padX = PAD_X;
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

          if (elapsedMs >= 25000 || trialIdx >= sequence.length) {
            finalizeSwitch(hz);
            return;
          }

          const currentItem = sequence[trialIdx]!;
          const isParityActive = currentItem.rule === 'PARITY';

          // Rule Indicator Cards (Color-coded Indigo vs Emerald!)
          const ruleTop = topY + 38;
          ctx.fillStyle = colors.textSecondary;
          ctx.font = '800 12px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(activeRuleLabel, padX, ruleTop);

          const drawRulePill = (
            y: number,
            title: string,
            isActive: boolean,
            activeFill: string
          ) => {
            const boxH = 44;
            const lit = isActive && phase !== 'ITI_220';
            drawRoundedRect(ctx, padX, y, w - padX * 2, boxH, 14);
            ctx.fillStyle = lit ? activeFill : colors.bgCard;
            ctx.fill();
            ctx.strokeStyle = lit ? activeFill : colors.borderHairline;
            ctx.lineWidth = lit ? 2 : 1;
            ctx.stroke();

            ctx.fillStyle = lit ? '#FFFFFF' : colors.textSecondary;
            ctx.font = `${lit ? '800' : '600'} 15px "Plus Jakarta Sans", sans-serif`;
            ctx.textAlign = 'left';
            const dot = lit ? '●  ' : '○  ';
            ctx.fillText(`${dot}${title}`, padX + 16, y + 27, w - padX * 2 - 32);
          };

          drawRulePill(
            ruleTop + 10,
            ruleParityTitle,
            isParityActive,
            colors.accentPrimary
          );
          drawRulePill(
            ruleTop + 62,
            ruleMagnitudeTitle,
            !isParityActive,
            colors.signalOptimal
          );

          // Center Stimulus Card
          const centerY = h * 0.54;
          drawRoundedRect(ctx, w / 2 - 96, centerY - 92, 192, 184, 34);
          ctx.fillStyle = colors.bgCard;
          ctx.fill();
          ctx.strokeStyle = isParityActive ? colors.accentPrimary : colors.signalOptimal;
          ctx.lineWidth = 2.5;
          ctx.stroke();

          if (phase === 'CUE_150') {
            if (nowMs - phaseStartMs >= 150) {
              phase = 'STIMULUS';
              phaseStartMs = nowMs;
              onsetCapturedForTrial = false;
            }
          }

          if (phase === 'STIMULUS') {
            ctx.fillStyle = colors.textPrimary;
            ctx.font = '700 84px "JetBrains Mono", monospace';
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

          // Dynamic Clear Bottom Left / Right Choice Buttons!
          const gap = BTN_GAP;
          const btnW = (w - padX * 2 - gap) / 2;
          const btnH = BTN_H;
          const btnTop = h - btnH - BTN_BOTTOM_MARGIN;
          const leftX = padX;
          const rightX = padX + btnW + gap;

          const activeColor = isParityActive ? colors.accentPrimary : colors.signalOptimal;
          const dynLeftMain = isParityActive
            ? (parityLeftMain ?? leftButtonTitle)
            : (magLeftMain ?? leftButtonTitle);
          const dynLeftSub = isParityActive
            ? (parityLeftSub ?? leftButtonSub)
            : (magLeftSub ?? leftButtonSub);
          const dynRightMain = isParityActive
            ? (parityRightMain ?? rightButtonTitle)
            : (magRightMain ?? rightButtonTitle);
          const dynRightSub = isParityActive
            ? (parityRightSub ?? rightButtonSub)
            : (magRightSub ?? rightButtonSub);

          const drawChoicePad = (
            x: number,
            sideTag: string,
            mainLabel: string,
            subLabel: string,
            flashing: boolean
          ) => {
            drawRoundedRect(ctx, x, btnTop, btnW, btnH, 22);
            ctx.fillStyle = flashing ? activeColor : colors.bgCard;
            ctx.fill();
            ctx.strokeStyle = activeColor;
            ctx.lineWidth = 2.5;
            ctx.stroke();

            ctx.fillStyle = flashing ? 'rgba(255,255,255,0.85)' : colors.textSecondary;
            ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(sideTag, x + btnW / 2, btnTop + 28);

            ctx.fillStyle = flashing ? '#FFFFFF' : colors.textPrimary;
            ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
            ctx.fillText(mainLabel, x + btnW / 2, btnTop + 58, btnW - 16);

            ctx.fillStyle = flashing ? '#FFFFFF' : activeColor;
            ctx.font = '700 13.5px "JetBrains Mono", monospace';
            ctx.fillText(subLabel, x + btnW / 2, btnTop + 84, btnW - 16);
          };

          drawChoicePad(
            leftX,
            `← ${leftButtonTitle}`,
            dynLeftMain,
            dynLeftSub,
            nowMs < leftFlashUntil
          );
          drawChoicePad(
            rightX,
            `${rightButtonTitle} →`,
            dynRightMain,
            dynRightSub,
            nowMs < rightFlashUntil
          );
        },
        (touchPerfMs, logicalX, logicalY, width, height) => {
          if (finished || phase !== 'STIMULUS' || !onsetCapturedForTrial) return;
          const btnTop = height - BTN_H - BTN_BOTTOM_MARGIN;
          if (logicalY < btnTop - HITBOX_SLOP_PX) return;
          if (logicalX < PAD_X - HITBOX_SLOP_PX || logicalX > width - PAD_X + HITBOX_SLOP_PX) {
            return;
          }

          const chosenSide: 'LEFT' | 'RIGHT' = logicalX < width / 2 ? 'LEFT' : 'RIGHT';
          submitChoice(chosenSide, touchPerfMs);
        }
      );

      return () => {
        destroyed = true;
        if (completeTimerId !== null) {
          window.clearTimeout(completeTimerId);
          completeTimerId = null;
        }
        window.removeEventListener('keydown', onKeyDown);
        runner.destroy();
      };
    }, [
      sessionId,
      badgeLabel,
      activeRuleLabel,
      ruleParityTitle,
      ruleMagnitudeTitle,
      parityLeftMain,
      parityLeftSub,
      parityRightMain,
      parityRightSub,
      magLeftMain,
      magLeftSub,
      magRightMain,
      magRightSub,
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
