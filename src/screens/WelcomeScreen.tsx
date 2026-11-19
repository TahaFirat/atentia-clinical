import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Clock,
  ShieldCheck,
  Sparkles,
  Target,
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

  return (
    <div className="safe-screen mx-auto flex max-w-lg flex-col justify-between bg-surface text-ink">
      {/* Top Brand Header */}
      <header className="flex items-center justify-between pb-3">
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
            <div className="text-[13px] font-semibold text-muted">
              {t.common.labRef}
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
      <main className="my-auto space-y-4 py-2">
        {/* Hero Card */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#1E1B4B] p-6 text-white shadow-lg">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-3 py-1 text-xs font-bold text-emerald-300 ring-1 ring-emerald-400/30">
            <Zap className="h-3.5 w-3.5" />
            <span>{t.welcome.badge}</span>
          </div>

          <h1 className="mt-3.5 text-[26px] font-extrabold leading-[1.18] tracking-tight text-white">
            {t.welcome.headlineLine1}
            <br />
            <span className="bg-gradient-to-r from-emerald-300 to-sky-300 bg-clip-text text-transparent">
              {t.welcome.headlineLine2}
            </span>
          </h1>

          <p className="mt-2.5 text-[15px] font-medium leading-relaxed text-slate-200">
            {t.welcome.description}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2.5 pt-1 text-xs font-semibold text-slate-200">
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5">
              <Clock className="h-3.5 w-3.5 text-sky-300" />
              {t.welcome.specDurationValue}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
              {t.welcome.specPrivacyValue}
            </span>
          </div>
        </section>

        {/* 3 Clear Feature Steps */}
        <section className="space-y-2.5">
          <div className="app-card flex items-start gap-3.5 p-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accentSoft text-accent">
              <Zap className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[15px] font-bold text-ink">{t.welcome.card1Title}</div>
              <div className="mt-0.5 text-[13.5px] font-medium leading-snug text-muted">
                {t.welcome.card1Desc}
              </div>
            </div>
          </div>

          <div className="app-card flex items-start gap-3.5 p-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-optimalSoft text-optimal">
              <Target className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[15px] font-bold text-ink">{t.welcome.card2Title}</div>
              <div className="mt-0.5 text-[13.5px] font-medium leading-snug text-muted">
                {t.welcome.card2Desc}
              </div>
            </div>
          </div>

          <div className="app-card flex items-start gap-3.5 p-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-cautionSoft text-caution">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[15px] font-bold text-ink">{t.welcome.card3Title}</div>
              <div className="mt-0.5 text-[13.5px] font-medium leading-snug text-muted">
                {t.welcome.card3Desc}
              </div>
            </div>
          </div>
        </section>

        {/* Age Bracket Selector Card */}
        <section className="app-card p-4">
          <div className="text-[13.5px] font-bold text-ink">
            {t.welcome.ageBracketLabel}
          </div>
          <div className="mt-2.5 grid grid-cols-5 gap-2">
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
                  className={`clinical-metric rounded-xl border py-2.5 text-[13px] font-bold transition-all ${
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
            <span>{t.welcome.resumeDashboardButton}</span>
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

        <div className="pt-1 text-center">
          <button
            type="button"
            onClick={() => setMethodologyOpen(true)}
            className="inline-flex items-center gap-1.5 text-[13px] font-bold text-accent hover:underline"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>{t.welcome.methodologyButton}</span>
          </button>
          <p className="mt-1 text-[12px] font-medium text-muted">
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
