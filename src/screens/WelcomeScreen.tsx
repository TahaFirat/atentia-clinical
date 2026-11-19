import React, { useState } from 'react';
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
      {/* Header */}
      <header className="flex items-start justify-between border-b border-hairline pb-4">
        <div>
          <div className="clinical-metric text-base font-semibold tracking-tight">
            {t.common.appName}
          </div>
          <div className="clinical-metric mt-0.5 text-[11px] text-muted">
            {t.common.labRef}
          </div>
        </div>

        <div className="flex items-center border border-hairline">
          <button
            type="button"
            onClick={() => {
              void triggerSelectionHaptic();
              void setLocale('tr');
            }}
            className={`clinical-metric px-2.5 py-1 text-xs font-semibold ${
              locale === 'tr' ? 'bg-actionFill text-actionText' : 'text-muted'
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
            className={`clinical-metric px-2.5 py-1 text-xs font-semibold ${
              locale === 'en' ? 'bg-actionFill text-actionText' : 'text-muted'
            }`}
          >
            EN
          </button>
        </div>
      </header>

      {/* Main Swiss Minimalist Body (>= 60% whitespace discipline) */}
      <main className="my-auto py-8">
        <h1 className="text-[22px] font-semibold leading-tight tracking-tight">
          {t.welcome.headlineLine1}
          <br />
          {t.welcome.headlineLine2}
        </h1>

        <p className="mt-4 text-[15px] leading-relaxed text-muted">
          {t.welcome.description}
        </p>

        <div className="mt-7">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {t.welcome.ageBracketLabel}
          </div>
          <div className="mt-2 grid grid-cols-5 gap-1.5">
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
                  className={`clinical-metric clinical-transition border py-2 text-xs font-medium ${
                    selected
                      ? 'border-ink bg-actionFill text-actionText'
                      : 'border-hairline bg-surface text-ink hover:border-ink'
                  }`}
                >
                  {bracket}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-6 divide-y divide-hairline border border-hairline bg-elevated">
          <div className="flex items-center justify-between px-3.5 py-2.5 text-xs">
            <span className="font-semibold uppercase tracking-wider text-muted">
              {t.welcome.specDurationLabel}
            </span>
            <span className="clinical-metric font-medium text-ink">
              {t.welcome.specDurationValue}
            </span>
          </div>
          <div className="flex items-center justify-between px-3.5 py-2.5 text-xs">
            <span className="font-semibold uppercase tracking-wider text-muted">
              {t.welcome.specPrivacyLabel}
            </span>
            <span className="clinical-metric font-medium text-ink">
              {t.welcome.specPrivacyValue}
            </span>
          </div>
        </div>
      </main>

      {/* Footer Actions */}
      <footer className="space-y-2.5 pt-2">
        <button
          type="button"
          onClick={onStartAssessment}
          className="clinical-transition w-full bg-actionFill py-4 text-xs font-semibold uppercase tracking-wider text-actionText"
        >
          {t.welcome.startButton} →
        </button>

        {hasActiveProtocol && (
          <button
            type="button"
            onClick={onOpenProtocolDashboard}
            className="clinical-transition w-full border border-ink bg-surface py-3 text-xs font-semibold uppercase tracking-wider text-ink"
          >
            {t.welcome.resumeDashboardButton} →
          </button>
        )}

        {hasExistingReport && !hasActiveProtocol && (
          <button
            type="button"
            onClick={onOpenExistingReport}
            className="clinical-transition w-full border border-hairline bg-surface py-3 text-xs font-semibold uppercase tracking-wider text-ink"
          >
            {t.welcome.viewReportButton}
          </button>
        )}

        <div className="pt-2 text-center">
          <button
            type="button"
            onClick={() => setMethodologyOpen(true)}
            className="text-xs font-medium text-ink underline underline-offset-4 hover:text-muted"
          >
            {t.welcome.methodologyButton}
          </button>
          <p className="mt-1.5 text-[11px] text-muted">{t.welcome.nonMedicalShort}</p>
        </div>
      </footer>

      <MethodologyModal
        isOpen={methodologyOpen}
        onClose={() => setMethodologyOpen(false)}
      />
    </div>
  );
};
