import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Award,
  Bell,
  Check,
  Clock,
  Gamepad2,
  Headphones,
  ShieldCheck,
  X,
  Zap,
} from 'lucide-react';
import { LEGAL_URLS, openExternalLegalUrl } from '../constants/legalUrls';
import { useI18n } from '../i18n/I18nProvider';
import {
  billingService,
  type NormalizedPlanOption,
  type PlanIdentifier,
} from '../services/billingService';
import { triggerSelectionHaptic } from '../services/hapticsService';
import type { CompositeReport } from '../types/scoring';

interface TransparencyPaywallScreenProps {
  report?: CompositeReport | null;
  onUnlocked: (usedFreeTrial: boolean) => void;
  onContinueBasicFree?: () => void;
}

export const TransparencyPaywallScreen: React.FC<TransparencyPaywallScreenProps> = ({
  report = null,
  onUnlocked,
  onContinueBasicFree,
}) => {
  const { locale, t } = useI18n();
  const isTr = locale === 'tr';

  const [plans, setPlans] = useState<NormalizedPlanOption[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<PlanIdentifier>('$rc_annual');
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [legalDocModal, setLegalDocModal] = useState<'TERMS' | 'PRIVACY' | null>(null);

  useEffect(() => {
    let active = true;
    void billingService.loadPlanOptions(locale).then((loaded) => {
      if (active) {
        setPlans(loaded);
        const def = loaded.find((p) => p.isDefaultSelected) ?? loaded[0];
        if (def) {
          setSelectedPlanId(def.identifier);
        }
      }
    });
    return () => {
      active = false;
    };
  }, [locale]);

  const activePlan =
    plans.find((p) => p.identifier === selectedPlanId) ?? plans[0] ?? null;

  const handlePurchase = async () => {
    if (!activePlan || busy) return;
    setBusy(true);
    setStatusMessage(null);
    const outcome = await billingService.purchasePlan(activePlan);
    setBusy(false);

    if (outcome.success) {
      onUnlocked(activePlan.hasThreeDayFreeTrial);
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
    <div className="min-h-[100dvh] bg-surface text-ink">
      <div className="safe-screen mx-auto flex max-w-lg flex-col justify-between">
        <div className="space-y-2.5 pb-2">
          {/* Top Bar: Free Basic Dismiss (X) + Trial Badge + Restore */}
          <header className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              {onContinueBasicFree ? (
                <button
                  type="button"
                  aria-label={t.common.close}
                  onClick={() => {
                    void triggerSelectionHaptic();
                    onContinueBasicFree();
                  }}
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-hairline bg-card text-muted transition-colors hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : null}

              <span className="clinical-badge clinical-badge-teal">
                <Award className="h-3.5 w-3.5" />
                <span>
                  {isTr ? 'ATENTIA PRO · 3 GÜN 0 TL' : 'ATENTIA PRO · 3 DAYS $0.00'}
                </span>
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                void handleRestore();
              }}
              className="rounded-full border border-hairline bg-card px-3 py-1 text-xs font-bold text-accent transition-colors hover:border-accent"
            >
              {t.paywall.restoreBtn}
            </button>
          </header>

          {/* Hero Card */}
          <section className="clinical-hero-surface relative overflow-hidden p-4">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-teal-300/30 bg-teal-400/15 px-2.5 py-0.5 text-[11px] font-extrabold text-teal-200">
              <Activity className="h-3.5 w-3.5" />
              <span>
                {isTr
                  ? 'Uygulama Kalkanı & Odak Merkezi'
                  : 'App Shield & Focus Studio'}
              </span>
            </div>

            <h1 className="mt-2 text-[20px] font-extrabold leading-[1.2] tracking-tight text-white">
              {report
                ? t.paywall.headline
                : isTr
                  ? 'Tam Odak Gücünü Aç'
                  : 'Unlock Your Full Focus Toolkit'}
            </h1>
            <p className="mt-1 text-[12.5px] font-medium leading-snug text-slate-200">
              {report
                ? t.paywall.subheadline
                : isTr
                  ? 'Uygulama Kalkanı, odak sesleri ve 20 terapötik zihin egzersizinin tamamını 3 gün ücretsiz dene.'
                  : 'Try OS App Shield, focus soundscapes, and all 20 cognitive therapy trainings free for 3 days.'}
            </p>

            {/* Personalized Assessment Snapshot Strip (or 3-in-1 Summary when opened before assessment) */}
            {report ? (
              <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-2xl border border-white/10 bg-white/[0.06] p-2.5">
                <div>
                  <div className="text-[10px] font-bold text-slate-300">
                    {isTr ? 'Tepki Hızı' : 'Reaction Speed'}
                  </div>
                  <div className="clinical-metric mt-0.5 text-[16px] font-extrabold text-white">
                    {report.rawMedianRtMs} ms
                  </div>
                </div>
                <div className="border-x border-white/10 px-2">
                  <div className="text-[10px] font-bold text-slate-300">
                    {isTr ? 'Odak Puanı' : 'Focus Score'}
                  </div>
                  <div className="clinical-metric mt-0.5 text-[16px] font-extrabold text-teal-300">
                    {report.compositeCii}
                    <span className="text-[10.5px] font-bold text-slate-300">/100</span>
                  </div>
                </div>
                <div className="pl-0.5">
                  <div className="text-[10px] font-bold text-slate-300">
                    {isTr ? 'Geçiş Hızı' : 'Switch Speed'}
                  </div>
                  <div className="clinical-metric mt-0.5 text-[16px] font-extrabold text-sky-300">
                    +{report.taskSwitch.netSwitchCostMs} ms
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-2xl border border-white/10 bg-white/[0.06] p-2.5 text-center">
                <div>
                  <div className="text-[10px] font-bold text-slate-300">
                    {isTr ? 'Kalkan' : 'Shield'}
                  </div>
                  <div className="mt-0.5 text-[12.5px] font-extrabold text-white">
                    {isTr ? 'OS Engelleme' : 'OS Blocking'}
                  </div>
                </div>
                <div className="border-x border-white/10 px-1">
                  <div className="text-[10px] font-bold text-slate-300">
                    {isTr ? 'Odak Sesleri' : 'Soundscapes'}
                  </div>
                  <div className="mt-0.5 text-[12.5px] font-extrabold text-teal-300">
                    40Hz & Akustik
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold text-slate-300">
                    {isTr ? 'Terapi' : 'Therapy'}
                  </div>
                  <div className="mt-0.5 text-[12.5px] font-extrabold text-sky-300">
                    {isTr ? '20 Modül' : '20 Modules'}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Compact Dual Value Pillars */}
          <section className="grid grid-cols-2 gap-2">
            <div className="clinical-card p-3">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-optimalSoft text-optimal">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <span className="text-[12.5px] font-extrabold leading-tight text-ink">
                  {isTr ? 'Uygulama Kalkanı & Sesler' : 'App Shield & Focus Sounds'}
                </span>
              </div>
              <p className="mt-1.5 text-[11.5px] font-medium leading-snug text-muted">
                {isTr
                  ? 'Instagram, TikTok kilidi, Katı Mod ve odak sesleri.'
                  : 'Lock Instagram & TikTok, Strict Mode, and 40Hz audio.'}
              </p>
            </div>

            <div className="clinical-card p-3">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accentSoft text-accent">
                  <Gamepad2 className="h-4 w-4" />
                </div>
                <span className="text-[12.5px] font-extrabold leading-tight text-ink">
                  {isTr ? '20 Terapötik Egzersiz' : '20 Therapy Trainings'}
                </span>
              </div>
              <p className="mt-1.5 text-[11.5px] font-medium leading-snug text-muted">
                {isTr
                  ? '3 aşamalı günlük terapi seansı ve 21 günlük kişisel plan.'
                  : 'Guided 3-step daily therapy & 21-day personal plan.'}
              </p>
            </div>
          </section>

          {/* Clean 2-Card Plan Selector (Annual Default + Monthly Flexible) */}
          {plans.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-0.5">
                <span className="text-xs font-extrabold uppercase tracking-wider text-muted">
                  {isTr
                    ? 'Planını Seç · İkisinde de İlk 3 Gün 0 TL'
                    : 'Choose Your Plan · Both Include 3 Days Free'}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-optimal">
                  <Headphones className="h-3 w-3" />
                  <span>{isTr ? 'Tam Erişim' : 'Full Access'}</span>
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                {plans.map((option) => {
                  const selected = option.identifier === selectedPlanId;
                  const isAnnual = option.identifier === '$rc_annual';
                  return (
                    <button
                      key={option.identifier}
                      type="button"
                      onClick={() => {
                        void triggerSelectionHaptic();
                        setSelectedPlanId(option.identifier);
                      }}
                      className={`relative w-full rounded-2xl border-2 p-3.5 text-left transition-all ${
                        selected
                          ? 'border-accent bg-accentSoft shadow-sm'
                          : 'border-hairline bg-card hover:border-accent/50'
                      }`}
                    >
                      {option.savingsBadge && (
                        <span className="absolute -top-2.5 right-3.5 rounded-full bg-optimal px-2.5 py-0.5 text-[10.5px] font-extrabold text-white shadow-sm">
                          {option.savingsBadge}
                        </span>
                      )}

                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                              selected
                                ? 'border-accent bg-actionFill text-white'
                                : 'border-hairline bg-transparent'
                            }`}
                          >
                            {selected && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                          </div>

                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[15px] font-extrabold text-ink">
                                {isAnnual
                                  ? isTr
                                    ? 'Yıllık Süper Avantaj'
                                    : 'Annual Super Value'
                                  : isTr
                                    ? 'Aylık Esnek'
                                    : 'Monthly Flexible'}
                              </span>
                              <span className="rounded-md bg-optimalSoft px-1.5 py-0.5 text-[10.5px] font-extrabold text-optimal">
                                {isTr ? 'İlk 3 Gün Ücretsiz' : 'First 3 Days Free'}
                              </span>
                            </div>

                            <div className="mt-0.5 text-[12px] font-semibold text-muted">
                              {isAnnual
                                ? isTr
                                  ? `${option.monthlyEquivalentString} · Bugün 0 TL`
                                  : `${option.monthlyEquivalentString} · $0.00 today`
                                : isTr
                                  ? 'İstediğin an tek dokunuşla iptal · Bugün 0 TL'
                                  : 'Month-to-month cancel anytime · $0.00 today'}
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          <div className="clinical-metric text-[15.5px] font-extrabold text-ink">
                            {option.priceString}
                          </div>
                          <div className="text-[11px] font-bold text-optimal">
                            {isTr ? 'Bugün: 0 TL' : 'Today: $0.00'}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Transparent 3-Day Free Trial Timeline */}
          <section className="clinical-card p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-accent">
              <Clock className="h-3.5 w-3.5" />
              <span>
                {isTr
                  ? 'Şeffaf 3 Günlük Deneme Takvimi (Sürpriz Ücret Yok)'
                  : 'Transparent 3-Day Trial Timeline (Zero Surprise Charges)'}
              </span>
            </div>

            <div className="mt-2.5 space-y-2 text-[12.5px]">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-optimalSoft text-[11px] font-extrabold text-optimal">
                  1
                </span>
                <div>
                  <span className="font-extrabold text-ink">
                    {isTr ? 'Bugün: 0 TL' : 'Today: $0.00'}
                  </span>{' '}
                  <span className="font-medium text-muted">
                    —{' '}
                    {isTr
                      ? 'Uygulama Kalkanı, 40Hz sesler ve 16 egzersizin tamamı anında açılır.'
                      : 'Unlock App Shield, 40Hz soundscapes & all 16 trainings immediately.'}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accentSoft text-accent">
                  <Bell className="h-3 w-3" />
                </span>
                <div>
                  <span className="font-extrabold text-ink">
                    {isTr ? '2. Gün: Hatırlatma' : 'Day 2: Friendly Reminder'}
                  </span>{' '}
                  <span className="font-medium text-muted">
                    —{' '}
                    {isTr
                      ? 'Deneme bitmeden 24 saat önce şeffaf bildirim göndeririz.'
                      : 'We notify you 24 hours before your trial wraps up.'}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-optimalSoft text-optimal">
                  <ShieldCheck className="h-3.5 w-3.5" />
                </span>
                <div>
                  <span className="font-extrabold text-ink">
                    {isTr
                      ? '3. Gün: İstediğin An Tek Tuşla İptal'
                      : 'Day 3: Cancel Anytime in 1 Tap'}
                  </span>{' '}
                  <span className="font-medium text-muted">
                    —{' '}
                    {isTr
                      ? 'Profil > Abonelik Yönetimi ekranından 5 saniyede iptal et, 0 TL öde.'
                      : 'Cancel in 5 seconds from Profile or Store settings and pay $0.00.'}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {statusMessage && (
            <div className="clinical-card p-3 text-[13px] font-bold text-ink">
              {statusMessage}
            </div>
          )}
        </div>

        {/* Primary Clinical CTA & Legal Footer */}
        <footer className="space-y-2.5 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void handlePurchase();
            }}
            className="clinical-cta flex w-full items-center justify-center gap-2 py-4 text-[16px] font-extrabold tracking-tight"
          >
            <Zap className="h-5 w-5" />
            <span>
              {busy
                ? t.paywall.processingBtn
                : isTr
                  ? '3 Gün Ücretsiz Denemeyi Başlat (Bugün 0 TL)'
                  : 'Start My 3-Day Free Trial ($0.00 Today)'}
            </span>
            {!busy && <ArrowRight className="h-5 w-5" />}
          </button>

          <div className="flex items-center justify-center gap-1.5 text-center text-[11.5px] font-bold text-optimal">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>
              {activePlan
                ? isTr
                  ? `İlk 3 gün 0 TL, sonra ${activePlan.priceString} · İstediğin an ücretsiz iptal`
                  : `3 days $0.00, then ${activePlan.priceString} · Cancel anytime free`
                : isTr
                  ? 'Ödeme öncesi 3 gün boyunca istediğin an ücretsiz iptal hakkı'
                  : 'Cancel anytime during your 3-day trial with zero charge'}
            </span>
          </div>

          {onContinueBasicFree && (
            <div className="text-center">
              <button
                type="button"
                onClick={onContinueBasicFree}
                className="text-[12px] font-bold text-muted underline-offset-2 hover:text-ink hover:underline"
              >
                {isTr
                  ? 'Şimdilik Ücretsiz Temel Mod ile Devam Et'
                  : 'Continue with Limited Free Basic Mode'}
              </button>
            </div>
          )}

          <p className="text-center text-[10.5px] font-medium leading-snug text-muted">
            {t.paywall.legalFooter}
          </p>

          <div className="flex items-center justify-center gap-4 text-[11.5px] font-bold text-muted">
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
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6 text-ink backdrop-blur-sm"
          >
            <div className="clinical-card max-w-md p-6">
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
    </div>
  );
};
