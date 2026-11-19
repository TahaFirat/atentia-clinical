import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Share2,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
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
  const [scientificOpen, setScientificOpen] = useState(false);
  const [methodologyOpen, setMethodologyOpen] = useState(false);

  const score = report.compositeCii;
  const ringStroke =
    score >= 75
      ? '#10B981'
      : score >= 55
        ? '#38BDF8'
        : score >= 35
          ? '#F59E0B'
          : '#FB7185';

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

  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (Math.max(4, Math.min(100, score)) / 100) * circumference;

  return (
    <div className="safe-screen mx-auto flex max-w-lg flex-col justify-between bg-surface text-ink">
      <div className="space-y-4 pb-3">
        {/* Top Header */}
        <header className="flex items-center justify-between">
          <div>
            <div className="text-[17px] font-extrabold tracking-tight text-ink">
              {t.report.reportHeaderPrefix} #{String(sessionNumber).padStart(2, '0')}
            </div>
            <div className="text-[12.5px] font-semibold text-muted">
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
            className="inline-flex items-center gap-1.5 rounded-xl border border-hairline bg-card px-3.5 py-2 text-[13px] font-bold text-ink shadow-sm"
          >
            <Share2 className="h-4 w-4 text-accent" />
            <span>{sharing ? t.report.sharingBusyBtn : t.report.shareLabSlipBtn}</span>
          </button>
        </header>

        {/* Hero Circular Score Gauge Card */}
        <section className="rounded-3xl bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#1E1B4B] p-5 text-white shadow-lg">
          <div className="flex items-center gap-5">
            {/* Circular SVG Gauge */}
            <div className="relative flex h-32 w-32 shrink-0 items-center justify-center">
              <svg className="h-32 w-32 -rotate-90" viewBox="0 0 120 120">
                <circle
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="none"
                  stroke="rgba(255,255,255,0.14)"
                  strokeWidth="10"
                />
                <circle
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="none"
                  stroke={ringStroke}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="clinical-metric text-[36px] font-extrabold leading-none text-white">
                  {score}
                </span>
                <span className="mt-0.5 text-xs font-bold text-slate-300">/ 100</span>
              </div>
            </div>

            <div className="flex-1">
              <div className="text-xs font-bold uppercase tracking-wide text-sky-300">
                {t.report.ciiLabel}
              </div>
              <div className="mt-1 text-[18px] font-extrabold leading-snug text-white">
                {t.report.bands[report.clinicalBand]}
              </div>
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-white/12 px-3 py-1 text-xs font-bold text-slate-100">
                <span>
                  {t.report.agePercentileLabel}: %{report.agePercentile} ({report.ageBracket})
                </span>
              </div>
            </div>
          </div>

          <p className="mt-4 rounded-2xl bg-white/10 p-3.5 text-[13.5px] font-medium leading-relaxed text-slate-100">
            {t.report.bandDescriptions[report.clinicalBand]}
          </p>
        </section>

        {/* Weekly Progress Banner if Retest */}
        {report.rci && (
          <section className="app-card flex items-center justify-between p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-optimalSoft text-optimal">
                <TrendingUp className="h-5 w-5" />
              </div>
              <div>
                <div className="text-xs font-bold text-muted">{t.report.rciBannerTitle}</div>
                <div className="text-[14px] font-bold text-ink">
                  {t.protocol.rciView.classifications[report.rci.classification]}
                </div>
              </div>
            </div>
            <span className="clinical-metric rounded-xl bg-optimalSoft px-3 py-1 text-[15px] font-extrabold text-optimal">
              {report.rci.rciScore >= 0 ? '+' : ''}
              {report.rci.rciScore.toFixed(2)}
            </span>
          </section>
        )}

        {/* 4 Core Focus Skills Breakdown */}
        <section className="app-card p-4">
          <div className="flex items-center gap-2 text-[16px] font-extrabold text-ink">
            <Sparkles className="h-4 w-4 text-accent" />
            <h2>{t.report.axesSectionTitle}</h2>
          </div>

          <div className="mt-3.5 space-y-4">
            {axisList.map((ax) => {
              const strong = !ax.isDeviated && ax.finalScore >= 58;
              return (
                <div key={ax.key} className="rounded-2xl bg-surface p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[14.5px] font-extrabold text-ink">
                      {t.report.axisNames[ax.key]}
                    </span>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          strong
                            ? 'bg-optimalSoft text-optimal'
                            : 'bg-cautionSoft text-caution'
                        }`}
                      >
                        {strong ? t.report.statusStrongBadge : t.report.statusImproveBadge}
                      </span>
                      <span className="clinical-metric text-[14.5px] font-extrabold text-ink">
                        {ax.finalScore}/100
                      </span>
                    </div>
                  </div>

                  <p className="mt-1 text-[12.5px] font-medium leading-snug text-muted">
                    {t.report.axisDescriptions[ax.key]}
                  </p>

                  <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-elevated">
                    <div
                      className={`h-full rounded-full ${
                        strong ? 'bg-optimal' : ax.finalScore >= 40 ? 'bg-caution' : 'bg-deviation'
                      }`}
                      style={{ width: `${Math.max(6, ax.finalScore)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Collapsible Advanced Lab Parameters Accordion */}
        <section className="app-card overflow-hidden">
          <button
            type="button"
            onClick={() => setScientificOpen((prev) => !prev)}
            className="flex w-full items-center justify-between px-4 py-3.5 text-left text-[14px] font-bold text-ink"
          >
            <span>{t.report.scientificToggleTitle}</span>
            {scientificOpen ? (
              <ChevronUp className="h-4 w-4 text-muted" />
            ) : (
              <ChevronDown className="h-4 w-4 text-muted" />
            )}
          </button>

          {scientificOpen && (
            <div className="divide-y divide-hairline border-t border-hairline px-4 py-1 text-[13px]">
              <div className="flex justify-between py-2.5">
                <span className="font-semibold text-muted">{t.report.paramTau}</span>
                <span className="clinical-metric font-bold text-ink">
                  {report.exGaussian.tauEffectiveMs.toFixed(1)} ms
                </span>
              </div>
              <div className="flex justify-between py-2.5">
                <span className="font-semibold text-muted">{t.report.paramWpr}</span>
                <span className="clinical-metric font-bold text-ink">
                  {report.exGaussian.ips85_15Ms.toFixed(1)} ms
                </span>
              </div>
              <div className="flex justify-between py-2.5">
                <span className="font-semibold text-muted">{t.report.paramDriftV}</span>
                <span className="clinical-metric font-bold text-ink">
                  {report.ezDiffusion.driftRateV.toFixed(3)}
                </span>
              </div>
              <div className="flex justify-between py-2.5">
                <span className="font-semibold text-muted">{t.report.paramBoundaryA}</span>
                <span className="clinical-metric font-bold text-ink">
                  {report.ezDiffusion.boundarySeparationA.toFixed(3)}
                </span>
              </div>
              <div className="flex justify-between py-2.5">
                <span className="font-semibold text-muted">{t.report.paramSwitchCost}</span>
                <span className="clinical-metric font-bold text-ink">
                  +{report.taskSwitch.netSwitchCostMs} ms
                </span>
              </div>
              <div className="flex justify-between py-2.5">
                <span className="font-semibold text-muted">{t.report.paramPes}</span>
                <span className="clinical-metric font-bold text-ink">{pesDisplay}</span>
              </div>
              {report.telemetry && (
                <>
                  <div className="flex justify-between py-2.5">
                    <span className="font-semibold text-muted">{t.report.paramUcw}</span>
                    <span className="clinical-metric font-bold text-ink">
                      {report.telemetry.ucwMinutes.toFixed(1)} {t.common.minUnit}
                    </span>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <span className="font-semibold text-muted">{t.report.paramVrr}</span>
                    <span className="clinical-metric font-bold text-ink">
                      {(report.telemetry.vrr * 100).toFixed(0)}%
                    </span>
                  </div>
                </>
              )}
            </div>
          )}
        </section>
      </div>

      <footer className="space-y-2.5 pt-2">
        <button
          type="button"
          onClick={onProceedToProtocol}
          className="primary-cta flex w-full items-center justify-center gap-2 py-4 text-[16px] font-extrabold"
        >
          <span>
            {hasActiveProtocol ? t.report.continueProtocolBtn : t.report.startProtocolBtn}
          </span>
          <ArrowRight className="h-5 w-5" />
        </button>

        <div className="text-center">
          <button
            type="button"
            onClick={() => setMethodologyOpen(true)}
            className="inline-flex items-center gap-1.5 text-[13px] font-bold text-accent hover:underline"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>{t.welcome.methodologyButton}</span>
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
