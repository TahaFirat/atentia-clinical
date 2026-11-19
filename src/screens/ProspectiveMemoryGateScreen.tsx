import React, { useEffect, useRef } from 'react';
import { scoreProspectiveMemoryGate } from '../engine/math/batteryMetrics';
import { useI18n } from '../i18n/I18nProvider';
import { triggerLightClinicalHaptic } from '../services/hapticsService';
import type { ProspectiveMemoryResult } from '../types/battery';

interface ProspectiveMemoryGateScreenProps {
  encodingDurationMs: number;
  sartCount: number;
  pvtCount: number;
  switchCount: number;
  onResolved: (result: ProspectiveMemoryResult) => void;
}

/**
 * Screen 6: 75th-Second Prospective Memory Verification Gate (Chiossi et al., CHI 2023).
 * Zero reminder hints: quiet 44x44px [■] square seal in top-right vs prominent decoy CTA at bottom.
 */
export const ProspectiveMemoryGateScreen: React.FC<ProspectiveMemoryGateScreenProps> = ({
  encodingDurationMs,
  sartCount,
  pvtCount,
  switchCount,
  onResolved,
}) => {
  const { t } = useI18n();
  const gateOnsetRef = useRef<number>(performance.now());
  const decoyTappedAtRef = useRef<number | null>(null);
  const decoyTimerRef = useRef<number | null>(null);
  const timeoutTimerRef = useRef<number | null>(null);
  const resolvedRef = useRef<boolean>(false);
  const onResolvedRef = useRef(onResolved);
  onResolvedRef.current = onResolved;

  useEffect(() => {
    gateOnsetRef.current = performance.now();

    timeoutTimerRef.current = window.setTimeout(() => {
      if (resolvedRef.current) return;
      resolvedRef.current = true;
      onResolvedRef.current(
        scoreProspectiveMemoryGate({
          encodingDurationMs,
          gateOnsetPerfMs: gateOnsetRef.current,
          firstTapTarget: 'TIMEOUT',
          selfCorrectedToSeal: false,
          decisionLatencyMs: 15001,
        })
      );
    }, 15000);

    return () => {
      if (decoyTimerRef.current !== null) window.clearTimeout(decoyTimerRef.current);
      if (timeoutTimerRef.current !== null) window.clearTimeout(timeoutTimerRef.current);
    };
  }, [encodingDurationMs]);

  const handleSealPointerDown = () => {
    if (resolvedRef.current) return;
    resolvedRef.current = true;
    if (decoyTimerRef.current !== null) window.clearTimeout(decoyTimerRef.current);
    if (timeoutTimerRef.current !== null) window.clearTimeout(timeoutTimerRef.current);

    void triggerLightClinicalHaptic();
    const nowPerf = performance.now();

    if (decoyTappedAtRef.current !== null) {
      // Self-corrected within the 1200ms post-decoy window
      onResolvedRef.current(
        scoreProspectiveMemoryGate({
          encodingDurationMs,
          gateOnsetPerfMs: gateOnsetRef.current,
          firstTapTarget: 'DECOY',
          selfCorrectedToSeal: true,
          decisionLatencyMs: nowPerf - gateOnsetRef.current,
        })
      );
      return;
    }

    onResolvedRef.current(
      scoreProspectiveMemoryGate({
        encodingDurationMs,
        gateOnsetPerfMs: gateOnsetRef.current,
        firstTapTarget: 'SEAL',
        selfCorrectedToSeal: false,
        decisionLatencyMs: nowPerf - gateOnsetRef.current,
      })
    );
  };

  const handleDecoyPointerDown = () => {
    if (resolvedRef.current || decoyTappedAtRef.current !== null) return;
    const firstDecoyPerf = performance.now();
    decoyTappedAtRef.current = firstDecoyPerf;

    // Silent 1200ms window to test spontaneous self-correction
    decoyTimerRef.current = window.setTimeout(() => {
      if (resolvedRef.current) return;
      resolvedRef.current = true;
      if (timeoutTimerRef.current !== null) window.clearTimeout(timeoutTimerRef.current);

      onResolvedRef.current(
        scoreProspectiveMemoryGate({
          encodingDurationMs,
          gateOnsetPerfMs: gateOnsetRef.current,
          firstTapTarget: 'DECOY',
          selfCorrectedToSeal: false,
          decisionLatencyMs: firstDecoyPerf - gateOnsetRef.current,
        })
      );
    }, 1200);
  };

  return (
    <div className="safe-screen mx-auto flex max-w-lg flex-col justify-between bg-surface text-ink">
      {/* Top Bar with Silent 44x44px Target Square Seal [■] */}
      <header className="flex items-center justify-between border-b border-hairline pb-3">
        <span className="clinical-metric text-xs font-semibold uppercase tracking-wider text-muted">
          {t.pmGate.headerStatus}
        </span>

        <button
          type="button"
          aria-label={t.pmGate.sealAriaLabel}
          onPointerDown={handleSealPointerDown}
          className="touch-pad-lock flex h-11 w-11 items-center justify-center border border-hairline bg-surface"
        >
          <span className="block h-[14px] w-[14px] bg-ink" />
        </button>
      </header>

      <main className="my-auto py-8">
        <h1 className="text-[20px] font-semibold tracking-tight">{t.pmGate.title}</h1>

        <div className="mt-6 divide-y divide-hairline border border-hairline bg-elevated">
          <div className="flex items-center justify-between px-4 py-3 text-xs">
            <span className="text-muted">{t.pmGate.sartSummaryLabel}</span>
            <span className="clinical-metric font-semibold text-ink">
              {sartCount} / 25
            </span>
          </div>
          <div className="flex items-center justify-between px-4 py-3 text-xs">
            <span className="text-muted">{t.pmGate.pvtSummaryLabel}</span>
            <span className="clinical-metric font-semibold text-ink">
              {pvtCount} / 8
            </span>
          </div>
          <div className="flex items-center justify-between px-4 py-3 text-xs">
            <span className="text-muted">{t.pmGate.switchSummaryLabel}</span>
            <span className="clinical-metric font-semibold text-ink">
              {switchCount} {t.pmGate.recordedUnit}
            </span>
          </div>
        </div>

        <p className="mt-5 text-sm leading-relaxed text-muted">{t.pmGate.bodyNote}</p>
      </main>

      <footer>
        <button
          type="button"
          onPointerDown={handleDecoyPointerDown}
          className="touch-pad-lock w-full bg-actionFill py-4 text-xs font-semibold uppercase tracking-wider text-actionText"
        >
          {t.pmGate.decoyButton} →
        </button>
      </footer>
    </div>
  );
};
