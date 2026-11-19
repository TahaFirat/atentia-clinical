import React, { useState } from 'react';
import { useI18n } from '../i18n/I18nProvider';
import { exportAndShareLabSlip } from '../services/labSlipExporter';
import type { CompositeReport } from '../types/scoring';
import { MethodologyModal } from './modals/MethodologyModal';

interface IntegrityReportScreenProps {
  report: CompositeReport;
  sessionNumber: number;
  hasActiveProtocol: boolean;
  onProceedToProtocol: () => void;
}

export const IntegrityReportScreen: React.FC<IntegrityReportScreenProps> = ({
  report,
  sessionNumber,
  hasActiveProtocol,
  onProceedToProtocol,
}) => {
  const { t } = useI18n();
  const [sharing, setSharing] = useState(false);
  const [methodologyOpen, setMethodologyOpen] = useState(false);

  const isOverallDeviated = report.compositeCii < 55;
  const axisList = [
    report.axes.inhib,
    report.axes.vigil,
    report.axes.switchAxis,
    report.axes.memory,
  ];

  const pesDisplay =
    report.sart.pesStatus === 'OPTIMAL_NO_ERROR'
      ? t.report.paramPesOptimal
      : `${report.sart.postErrorSlowingMs >= 0 ? '+' : ''}${report.sart.postErrorSlowingMs} ms`;

  const handleShareSlip = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      await exportAndShareLabSlip(report, t);
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="safe-screen mx-auto flex max-w-lg flex-col justify-between bg-surface text-ink">
      <div>
        {/* Report Header */}
        <header className="flex items-start justify-between border-b border-hairline pb-3">
          <div>
            <div className="clinical-metric text-xs font-semibold uppercase tracking-wider">
              {t.report.reportHeaderPrefix} #{String(sessionNumber).padStart(2, '0')} ·{' '}
              {report.referenceCode}
            </div>
            <div className="clinical-metric mt-0.5 text-[11px] text-muted">
              {report.createdAtIso.slice(0, 10)} · {report.displayRefreshHz}Hz{' '}
              {t.report.calibratedSuffix}
            </div>
          </div>

          <button
            type="button"
            disabled={sharing}
            onClick={() => {
              void handleShareSlip();
            }}
            className="border border-ink bg-surface px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-ink hover:bg-elevated"
          >
            {sharing ? t.report.sharingBusyBtn : `[${t.report.shareLabSlipBtn}]`}
          </button>
        </header>

        {/* Primary Display Score (56px mono tabular-nums) */}
        <section className="border-b border-hairline py-5">
          <div className="flex items-baseline justify-between">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                {t.report.ciiLabel}
              </div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span
                  className={`clinical-metric text-[56px] font-semibold leading-none ${
                    isOverallDeviated ? 'text-deviation' : 'text-ink'
                  }`}
                >
                  {String(report.compositeCii).padStart(2, '0')}
                </span>
                <span className="clinical-metric text-lg text-muted">/ 100</span>
                {isOverallDeviated && (
                  <span className="clinical-metric text-sm font-semibold text-deviation">
                    [!]
                  </span>
                )}
              </div>
            </div>

            <div className="text-right">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                {t.report.agePercentileLabel}
              </div>
              <div className="clinical-metric mt-1 text-2xl font-semibold text-ink">
                P{report.agePercentile}
              </div>
              <div className="text-xs text-muted">
                ({report.ageBracket} {t.report.ageSuffix})
              </div>
            </div>
          </div>

          <div
            className={`mt-4 border px-3 py-2 text-xs font-semibold ${
              isOverallDeviated
                ? 'border-deviation bg-elevated text-deviation'
                : 'border-hairline bg-elevated text-ink'
            }`}
          >
            {t.report.statusPrefix} {t.report.bands[report.clinicalBand]}
          </div>
        </section>

        {/* RCI Longitudinal Banner when follow-up session */}
        {report.rci && (
          <section className="border-b border-hairline py-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              {t.report.rciBannerTitle}
            </div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="clinical-metric text-xl font-semibold text-ink">
                RCI = {report.rci.rciScore >= 0 ? '+' : ''}
                {report.rci.rciScore.toFixed(2)}
              </span>
              <span className="text-xs text-muted">
                {t.protocol.rciView.classifications[report.rci.classification]}
              </span>
            </div>
          </section>
        )}

        {/* 4 Cognitive Axes Breakdown */}
        <section className="border-b border-hairline py-4">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {t.report.axesSectionTitle}
          </h2>

          <div className="mt-3 space-y-3">
            {axisList.map((ax, idx) => (
              <div key={ax.key}>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-ink">
                    {idx + 1}. {t.report.axisNames[ax.key]}
                  </span>
                  <span
                    className={`clinical-metric font-semibold ${
                      ax.isDeviated ? 'text-deviation' : 'text-ink'
                    }`}
                  >
                    {String(ax.finalScore).padStart(2, '0')}/100{' '}
                    {ax.isDeviated ? '[!]' : ''}
                  </span>
                </div>
                <div className="mt-1 h-2 w-full bg-elevated">
                  <div
                    className={`h-full ${ax.isDeviated ? 'bg-deviation' : 'bg-ink'}`}
                    style={{ width: `${Math.max(4, ax.finalScore)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Hardware-Independent Psychophysical Parameters */}
        <section className="py-4">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {t.report.paramsSectionTitle}
          </h2>

          <div className="mt-2.5 divide-y divide-hairline border border-hairline bg-elevated text-xs">
            <div className="flex justify-between px-3 py-2">
              <span className="text-muted">• {t.report.paramTau}</span>
              <span className="clinical-metric font-semibold text-ink">
                {report.exGaussian.tauEffectiveMs.toFixed(1)} ms
                {report.exGaussian.usedWprFallback ? ' (WPR)' : ''}
              </span>
            </div>
            <div className="flex justify-between px-3 py-2">
              <span className="text-muted">• {t.report.paramWpr}</span>
              <span className="clinical-metric font-semibold text-ink">
                {report.exGaussian.ips85_15Ms.toFixed(1)} ms
              </span>
            </div>
            <div className="flex justify-between px-3 py-2">
              <span className="text-muted">• {t.report.paramDriftV}</span>
              <span className="clinical-metric font-semibold text-ink">
                {report.ezDiffusion.driftRateV.toFixed(3)}
              </span>
            </div>
            <div className="flex justify-between px-3 py-2">
              <span className="text-muted">• {t.report.paramBoundaryA}</span>
              <span className="clinical-metric font-semibold text-ink">
                {report.ezDiffusion.boundarySeparationA.toFixed(3)}
              </span>
            </div>
            <div className="flex justify-between px-3 py-2">
              <span className="text-muted">• {t.report.paramSwitchCost}</span>
              <span className="clinical-metric font-semibold text-ink">
                +{report.taskSwitch.netSwitchCostMs} ms
              </span>
            </div>
            <div className="flex justify-between px-3 py-2">
              <span className="text-muted">• {t.report.paramPes}</span>
              <span className="clinical-metric font-semibold text-ink">
                {pesDisplay}
              </span>
            </div>
            {report.telemetry && (
              <>
                <div className="flex justify-between px-3 py-2">
                  <span className="text-muted">• {t.report.paramUcw}</span>
                  <span className="clinical-metric font-semibold text-ink">
                    {report.telemetry.ucwMinutes.toFixed(1)} {t.common.minUnit}
                  </span>
                </div>
                <div className="flex justify-between px-3 py-2">
                  <span className="text-muted">• {t.report.paramVrr}</span>
                  <span className="clinical-metric font-semibold text-ink">
                    {(report.telemetry.vrr * 100).toFixed(1)}%
                  </span>
                </div>
              </>
            )}
          </div>
        </section>
      </div>

      <footer className="space-y-2.5 pt-2">
        <button
          type="button"
          onClick={onProceedToProtocol}
          className="w-full bg-actionFill py-4 text-xs font-semibold uppercase tracking-wider text-actionText"
        >
          {hasActiveProtocol
            ? `${t.report.continueProtocolBtn} →`
            : `${t.report.startProtocolBtn} →`}
        </button>

        <div className="text-center">
          <button
            type="button"
            onClick={() => setMethodologyOpen(true)}
            className="text-xs text-muted underline underline-offset-4 hover:text-ink"
          >
            {t.welcome.methodologyButton}
          </button>
        </div>
      </footer>

      <MethodologyModal
        isOpen={methodologyOpen}
        onClose={() => setMethodologyOpen(false)}
      />
    </div>
  );
};
