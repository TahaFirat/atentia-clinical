import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Clock,
  Gamepad2,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';
import { triggerSelectionHaptic } from '../services/hapticsService';
import type { AgeBracket } from '../types/scoring';
import { MethodologyModal } from './modals/MethodologyModal';

const AGE_BRACKETS: readonly AgeBracket[] = ['18-24', '25-34', '35-44', '45-54', '55+'];

interface WelcomeScreenProps {
  ageBracket: AgeBracket;
  onSelectAgeBracket: (next: AgeBracket) => void;
  hasExistingReport: boolean;
  hasActiveProtocol: boolean;
  onStartAssessment: () => void;
  onOpenExistingReport: () => void;
  onOpenProtocolDashboard: () => void;
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  ageBracket,
  onSelectAgeBracket,
  hasExistingReport,
  hasActiveProtocol,
  onStartAssessment,
  onOpenExistingReport,
  onOpenProtocolDashboard,
}) => {
  const { locale, setLocale, t } = useI18n();
  const [methodologyOpen, setMethodologyOpen] = useState(false);
  const isTr = locale === 'tr';

  return (
    <div className="safe-screen mx-auto flex max-w-lg flex-col justify-between bg-surface text-ink">
      {/* Top Brand Header */}
      <header className="flex items-center justify-between pb-2.5">
        <div className="flex items-center gap-3">
          <img
            src="/app-icon-192.png"
            alt={t.common.appName}
            className="h-11 w-11 rounded-2xl shadow-sm ring-1 ring-black/10"
          />
          <div>
            <div className="text-[17px] font-extrabold tracking-tight text-ink">
              {t.common.appName}
            </div>
            <div className="text-[12.5px] font-semibold text-muted">
              {isTr
                ? 'Ekran Kalkanı & Bilişsel Odak Arenası'
                : 'Screen Shield & Cognitive Focus Arena'}
            </div>
          </div>
        </div>

        <div className="flex items-center rounded-xl border border-hairline bg-card p-1 shadow-sm">
          <button
            type="button"
            onClick={() => {
              void triggerSelectionHaptic();
              void setLocale('tr');
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
              locale === 'tr' ? 'bg-accent text-white shadow-sm' : 'text-muted hover:text-ink'
            }`}
          >
            TR
          </button>
          <button
            type="button"
            onClick={() => {
              void triggerSelectionHaptic();
              void setLocale('en');
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
              locale === 'en' ? 'bg-accent text-white shadow-sm' : 'text-muted hover:text-ink'
            }`}
          >
            EN
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="my-auto space-y-3.5 py-1.5">
        {/* Luxury Obsidian Hero Card */}
        <section className="opal-obsidian-card relative overflow-hidden p-5 text-white">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/15 px-3 py-1 text-xs font-extrabold text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            <span>
              {isTr
                ? 'Ekran Kalkanı + Psikofizik Ölçüm'
                : 'Screen Shield + Psychophysics Lab'}
            </span>
          </div>

          <h1 className="mt-3 text-[25px] font-extrabold leading-[1.18] tracking-tight text-white">
            {isTr ? 'Ekran Süreni Geri Kazan,' : 'Reclaim Your Screen Time,'}
            <br />
            <span className="bg-gradient-to-r from-emerald-300 via-cyan-300 to-sky-300 bg-clip-text text-transparent">
              {isTr ? 'Odak Gücünü 75 Saniyede Ölç' : 'Measure Focus in 75 Seconds'}
            </span>
          </h1>

          <p className="mt-2 text-[14px] font-medium leading-relaxed text-slate-200">
            {isTr
              ? 'Sosyal medya dürtü kalkanı, 40Hz odak sesleri, milisaniye dikkat karnesi ve 16 bilimsel zihin oyunu tek uygulamada.'
              : 'Mindful app blocker shield, 40Hz focus soundscapes, millisecond focus scorecard, and 16 scientific brain games in one place.'}
          </p>

          <div className="mt-3.5 flex flex-wrap items-center gap-2 text-[11.5px] font-bold text-slate-100">
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/10 px-2.5 py-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
              {isTr ? 'Günde +1s 24dk Ekran Kalkanı' : '+1h 24m/day Screen Shield'}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/10 px-2.5 py-1.5">
              <Clock className="h-3.5 w-3.5 text-sky-300" />
              {isTr ? '75 sn Milisaniye Odak Testi' : '75s Millisecond Focus Test'}
            </span>
          </div>
        </section>

        {/* 3 Core Highlights */}
        <section className="space-y-2.5">
          <div className="app-card flex items-start gap-3.5 p-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-optimalSoft text-optimal">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[14.5px] font-extrabold text-ink">
                {isTr ? 'Günde +1s 24dk Ekran Kalkanı' : '+1h 24m Daily Screen Shield'}
              </div>
              <div className="mt-0.5 text-[13px] font-medium leading-snug text-muted">
                {isTr
                  ? 'Instagram, TikTok ve Shorts için dürtü kalkanı, Derin Kilit modu, odak rutinleri ve 40Hz Gamma ses atmosferleri.'
                  : 'Mindful shield for Instagram, TikTok & Shorts, Deep Focus Lock, automated routines, and 40Hz Gamma soundscapes.'}
              </div>
            </div>
          </div>

          <div className="app-card flex items-start gap-3.5 p-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accentSoft text-accent">
              <Zap className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[14.5px] font-extrabold text-ink">
                {isTr ? '75 sn Milisaniye Odak Testi' : '75s Millisecond Focus Test'}
              </div>
              <div className="mt-0.5 text-[13px] font-medium leading-snug text-muted">
                {isTr
                  ? '3 hızlı mini oyunla tepki hızını (ms), refleks frenini ve 0–1000 Odak Endeksini yaş grubuna göre ölç.'
                  : 'Play 3 rapid mini-games to measure reaction speed (ms), impulse braking, and your 0–1000 Focus Index.'}
              </div>
            </div>
          </div>

          <div className="app-card flex items-start gap-3.5 p-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-cautionSoft text-caution">
              <Gamepad2 className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[14.5px] font-extrabold text-ink">
                {isTr
                  ? '16 Bilimsel Zihin Oyunu · Sonsuz Seviye'
                  : '16 Scientific Brain Games · Endless Levels'}
              </div>
              <div className="mt-0.5 text-[13px] font-medium leading-snug text-muted">
                {isTr
                  ? 'Dikkat, hafıza, hız, sayı kasası ve çevresel radar oyunlarıyla her gün yenilenen kilitli seri zinciri.'
                  : 'Attention, memory, speed, digit span & peripheral radar games with a personalized daily streak chain.'}
              </div>
            </div>
          </div>
        </section>

        {/* Age Bracket Selector Card */}
        <section className="app-card p-3.5">
          <div className="text-[13px] font-bold text-ink">
            {t.welcome.ageBracketLabel}
          </div>
          <div className="mt-2 grid grid-cols-5 gap-2">
            {AGE_BRACKETS.map((bracket) => {
              const selected = bracket === ageBracket;
              return (
                <button
                  key={bracket}
                  type="button"
                  onClick={() => {
                    void triggerSelectionHaptic();
                    onSelectAgeBracket(bracket);
                  }}
                  className={`clinical-metric rounded-xl border py-2 text-[13px] font-bold transition-all ${
                    selected
                      ? 'border-accent bg-accent text-white shadow-sm'
                      : 'border-hairline bg-surface text-ink hover:border-accent'
                  }`}
                >
                  {bracket}
                </button>
              );
            })}
          </div>
        </section>
      </main>

      {/* Footer Actions */}
      <footer className="space-y-2.5 pt-2">
        <button
          type="button"
          onClick={onStartAssessment}
          className="primary-cta flex w-full items-center justify-center gap-2 py-4 text-[16px] font-extrabold tracking-tight"
        >
          <span>{t.welcome.startButton}</span>
          <ArrowRight className="h-5 w-5" />
        </button>

        {hasActiveProtocol && (
          <button
            type="button"
            onClick={onOpenProtocolDashboard}
            className="clinical-transition flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-accent bg-card py-3.5 text-[14.5px] font-bold text-accent"
          >
            <span>
              {isTr
                ? 'Kalkan & Günlük Antrenman Arenasına Dön'
                : 'Return to Shield & Daily Focus Arena'}
            </span>
            <ArrowRight className="h-4 w-4" />
          </button>
        )}

        {hasExistingReport && !hasActiveProtocol && (
          <button
            type="button"
            onClick={onOpenExistingReport}
            className="clinical-transition w-full rounded-2xl border border-hairline bg-card py-3.5 text-[14.5px] font-bold text-ink shadow-sm"
          >
            {t.welcome.viewReportButton}
          </button>
        )}

        <div className="pt-0.5 text-center">
          <button
            type="button"
            onClick={() => setMethodologyOpen(true)}
            className="inline-flex items-center gap-1.5 text-[13px] font-bold text-accent hover:underline"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>{t.welcome.methodologyButton}</span>
          </button>
          <p className="mt-1 text-[11.5px] font-medium text-muted">
            {t.welcome.nonMedicalShort}
          </p>
        </div>
      </footer>

      <MethodologyModal
        isOpen={methodologyOpen}
        onClose={() => setMethodologyOpen(false)}
      />
    </div>
  );
};
