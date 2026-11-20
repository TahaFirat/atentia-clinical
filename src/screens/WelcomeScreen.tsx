import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Brain,
  Briefcase,
  Gamepad2,
  GraduationCap,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';
import { triggerSelectionHaptic } from '../services/hapticsService';
import type { AgeBracket, UserFocusGoalKey } from '../types/scoring';
import { MethodologyModal } from './modals/MethodologyModal';

const AGE_BRACKETS: readonly AgeBracket[] = ['18-24', '25-34', '35-44', '45-54', '55+'];

interface WelcomeScreenProps {
  ageBracket: AgeBracket;
  onSelectAgeBracket: (next: AgeBracket) => void;
  focusGoal?: UserFocusGoalKey;
  onSelectFocusGoal?: (goal: UserFocusGoalKey) => void;
  hasExistingReport: boolean;
  hasActiveProtocol: boolean;
  onStartAssessment: () => void;
  onOpenExistingReport: () => void;
  onOpenProtocolDashboard: () => void;
  onSkipToApp?: () => void;
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  ageBracket,
  onSelectAgeBracket,
  focusGoal = 'REDUCE_SCROLLING',
  onSelectFocusGoal,
  hasExistingReport,
  hasActiveProtocol,
  onStartAssessment,
  onOpenExistingReport,
  onOpenProtocolDashboard,
  onSkipToApp,
}) => {
  const { locale, setLocale, t } = useI18n();
  const [methodologyOpen, setMethodologyOpen] = useState(false);
  const isTr = locale === 'tr';

  const goalOptions: ReadonlyArray<{
    key: UserFocusGoalKey;
    labelTr: string;
    labelEn: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      key: 'REDUCE_SCROLLING',
      labelTr: 'Sosyal Medyayı Azalt',
      labelEn: 'Block Social Feeds',
      Icon: ShieldCheck,
    },
    {
      key: 'STUDY_EXAM',
      labelTr: 'Ders & Sınav Odağı',
      labelEn: 'Study & Exams',
      Icon: GraduationCap,
    },
    {
      key: 'WORK_PRODUCTIVITY',
      labelTr: 'İş Verimliliği',
      labelEn: 'Deep Work',
      Icon: Briefcase,
    },
    {
      key: 'SHARP_MEMORY',
      labelTr: 'Güçlü Hafıza',
      labelEn: 'Sharp Memory',
      Icon: Brain,
    },
  ];

  return (
    <div className="safe-screen mx-auto flex max-w-lg flex-col justify-between bg-surface text-ink">
      {/* Clean Brand Header */}
      <header className="flex items-center justify-between pb-2">
        <div className="flex items-center gap-3">
          <img
            src="/app-icon-192.png"
            alt={t.common.appName}
            className="h-10 w-10 rounded-2xl border border-hairline shadow-sm"
          />
          <div>
            <div className="text-[17px] font-extrabold tracking-tight text-ink">
              {t.common.appName}
            </div>
            <div className="text-[12px] font-semibold text-muted">
              {t.welcome.badge}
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
              locale === 'tr' ? 'bg-actionFill text-white shadow-sm' : 'text-muted hover:text-ink'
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
              locale === 'en' ? 'bg-actionFill text-white shadow-sm' : 'text-muted hover:text-ink'
            }`}
          >
            EN
          </button>
        </div>
      </header>

      {/* Calm, At-a-Glance First-Time Onboarding Body */}
      <main className="my-auto space-y-3 py-1">
        <section className="clinical-hero-surface relative overflow-hidden p-5 text-white">
          <h1 className="text-[24px] font-extrabold leading-[1.18] tracking-tight text-white">
            {t.welcome.headlineLine1}
            <br />
            <span className="text-teal-300">{t.welcome.headlineLine2}</span>
          </h1>

          <p className="mt-2 text-[13.5px] font-medium leading-relaxed text-slate-200">
            {t.welcome.description}
          </p>

          {/* 3 Single-Glance Value Rows inside Hero */}
          <div className="mt-3.5 space-y-2 rounded-2xl border border-white/10 bg-white/[0.06] p-3">
            <div className="flex items-center gap-2.5 text-[12.5px]">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-400/20 text-emerald-300">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <span className="font-extrabold text-white">{t.welcome.card1Title}: </span>
                <span className="font-medium text-slate-200">{t.welcome.card1Desc}</span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 text-[12.5px]">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-400/20 text-sky-300">
                <Zap className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <span className="font-extrabold text-white">{t.welcome.card2Title}: </span>
                <span className="font-medium text-slate-200">{t.welcome.card2Desc}</span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 text-[12.5px]">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-400/20 text-amber-300">
                <Gamepad2 className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <span className="font-extrabold text-white">{t.welcome.card3Title}: </span>
                <span className="font-medium text-slate-200">{t.welcome.card3Desc}</span>
              </div>
            </div>
          </div>
        </section>

        {/* Single Compact Personalization Card: Goal + Age Group */}
        <section className="clinical-card space-y-3 p-3.5">
          <div>
            <div className="text-[12.5px] font-extrabold text-ink">
              {isTr ? 'Öncelikli Hedefin' : 'Your Main Goal'}
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
              {goalOptions.map((opt) => {
                const selected = focusGoal === opt.key;
                const IconComp = opt.Icon;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      void triggerSelectionHaptic();
                      onSelectFocusGoal?.(opt.key);
                    }}
                    className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs font-bold transition-all ${
                      selected
                        ? 'border-accent bg-accentSoft text-accent shadow-sm'
                        : 'border-hairline bg-surface text-ink hover:border-accent/60'
                    }`}
                  >
                    <IconComp className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{isTr ? opt.labelTr : opt.labelEn}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-[12.5px] font-extrabold text-ink">
              {t.welcome.ageBracketLabel}
            </div>
            <div className="mt-1.5 grid grid-cols-5 gap-1.5">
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
                    className={`clinical-metric rounded-xl border py-2 text-xs font-bold transition-all ${
                      selected
                        ? 'border-accent bg-actionFill text-white shadow-sm'
                        : 'border-hairline bg-surface text-ink hover:border-accent'
                    }`}
                  >
                    {bracket}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Clear Dual-Choice Footer Actions */}
      <footer className="space-y-2 pt-1.5">
        <button
          type="button"
          onClick={onStartAssessment}
          className="clinical-cta flex w-full items-center justify-center gap-2 py-4 text-[15.5px] font-extrabold tracking-tight"
        >
          <span>{t.welcome.startButton}</span>
          <ArrowRight className="h-5 w-5" />
        </button>

        {hasActiveProtocol ? (
          <button
            type="button"
            onClick={onOpenProtocolDashboard}
            className="clinical-transition flex w-full items-center justify-center gap-2 rounded-2xl border border-accent bg-card py-3 text-[13.5px] font-bold text-accent"
          >
            <span>{t.welcome.resumeDashboardButton}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        ) : onSkipToApp ? (
          <button
            type="button"
            onClick={() => {
              void triggerSelectionHaptic();
              onSkipToApp();
            }}
            className="clinical-transition w-full rounded-2xl border border-hairline bg-card py-3 text-[13.5px] font-bold text-ink shadow-sm hover:border-accent"
          >
            {isTr
              ? 'Şimdi Atla, Doğrudan Uygulamaya Geç'
              : 'Skip for Now, Open App Directly'}
          </button>
        ) : null}

        {hasExistingReport && !hasActiveProtocol && (
          <button
            type="button"
            onClick={onOpenExistingReport}
            className="clinical-transition w-full rounded-2xl border border-hairline bg-card py-3 text-[13.5px] font-bold text-ink shadow-sm"
          >
            {t.welcome.viewReportButton}
          </button>
        )}

        <div className="pt-0.5 text-center">
          <button
            type="button"
            onClick={() => setMethodologyOpen(true)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-accent hover:underline"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>{t.welcome.methodologyButton}</span>
          </button>
          <p className="mt-0.5 text-[11px] font-medium text-muted">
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
