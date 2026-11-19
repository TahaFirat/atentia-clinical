import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  Bell,
  Check,
  Clock,
  Gamepad2,
  Headphones,
  ShieldCheck,
  Sparkles,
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
  report: CompositeReport;
  onUnlocked: (usedFreeTrial: boolean) => void;
  onContinueBasicFree?: () => void;
}

export const TransparencyPaywallScreen: React.FC<TransparencyPaywallScreenProps> = ({
  report,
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
    <div className="min-h-[100dvh] bg-[#050811] text-white">
      {/* Subtle Luxury Obsidian Radial Atmospheric Glow */}
      <div
        className="safe-screen mx-auto flex max-w-lg flex-col justify-between"
        style={{
          backgroundImage:
            'radial-gradient(ellipse 85% 45% at 50% 0%, rgba(16, 185, 129, 0.16) 0%, rgba(14, 165, 233, 0.09) 42%, rgba(5, 8, 17, 0) 78%)',
        }}
      >
        <div className="space-y-3.5 pb-4">
          {/* Top Bar: Free Basic Dismiss (X) + Editors' Choice Laurel + Restore */}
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
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/8 text-slate-300 transition-colors hover:bg-white/15 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : null}

              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/12 px-3 py-1 text-[11px] font-extrabold tracking-wide text-emerald-300">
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
              className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-bold text-sky-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              {t.paywall.restoreBtn}
            </button>
          </header>

          {/* Luxury Obsidian-Glass Hero Card */}
          <section className="opal-obsidian-card relative overflow-hidden p-5">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-400/15 px-3 py-1 text-[11.5px] font-extrabold text-sky-200">
              <Sparkles className="h-3.5 w-3.5 text-emerald-300" />
              <span>
                {isTr
                  ? 'Günde +1s 24dk Zaman Kazanımı · 5x Daha Ulaşılabilir'
                  : '+1h 24m Reclaimed Daily · 5x More Affordable'}
              </span>
            </div>

            <h1 className="mt-2.5 text-[22px] font-extrabold leading-[1.2] tracking-tight text-white">
              {isTr ? (
                <>
                  Her Gün{' '}
                  <span className="bg-gradient-to-r from-emerald-300 via-cyan-300 to-sky-300 bg-clip-text text-transparent">
                    +1 Saat 24 Dakika Geri Kazan
                  </span>{' '}
                  &amp; Odak Gücünü Katla
                </>
              ) : (
                <>
                  Reclaim{' '}
                  <span className="bg-gradient-to-r from-emerald-300 via-cyan-300 to-sky-300 bg-clip-text text-transparent">
                    1h 24m Every Day
                  </span>{' '}
                  &amp; Sharpen Your Mind
                </>
              )}
            </h1>

            {/* Personalized Assessment Snapshot Strip */}
            <div className="mt-3.5 grid grid-cols-3 gap-2 rounded-2xl border border-white/10 bg-white/[0.06] p-3">
              <div>
                <div className="text-[10.5px] font-bold text-slate-300">
                  {t.paywall.rawMedianLabel}
                </div>
                <div className="clinical-metric mt-0.5 text-[17px] font-extrabold text-white">
                  {report.rawMedianRtMs} ms
                </div>
              </div>
              <div className="border-x border-white/10 px-2">
                <div className="text-[10.5px] font-bold text-slate-300">
                  {isTr ? 'İlk Odak Endeksin' : 'Focus Index'}
                </div>
                <div className="clinical-metric mt-0.5 text-[17px] font-extrabold text-amber-300">
                  {report.compositeCii * 10}
                  <span className="text-[11px] font-bold text-slate-300">/1000</span>
                </div>
              </div>
              <div className="pl-0.5">
                <div className="text-[10.5px] font-bold text-slate-300">
                  {isTr ? 'Kalkan Hedefi' : 'Daily Shield'}
                </div>
                <div className="clinical-metric mt-0.5 text-[17px] font-extrabold text-emerald-300">
                  {isTr ? '+1s 24dk' : '+1h 24m'}
                </div>
              </div>
            </div>
          </section>

          {/* Dual Value Pillars: (1) Opal-Style Shield & 40Hz Audio + (2) 16 Scientific Games */}
          <section className="grid grid-cols-1 gap-2.5">
            <div className="rounded-2xl border border-emerald-400/25 bg-white/[0.045] p-3.5">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-400/30">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[14px] font-extrabold text-white">
                      {isTr
                        ? 'Uygulama Kalkanı, Odak Rutinleri & 40Hz Ses Atmosferleri'
                        : 'App Shield, Focus Schedules & 40Hz Soundscapes'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[12.5px] font-medium leading-snug text-slate-300">
                    {isTr
                      ? 'Instagram, TikTok ve Shorts dürtü duvarı, Derin Kilit modu, otomatik odak saatleri, Kristal Kasası ve 40Hz Gamma / Kahverengi Gürültü sesleri.'
                      : 'Mindful intercept shield for Instagram, TikTok & Shorts, Deep Focus Lock, automated schedules, Crystal Vault & real-time 40Hz Gamma audio.'}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-sky-400/25 bg-white/[0.045] p-3.5">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-400/15 text-sky-300 ring-1 ring-sky-400/30">
                  <Gamepad2 className="h-5 w-5" />
                </div>
                <div className="flex-1">
                  <div className="text-[14px] font-extrabold text-white">
                    {isTr
                      ? '16 Bilimsel Zihin Oyunu & 0–1000 Odak Endeksi'
                      : '16 Scientific Brain Games & 0–1000 Focus Index'}
                  </div>
                  <p className="mt-0.5 text-[12.5px] font-medium leading-snug text-slate-300">
                    {isTr
                      ? 'Sonsuz seviyeli dikkat, hafıza, hız, sayı kasası ve çevresel radar oyunları; kilitli günlük seri zinciri ve haftalık RCI gelişim karnesi.'
                      : 'Endless procedural attention, working memory, speed, digit span & peripheral radar games, locked daily chain, and weekly RCI analytics.'}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Clean 2-Card Plan Selector (Annual Default + Monthly Flexible) */}
          {plans.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-0.5">
                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                  {isTr
                    ? 'Planını Seç · İkisinde de İlk 3 Gün 0 TL'
                    : 'Choose Your Plan · Both Include 3 Days Free'}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300">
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
                          ? 'border-emerald-400 bg-gradient-to-r from-emerald-500/18 via-sky-500/12 to-indigo-500/15 shadow-lg'
                          : 'border-white/15 bg-white/[0.04] hover:border-white/30'
                      }`}
                    >
                      {option.savingsBadge && (
                        <span className="absolute -top-2.5 right-3.5 rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 px-2.5 py-0.5 text-[10.5px] font-extrabold text-slate-950 shadow-sm">
                          {option.savingsBadge}
                        </span>
                      )}

                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                              selected
                                ? 'border-emerald-400 bg-emerald-400 text-slate-950'
                                : 'border-slate-500 bg-transparent'
                            }`}
                          >
                            {selected && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                          </div>

                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[15px] font-extrabold text-white">
                                {isAnnual
                                  ? isTr
                                    ? 'Yıllık Süper Avantaj'
                                    : 'Annual Super Value'
                                  : isTr
                                    ? 'Aylık Esnek'
                                    : 'Monthly Flexible'}
                              </span>
                              <span className="rounded-md bg-emerald-400/20 px-1.5 py-0.5 text-[10.5px] font-extrabold text-emerald-300">
                                {isTr ? 'İlk 3 Gün Ücretsiz' : 'First 3 Days Free'}
                              </span>
                            </div>

                            <div className="mt-0.5 text-[12px] font-semibold text-slate-300">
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
                          <div className="clinical-metric text-[15.5px] font-extrabold text-white">
                            {option.priceString}
                          </div>
                          <div className="text-[11px] font-bold text-emerald-300">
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
          <section className="rounded-2xl border border-white/12 bg-white/[0.04] p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-cyan-300">
              <Clock className="h-3.5 w-3.5" />
              <span>
                {isTr
                  ? 'Şeffaf 3 Günlük Deneme Takvimi (Sürpriz Ücret Yok)'
                  : 'Transparent 3-Day Trial Timeline (Zero Surprise Charges)'}
              </span>
            </div>

            <div className="mt-2.5 space-y-2 text-[12.5px]">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-400/20 text-[11px] font-extrabold text-emerald-300">
                  1
                </span>
                <div>
                  <span className="font-extrabold text-white">
                    {isTr ? 'Bugün: 0 TL' : 'Today: $0.00'}
                  </span>{' '}
                  <span className="font-medium text-slate-300">
                    —{' '}
                    {isTr
                      ? 'Uygulama Kalkanı, 40Hz sesler ve 16 oyunun tamamı anında açılır.'
                      : 'Unlock App Shield, 40Hz soundscapes & all 16 games immediately.'}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-400/20 text-sky-300">
                  <Bell className="h-3 w-3" />
                </span>
                <div>
                  <span className="font-extrabold text-white">
                    {isTr ? '2. Gün: Hatırlatma' : 'Day 2: Friendly Reminder'}
                  </span>{' '}
                  <span className="font-medium text-slate-300">
                    —{' '}
                    {isTr
                      ? 'Deneme bitmeden 24 saat önce şeffaf bildirim göndeririz.'
                      : 'We notify you 24 hours before your trial wraps up.'}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-400/20 text-indigo-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                </span>
                <div>
                  <span className="font-extrabold text-white">
                    {isTr
                      ? '3. Gün: İstediğin An Tek Tuşla İptal'
                      : 'Day 3: Cancel Anytime in 1 Tap'}
                  </span>{' '}
                  <span className="font-medium text-slate-300">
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
            <div className="rounded-2xl border border-white/20 bg-white/10 p-3 text-[13px] font-bold text-white">
              {statusMessage}
            </div>
          )}
        </div>

        {/* Primary Luminous CTA & Legal Footer */}
        <footer className="space-y-2.5 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void handlePurchase();
            }}
            className="opal-cta flex w-full items-center justify-center gap-2 py-4 text-[16px] font-extrabold tracking-tight"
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

          <div className="flex items-center justify-center gap-1.5 text-center text-[11.5px] font-bold text-emerald-300">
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
                className="text-[12px] font-bold text-slate-300 underline-offset-2 hover:text-white hover:underline"
              >
                {isTr
                  ? 'Şimdilik Ücretsiz Temel Mod ile Devam Et'
                  : 'Continue with Limited Free Basic Mode'}
              </button>
            </div>
          )}

          <p className="text-center text-[10.5px] font-medium leading-snug text-slate-400">
            {t.paywall.legalFooter}
          </p>

          <div className="flex items-center justify-center gap-4 text-[11.5px] font-bold text-slate-300">
            <button
              type="button"
              onClick={() => {
                void handleRestore();
              }}
              className="hover:text-white hover:underline"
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
              className="hover:text-white hover:underline"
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
              className="hover:text-white hover:underline"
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
    </div>
  );
};
