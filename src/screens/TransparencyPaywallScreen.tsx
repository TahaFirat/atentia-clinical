import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  Clock,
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
} from '../services/billingService';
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
  const [plan, setPlan] = useState<NormalizedPlanOption | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [legalDocModal, setLegalDocModal] = useState<'TERMS' | 'PRIVACY' | null>(null);

  useEffect(() => {
    let active = true;
    void billingService.loadSinglePlanOption(locale).then((loaded) => {
      if (active) {
        setPlan(loaded);
      }
    });
    return () => {
      active = false;
    };
  }, [locale]);

  const handlePurchase = async () => {
    if (!plan || busy) return;
    setBusy(true);
    setStatusMessage(null);
    const outcome = await billingService.purchasePlan(plan);
    setBusy(false);

    if (outcome.success) {
      onUnlocked(true);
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

  const isTr = locale === 'tr';

  return (
    <div className="safe-screen mx-auto flex max-w-lg flex-col justify-between bg-surface text-ink">
      <div className="space-y-3.5 pb-4">
        {/* Top Bar with Restore & Optional Free Basic Dismiss */}
        <header className="flex items-center justify-between">
          {onContinueBasicFree ? (
            <button
              type="button"
              aria-label={t.common.close}
              onClick={onContinueBasicFree}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-hairline bg-card text-muted hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <span className="rounded-full bg-optimalSoft px-3 py-1 text-xs font-extrabold text-optimal">
              {t.paywall.topStatus}
            </span>
          )}

          <button
            type="button"
            onClick={() => {
              void handleRestore();
            }}
            className="text-[13px] font-extrabold text-accent hover:underline"
          >
            {t.paywall.restoreBtn}
          </button>
        </header>

        {/* Hero Value Header */}
        <section className="rounded-3xl bg-gradient-to-br from-[#312E81] via-[#3730A3] to-[#1E1B4B] p-5 text-white shadow-lg">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 px-3 py-1 text-xs font-extrabold text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            <span>
              {isTr ? '3 Gün Tamamen Ücretsiz Dene' : 'Try 3 Days Completely Free'}
            </span>
          </div>

          <h1 className="mt-2.5 text-[23px] font-extrabold leading-tight text-white">
            {isTr
              ? 'Dikkati Gözle Görülür Şekilde Güçlendir'
              : 'Visibly Sharpen Your Focus Every Day'}
          </h1>

          <div className="mt-3 grid grid-cols-2 gap-2.5 rounded-2xl bg-white/10 p-3">
            <div>
              <div className="text-[11.5px] font-bold text-indigo-200">
                {t.paywall.rawMedianLabel}
              </div>
              <div className="clinical-metric text-[20px] font-extrabold text-white">
                {report.rawMedianRtMs} ms
              </div>
            </div>
            <div>
              <div className="text-[11.5px] font-bold text-indigo-200">
                {isTr ? 'İlk Odak Endeksin' : 'Initial Focus Index'}
              </div>
              <div className="clinical-metric text-[20px] font-extrabold text-amber-300">
                {report.compositeCii * 10} / 1000
              </div>
            </div>
          </div>
        </section>

        {/* Everything Included */}
        <section className="app-card p-4">
          <div className="text-[14.5px] font-extrabold text-ink">
            {isTr
              ? 'Tek Üyelikle Sınırsız Açılan Özellikler:'
              : 'Everything Unlocked with Atentia Pro:'}
          </div>
          <ul className="mt-2.5 space-y-2 text-[13.5px] font-semibold text-ink">
            {(isTr
              ? [
                  '12 Farklı Bilimsel Zihin & Odak Oyunu (Sonsuz Seviye ve Varyasyon)',
                  'Her Gün Yenilenen Kişisel Antrenman Zinciri ve Seri (Streak) Sistemi',
                  '0–1000 Odak Endeksi, Yaş Sıralaman ve Haftalık Gelişim Grafiği',
                  'Kestirme Gerektirmeyen Akıllı Sosyal Medya Farkındalık Kalkanı & Odak Sayacı',
                ]
              : [
                  'All 12 Scientific Brain & Focus Games (Endless Levels & Procedural Modes)',
                  'Daily Personalized Locked Training Chain & Streak Progression',
                  '0–1000 Focus Index, Peer Percentile & Weekly Progress Analytics',
                  'Zero-Setup Smart Social Media Mindfulness Nudges & Deep Focus Timer',
                ]
            ).map((feat, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-optimalSoft text-optimal">
                  <Check className="h-3.5 w-3.5" />
                </span>
                <span>{feat}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* Single Transparent Plan Card + 3-Day Free Trial Timeline */}
        {plan && (
          <section className="rounded-3xl border-2 border-accent bg-card p-4 shadow-card">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="inline-block rounded-full bg-optimal px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                  {isTr ? 'İLK 3 GÜN 0 TL · İSTEDİĞİN AN İPTAL' : '3 DAYS $0.00 · CANCEL ANYTIME'}
                </span>
                <div className="mt-1.5 text-[17px] font-extrabold text-ink">
                  {plan.title}
                </div>
                <div className="text-[12.5px] font-semibold text-muted">
                  {plan.dailyEquivalentString}
                </div>
              </div>

              <div className="text-right">
                <div className="text-xs font-bold text-optimal">
                  {isTr ? 'Bugün: 0 TL' : 'Today: $0.00'}
                </div>
                <div className="clinical-metric mt-0.5 text-[17px] font-extrabold text-ink">
                  {plan.priceString}
                </div>
                <div className="text-[11px] font-semibold text-muted">
                  {isTr ? '3 gün sonra' : 'after 3-day trial'}
                </div>
              </div>
            </div>

            <div className="mt-3.5 space-y-1.5 rounded-2xl bg-accentSoft p-3 text-[12.5px]">
              <div className="flex items-center gap-1.5 font-extrabold text-accent">
                <Clock className="h-3.5 w-3.5" />
                <span>
                  {isTr ? 'Sürpriz Ödeme Yok — Şeffaf Takvim:' : 'Zero Surprise Charges:'}
                </span>
              </div>
              <div className="font-semibold text-ink">
                • <strong>{isTr ? 'Bugün:' : 'Today:'}</strong>{' '}
                {isTr
                  ? 'Hiçbir ücret çekilmez, 12 oyunun tamamı anında açılır.'
                  : 'Pay $0.00 today; unlock all 12 focus games immediately.'}
              </div>
              <div className="font-semibold text-ink">
                • <strong>{isTr ? '2. Gün:' : 'Day 2:'}</strong>{' '}
                {isTr
                  ? 'Deneme bitmeden 24 saat önce hatırlatma bildirimi alırsın.'
                  : 'We send a friendly reminder 24h before your trial ends.'}
              </div>
              <div className="font-semibold text-ink">
                • <strong>{isTr ? '3. Gün:' : 'Day 3:'}</strong>{' '}
                {isTr
                  ? 'Memnun kalmazsan tek tuşla iptal et, 0 TL öde.'
                  : 'Cancel in 1 tap anytime before Day 3 ends and pay nothing.'}
              </div>
            </div>
          </section>
        )}

        {statusMessage && (
          <div className="rounded-2xl border border-hairline bg-card p-3 text-[13.5px] font-bold text-ink">
            {statusMessage}
          </div>
        )}
      </div>

      {/* Primary Single CTA & Legal Footer */}
      <footer className="space-y-2.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            void handlePurchase();
          }}
          className="primary-cta flex w-full items-center justify-center gap-2 py-4 text-[16.5px] font-extrabold"
        >
          <Zap className="h-5 w-5" />
          <span>
            {busy
              ? t.paywall.processingBtn
              : isTr
                ? '3 Gün Ücretsiz Denemeyi Başlat (0 TL)'
                : 'Start My 3-Day Free Trial ($0.00)'}
          </span>
          {!busy && <ArrowRight className="h-5 w-5" />}
        </button>

        <div className="flex items-center justify-center gap-1.5 text-center text-[12px] font-bold text-optimal">
          <ShieldCheck className="h-4 w-4" />
          <span>
            {isTr
              ? 'Ödeme öncesi 3 gün boyunca istediğin an ücretsiz iptal hakkı'
              : 'Cancel anytime during your 3-day trial with zero charge'}
          </span>
        </div>

        <p className="text-center text-[11px] font-medium leading-snug text-muted">
          {t.paywall.legalFooter}
        </p>

        <div className="flex items-center justify-center gap-4 text-[12px] font-bold text-muted">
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
