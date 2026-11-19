import React, { useEffect, useState } from 'react';
import { LEGAL_URLS, openExternalLegalUrl } from '../constants/legalUrls';
import { useI18n } from '../i18n/I18nProvider';
import {
  billingService,
  type NormalizedPlanOption,
} from '../services/billingService';
import { triggerSelectionHaptic } from '../services/hapticsService';
import type { CompositeReport } from '../types/scoring';

interface TransparencyPaywallScreenProps {
  report: CompositeReport;
  onUnlocked: (usedAnnualFreeTrial: boolean) => void;
}

export const TransparencyPaywallScreen: React.FC<TransparencyPaywallScreenProps> = ({
  report,
  onUnlocked,
}) => {
  const { locale, t } = useI18n();
  const [plans, setPlans] = useState<NormalizedPlanOption[]>([]);
  const [selectedId, setSelectedId] = useState<'$rc_annual' | '$rc_weekly'>('$rc_annual');
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [legalDocModal, setLegalDocModal] = useState<'TERMS' | 'PRIVACY' | null>(null);

  useEffect(() => {
    let active = true;
    void billingService.loadPlanOptions(locale).then((loaded) => {
      if (active) {
        setPlans(loaded);
      }
    });
    return () => {
      active = false;
    };
  }, [locale]);

  const selectedPlan =
    plans.find((p) => p.identifier === selectedId) ?? plans[0] ?? null;

  const pmStatusLabel = (() => {
    switch (report.prospectiveMemory.status) {
      case 'PASS_DIRECT':
        return t.paywall.pmStatusPassDirect;
      case 'PASS_HESITANT':
        return t.paywall.pmStatusPassHesitant;
      case 'FAIL_SELF_CORRECTED':
        return t.paywall.pmStatusFailCorrected;
      case 'FAIL_DECOY':
        return t.paywall.pmStatusFailDecoy;
      case 'FAIL_TIMEOUT':
        return t.paywall.pmStatusFailTimeout;
    }
  })();

  const isPmDeviated = report.prospectiveMemory.status !== 'PASS_DIRECT';
  const isSartDeviated = report.sart.commissionErrors > 0;

  const handlePurchase = async () => {
    if (!selectedPlan || busy) return;
    setBusy(true);
    setStatusMessage(null);
    const outcome = await billingService.purchasePlan(selectedPlan);
    setBusy(false);

    if (outcome.success) {
      onUnlocked(selectedPlan.identifier === '$rc_annual');
    } else if (!outcome.cancelled && outcome.errorMessage) {
      setStatusMessage(outcome.errorMessage);
    }
  };

  const handleRestore = async () => {
    if (busy) return;
    setBusy(true);
    setStatusMessage(null);
    const res = await billingService.restorePurchases();
    setBusy(false);

    if (res.restored) {
      setStatusMessage(t.paywall.restoreSuccessMsg);
      onUnlocked(false);
    } else {
      setStatusMessage(t.paywall.restoreEmptyMsg);
    }
  };

  return (
    <div className="safe-screen mx-auto flex max-w-lg flex-col justify-between bg-surface text-ink">
      <div>
        {/* Header */}
        <header className="flex items-center justify-between border-b border-hairline pb-3">
          <span className="clinical-metric text-xs font-semibold uppercase tracking-wider">
            {t.paywall.topStatus}
          </span>
          <button
            type="button"
            onClick={() => {
              void handleRestore();
            }}
            className="text-xs font-medium text-muted underline underline-offset-4 hover:text-ink"
          >
            {t.paywall.restoreBtn}
          </button>
        </header>

        <h1 className="mt-4 text-lg font-semibold leading-snug tracking-tight">
          {t.paywall.headline}
        </h1>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          {t.paywall.subheadline}
        </p>

        {/* Free Verified Raw Telemetry Hook */}
        <div className="mt-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {t.paywall.freeHookSectionLabel}
          </div>

          <div className="mt-1.5 grid grid-cols-2 border border-hairline bg-elevated">
            <div className="border-r border-hairline p-3">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                {t.paywall.rawMedianLabel}
              </div>
              <div className="clinical-metric mt-1 text-lg font-semibold text-ink">
                {report.rawMedianRtMs} ms
              </div>
              <div className="clinical-metric text-[10px] text-muted">
                {report.displayRefreshHz}Hz {t.report.calibratedSuffix}
              </div>
            </div>

            <div className="p-3">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                {t.paywall.sartAutopilotLabel}
              </div>
              <div
                className={`clinical-metric mt-1 text-lg font-semibold ${
                  isSartDeviated ? 'text-deviation' : 'text-ink'
                }`}
              >
                {report.sart.commissionErrors} / {report.sart.noGoTrials}{' '}
                {isSartDeviated ? '[!]' : ''}
              </div>
              <div className="clinical-metric text-[10px] text-muted">
                ({report.sart.commissionErrorPercent.toFixed(1)}%{' '}
                {t.paywall.sartCommissionSuffix})
              </div>
            </div>
          </div>

          <div className="border-x border-b border-hairline bg-elevated px-3 py-2.5 text-xs">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">
              {t.paywall.pmResultLabel}
            </div>
            <div
              className={`mt-0.5 font-medium ${
                isPmDeviated ? 'text-deviation' : 'text-ink'
              }`}
            >
              {pmStatusLabel} ({report.prospectiveMemory.decisionLatencyMs} ms){' '}
              {isPmDeviated ? '[!]' : ''}
            </div>
          </div>
        </div>

        {/* Locked Pro Value Proposition */}
        <div className="mt-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {t.paywall.unlockSectionLabel}
          </div>
          <ul className="mt-1.5 space-y-1 text-xs text-ink">
            <li>• {t.paywall.feature1}</li>
            <li>• {t.paywall.feature2}</li>
            <li>• {t.paywall.feature3}</li>
            <li>• {t.paywall.feature4}</li>
          </ul>
        </div>

        {/* 3-Day Free Trial Transparency Timeline (visible on Annual plan) */}
        {selectedId === '$rc_annual' && (
          <div className="mt-4 border border-hairline bg-elevated p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">
              {t.paywall.timelineTitle}
            </div>
            <div className="mt-2 space-y-2 border-l border-ink pl-3 text-xs">
              <div>
                <div className="font-semibold text-ink">
                  {t.paywall.timelineDay0Title}
                </div>
                <div className="text-[11px] text-muted">
                  {t.paywall.timelineDay0Desc}
                </div>
              </div>
              <div>
                <div className="font-semibold text-ink">
                  {t.paywall.timelineDay2Title}
                </div>
                <div className="text-[11px] text-muted">
                  {t.paywall.timelineDay2Desc}
                </div>
              </div>
              <div>
                <div className="font-semibold text-ink">
                  {t.paywall.timelineDay3Title}
                </div>
                <div className="text-[11px] text-muted">
                  {t.paywall.timelineDay3Desc}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Dual Store Plan Options (Annual Primary Billed Total Prominent per Apple 3.1.2) */}
        <div className="mt-4 space-y-2">
          {plans.map((plan) => {
            const isSelected = plan.identifier === selectedId;
            return (
              <button
                key={plan.identifier}
                type="button"
                onClick={() => {
                  void triggerSelectionHaptic();
                  setSelectedId(plan.identifier);
                }}
                className={`clinical-transition flex w-full items-center justify-between border px-3.5 py-3 text-left ${
                  isSelected
                    ? 'border-2 border-ink bg-elevated'
                    : 'border-hairline bg-surface'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="clinical-metric text-xs font-semibold text-ink">
                      {isSelected ? '(*)' : '( )'} {plan.title}
                    </span>
                    {plan.hasThreeDayFreeTrial && (
                      <span className="border border-ink px-1.5 py-0.5 text-[10px] font-semibold uppercase">
                        {t.paywall.annualBadge}
                      </span>
                    )}
                  </div>
                  {plan.identifier === '$rc_annual' && (
                    <div className="clinical-metric mt-0.5 text-[11px] text-muted">
                      {t.paywall.weeklyEqPrefix} {plan.pricePerWeekEquivalent}
                    </div>
                  )}
                </div>

                {/* Billed total displayed prominently per Apple 3.1.2 */}
                <div className="clinical-metric text-sm font-semibold text-ink">
                  {plan.priceString}
                </div>
              </button>
            );
          })}
        </div>

        {billingService.isWebDevPreviewMode() && (
          <p className="mt-2 text-[11px] text-muted">{t.paywall.sandboxNotice}</p>
        )}

        {statusMessage && (
          <p className="mt-2 border border-hairline bg-elevated p-2 text-xs text-ink">
            {statusMessage}
          </p>
        )}
      </div>

      {/* Primary CTA & Mandatory Store Links */}
      <footer className="mt-4 space-y-2.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            void handlePurchase();
          }}
          className="w-full bg-actionFill py-4 text-xs font-semibold uppercase tracking-wider text-actionText"
        >
          {busy
            ? t.paywall.processingBtn
            : selectedId === '$rc_annual'
              ? `${t.paywall.ctaAnnualTrial} →`
              : `${t.paywall.ctaWeeklyDirect} →`}
        </button>

        <p className="text-[10px] leading-snug text-muted">{t.paywall.legalFooter}</p>

        <div className="flex items-center justify-center gap-4 text-[11px] text-muted">
          <button
            type="button"
            onClick={() => {
              void handleRestore();
            }}
            className="underline underline-offset-2 hover:text-ink"
          >
            {t.paywall.restoreBtn}
          </button>
          <span>·</span>
          <button
            type="button"
            onClick={() => {
              if (typeof navigator !== 'undefined' && !navigator.onLine) {
                setLegalDocModal('TERMS');
              } else {
                void openExternalLegalUrl(LEGAL_URLS.termsOfUse);
              }
            }}
            className="underline underline-offset-2 hover:text-ink"
          >
            {t.paywall.termsLink}
          </button>
          <span>·</span>
          <button
            type="button"
            onClick={() => {
              if (typeof navigator !== 'undefined' && !navigator.onLine) {
                setLegalDocModal('PRIVACY');
              } else {
                void openExternalLegalUrl(LEGAL_URLS.privacyPolicy);
              }
            }}
            className="underline underline-offset-2 hover:text-ink"
          >
            {t.paywall.privacyLink}
          </button>
        </div>
      </footer>

      {legalDocModal !== null && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-surface/95 p-6 text-ink"
        >
          <div className="max-w-md border border-ink bg-surface p-5">
            <div className="flex items-center justify-between border-b border-hairline pb-2.5">
              <span className="clinical-metric text-xs font-semibold uppercase">
                {legalDocModal === 'TERMS'
                  ? t.paywall.termsModalTitle
                  : t.paywall.privacyModalTitle}
              </span>
              <button
                type="button"
                onClick={() => setLegalDocModal(null)}
                className="text-xs font-semibold uppercase underline"
              >
                {t.common.close}
              </button>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted">
              {legalDocModal === 'TERMS'
                ? t.paywall.termsModalBody
                : t.paywall.privacyModalBody}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
