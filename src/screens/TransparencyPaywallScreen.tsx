import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Sparkles,
  Zap,
} from 'lucide-react';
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

  const isPmPassed =
    report.prospectiveMemory.status === 'PASS_DIRECT' ||
    report.prospectiveMemory.status === 'PASS_HESITANT';
  const isSartClean = report.sart.commissionErrors === 0;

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
      <div className="space-y-3.5">
        {/* Header */}
        <header className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-optimalSoft px-3.5 py-1 text-xs font-bold text-optimal">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>{t.paywall.topStatus}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              void handleRestore();
            }}
            className="text-[13px] font-bold text-accent hover:underline"
          >
            {t.paywall.restoreBtn}
          </button>
        </header>

        <div>
          <h1 className="text-[23px] font-extrabold leading-tight tracking-tight text-ink">
            {t.paywall.headline}
          </h1>
          <p className="mt-1 text-[14px] font-medium leading-relaxed text-muted">
            {t.paywall.subheadline}
          </p>
        </div>

        {/* Free Instant Summary Cards (Friendly, Zero Confusion) */}
        <section className="app-card p-4">
          <div className="text-[13px] font-bold text-accent">
            {t.paywall.freeHookSectionLabel}
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-surface p-3">
              <div className="text-[12.5px] font-bold text-muted">
                {t.paywall.rawMedianLabel}
              </div>
              <div className="clinical-metric mt-1 text-[22px] font-extrabold text-ink">
                {report.rawMedianRtMs} ms
              </div>
              <div className="text-[11.5px] font-semibold text-optimal">
                {report.displayRefreshHz}Hz {t.report.calibratedSuffix}
              </div>
            </div>

            <div className="rounded-2xl bg-surface p-3">
              <div className="text-[12.5px] font-bold text-muted">
                {t.paywall.sartAutopilotLabel}
              </div>
              <div
                className={`clinical-metric mt-1 text-[22px] font-extrabold ${
                  isSartClean ? 'text-optimal' : 'text-caution'
                }`}
              >
                {report.sart.commissionErrors} / {report.sart.noGoTrials}
              </div>
              <div className="text-[11.5px] font-semibold text-muted">
                {report.sart.commissionErrors} {t.paywall.sartCommissionSuffix}
              </div>
            </div>
          </div>

          <div
            className={`mt-2.5 rounded-2xl px-3.5 py-2.5 text-[13px] font-bold ${
              isPmPassed
                ? 'bg-optimalSoft text-optimal'
                : 'bg-cautionSoft text-caution'
            }`}
          >
            <div className="text-[11.5px] opacity-85">{t.paywall.pmResultLabel}</div>
            <div className="mt-0.5">{pmStatusLabel}</div>
          </div>
        </section>

        {/* Pro Features Card */}
        <section className="app-card p-4">
          <div className="flex items-center gap-1.5 text-[14px] font-extrabold text-ink">
            <Sparkles className="h-4 w-4 text-accent" />
            <span>{t.paywall.unlockSectionLabel}</span>
          </div>
          <ul className="mt-2.5 space-y-2 text-[13.5px] font-semibold text-ink">
            {[
              t.paywall.feature1,
              t.paywall.feature2,
              t.paywall.feature3,
              t.paywall.feature4,
            ].map((feat, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-optimalSoft text-optimal">
                  <Check className="h-3.5 w-3.5" />
                </span>
                <span>{feat}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* 3-Day Free Trial Timeline */}
        {selectedId === '$rc_annual' && (
          <section className="rounded-2xl border border-accent/25 bg-accentSoft p-3.5">
            <div className="flex items-center gap-1.5 text-[13px] font-extrabold text-accent">
              <Clock className="h-4 w-4" />
              <span>{t.paywall.timelineTitle}</span>
            </div>
            <div className="mt-2 space-y-2 border-l-2 border-accent/40 pl-3 text-[13px]">
              <div>
                <div className="font-extrabold text-ink">{t.paywall.timelineDay0Title}</div>
                <div className="text-[12px] font-medium text-muted">
                  {t.paywall.timelineDay0Desc}
                </div>
              </div>
              <div>
                <div className="font-extrabold text-ink">{t.paywall.timelineDay2Title}</div>
                <div className="text-[12px] font-medium text-muted">
                  {t.paywall.timelineDay2Desc}
                </div>
              </div>
              <div>
                <div className="font-extrabold text-ink">{t.paywall.timelineDay3Title}</div>
                <div className="text-[12px] font-medium text-muted">
                  {t.paywall.timelineDay3Desc}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Plan Options */}
        <section className="space-y-2">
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
                className={`clinical-transition flex w-full items-center justify-between rounded-2xl border p-3.5 text-left ${
                  isSelected
                    ? 'border-2 border-accent bg-card shadow-card'
                    : 'border-hairline bg-card/80'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      isSelected
                        ? 'border-accent bg-accent text-white'
                        : 'border-hairline bg-surface'
                    }`}
                  >
                    {isSelected && <Check className="h-3.5 w-3.5" />}
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[15px] font-extrabold text-ink">
                        {plan.title}
                      </span>
                      {plan.hasThreeDayFreeTrial && (
                        <span className="rounded-full bg-optimal px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                          {t.paywall.annualBadge}
                        </span>
                      )}
                    </div>
                    {plan.identifier === '$rc_annual' && (
                      <div className="mt-0.5 text-[12.5px] font-semibold text-muted">
                        {t.paywall.weeklyEqPrefix} {plan.pricePerWeekEquivalent}
                      </div>
                    )}
                  </div>
                </div>

                {/* Billed total prominently displayed per Apple Guideline 3.1.2 */}
                <div className="clinical-metric text-[16px] font-extrabold text-ink">
                  {plan.priceString}
                </div>
              </button>
            );
          })}
        </section>

        {billingService.isWebDevPreviewMode() && (
          <p className="text-[12px] font-semibold text-muted">{t.paywall.sandboxNotice}</p>
        )}

        {statusMessage && (
          <div className="rounded-2xl border border-hairline bg-card p-3 text-[13.5px] font-bold text-ink">
            {statusMessage}
          </div>
        )}
      </div>

      {/* Primary CTA & Legal Links */}
      <footer className="mt-4 space-y-2.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            void handlePurchase();
          }}
          className="primary-cta flex w-full items-center justify-center gap-2 py-4 text-[16px] font-extrabold"
        >
          <Zap className="h-5 w-5" />
          <span>
            {busy
              ? t.paywall.processingBtn
              : selectedId === '$rc_annual'
                ? t.paywall.ctaAnnualTrial
                : t.paywall.ctaWeeklyDirect}
          </span>
          {!busy && <ArrowRight className="h-5 w-5" />}
        </button>

        <p className="text-center text-[11.5px] font-medium leading-snug text-muted">
          {t.paywall.legalFooter}
        </p>

        <div className="flex items-center justify-center gap-4 text-[12.5px] font-bold text-muted">
          <button
            type="button"
            onClick={() => {
              void handleRestore();
            }}
            className="hover:text-ink hover:underline"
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
            className="hover:text-ink hover:underline"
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
            className="hover:text-ink hover:underline"
          >
            {t.paywall.privacyLink}
          </button>
        </div>
      </footer>

      {legalDocModal !== null && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-6 text-ink backdrop-blur-sm"
        >
          <div className="app-card max-w-md p-6">
            <div className="flex items-center justify-between border-b border-hairline pb-3">
              <span className="text-[16px] font-extrabold text-ink">
                {legalDocModal === 'TERMS'
                  ? t.paywall.termsModalTitle
                  : t.paywall.privacyModalTitle}
              </span>
              <button
                type="button"
                onClick={() => setLegalDocModal(null)}
                className="rounded-lg bg-elevated px-3 py-1 text-xs font-bold text-ink"
              >
                {t.common.close}
              </button>
            </div>
            <p className="mt-3.5 text-[14px] font-medium leading-relaxed text-muted">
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
