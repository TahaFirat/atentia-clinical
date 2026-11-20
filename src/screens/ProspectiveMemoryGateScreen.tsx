import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Loader2 } from 'lucide-react';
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

export const ProspectiveMemoryGateScreen: React.FC<ProspectiveMemoryGateScreenProps> = ({
  encodingDurationMs,
  sartCount,
  pvtCount,
  switchCount,
  onResolved,
}) => {
  const { t } = useI18n();
  const [decoyPending, setDecoyPending] = useState<boolean>(false);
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

    if (timeoutTimerRef.current !== null) {
      window.clearTimeout(timeoutTimerRef.current);
      timeoutTimerRef.current = null;
    }

    setDecoyPending(true);

    decoyTimerRef.current = window.setTimeout(() => {
      if (resolvedRef.current) return;
      resolvedRef.current = true;
      if (timeoutTimerRef.current !== null) {
        window.clearTimeout(timeoutTimerRef.current);
        timeoutTimerRef.current = null;
      }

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
      <header className="flex items-center justify-between pb-3">
        <span className="rounded-full bg-optimalSoft px-3.5 py-1.5 text-xs font-bold text-optimal">
          {t.pmGate.headerStatus}
        </span>

        <button
          type="button"
          aria-label={t.pmGate.sealAriaLabel}
          onPointerDown={handleSealPointerDown}
          onClick={handleSealPointerDown}
          className="touch-pad-lock flex h-11 w-11 items-center justify-center rounded-xl border border-hairline bg-card shadow-sm"
        >
          <span className="block h-3.5 w-3.5 rounded-sm bg-ink" />
        </button>
      </header>

      <main className="my-auto space-y-5 py-6">
        <div>
          <h1 className="text-[25px] font-extrabold tracking-tight text-ink">
            {t.pmGate.title}
          </h1>
          <p className="mt-2 text-[15px] font-medium leading-relaxed text-muted">
            {t.pmGate.bodyNote}
          </p>
        </div>

        <div className="app-card divide-y divide-hairline overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3.5 text-[14.5px]">
            <span className="inline-flex items-center gap-2 font-semibold text-ink">
              <CheckCircle2 className="h-4 w-4 text-optimal" />
              {t.pmGate.sartSummaryLabel}
            </span>
            <span className="clinical-metric font-bold text-ink">
              {sartCount} / 25
            </span>
          </div>
          <div className="flex items-center justify-between px-4 py-3.5 text-[14.5px]">
            <span className="inline-flex items-center gap-2 font-semibold text-ink">
              <CheckCircle2 className="h-4 w-4 text-optimal" />
              {t.pmGate.pvtSummaryLabel}
            </span>
            <span className="clinical-metric font-bold text-ink">
              {pvtCount} / 8
            </span>
          </div>
          <div className="flex items-center justify-between px-4 py-3.5 text-[14.5px]">
            <span className="inline-flex items-center gap-2 font-semibold text-ink">
              <CheckCircle2 className="h-4 w-4 text-optimal" />
              {t.pmGate.switchSummaryLabel}
            </span>
            <span className="clinical-metric font-bold text-ink">
              {switchCount} {t.pmGate.recordedUnit}
            </span>
          </div>
        </div>
      </main>

      <footer>
        <button
          type="button"
          disabled={decoyPending}
          aria-busy={decoyPending}
          onPointerDown={handleDecoyPointerDown}
          onClick={handleDecoyPointerDown}
          className={`touch-pad-lock primary-cta flex w-full items-center justify-center gap-2 py-4 text-[16px] font-extrabold ${
            decoyPending ? 'cursor-wait opacity-85' : ''
          }`}
        >
          {decoyPending ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>{t.pmGate.preparingResults}</span>
            </>
          ) : (
            <>
              <span>{t.pmGate.decoyButton}</span>
              <ArrowRight className="h-5 w-5" />
            </>
          )}
        </button>
      </footer>
    </div>
  );
};
