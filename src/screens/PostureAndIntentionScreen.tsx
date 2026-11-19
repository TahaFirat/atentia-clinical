import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Brain, CheckCircle2, Smartphone, XCircle } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';

interface PostureAndIntentionScreenProps {
  onBack: () => void;
  onStartCalibratedBattery: (pmEncodingDurationMs: number) => void;
}

export const PostureAndIntentionScreen: React.FC<PostureAndIntentionScreenProps> = ({
  onBack,
  onStartCalibratedBattery,
}) => {
  const { t } = useI18n();
  const mountPerfRef = useRef<number>(performance.now());
  const [remainingMs, setRemainingMs] = useState<number>(1800);

  useEffect(() => {
    mountPerfRef.current = performance.now();
    const interval = window.setInterval(() => {
      const elapsed = performance.now() - mountPerfRef.current;
      const rem = Math.max(0, 1800 - elapsed);
      setRemainingMs(rem);
      if (rem <= 0) {
        window.clearInterval(interval);
      }
    }, 100);

    return () => {
      window.clearInterval(interval);
    };
  }, []);

  const isLocked = remainingMs > 0;

  return (
    <div className="safe-screen mx-auto flex max-w-lg flex-col justify-between bg-surface text-ink">
      <header className="flex items-center justify-between pb-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-xl border border-hairline bg-card px-3.5 py-2 text-[13.5px] font-bold text-ink shadow-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t.common.back}</span>
        </button>
        <span className="rounded-full bg-accentSoft px-3.5 py-1.5 text-xs font-bold text-accent">
          {t.posture.stepBadge}
        </span>
      </header>

      <main className="my-auto space-y-4 py-3">
        <div>
          <h1 className="text-[24px] font-extrabold leading-tight tracking-tight text-ink">
            {t.posture.title}
          </h1>
          <p className="mt-2 text-[15px] font-medium leading-relaxed text-muted">
            {t.posture.subtitle}
          </p>
        </div>

        {/* Visual Memory Challenge Card with Screen Mini-Diagram */}
        <div className="rounded-3xl border-2 border-accent bg-card p-5 shadow-card">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accentSoft text-accent">
              <Brain className="h-5 w-5" />
            </div>
            <span className="text-[15px] font-extrabold text-accent">
              {t.posture.intentionBoxLabel}
            </span>
          </div>

          <p className="mt-3.5 text-[15.5px] font-semibold leading-relaxed text-ink">
            {t.posture.intentionRuleLead}{' '}
            <span className="rounded-md bg-deviationSoft px-1.5 py-0.5 font-extrabold text-deviation">
              {t.posture.intentionRuleDoNotTap}
            </span>
          </p>

          <p className="mt-2.5 text-[15.5px] font-extrabold leading-relaxed text-ink">
            {t.posture.intentionRuleSealInstruction}
          </p>

          {/* Visual Mini Screen Preview */}
          <div className="mt-4 rounded-2xl border border-hairline bg-surface p-3.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-optimal">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {t.posture.previewTopRightLabel}
              </span>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-optimal bg-optimalSoft shadow-sm">
                <span className="block h-3.5 w-3.5 rounded-sm bg-ink" />
              </span>
            </div>

            <div className="mt-3 flex items-center justify-between rounded-xl border border-deviation/30 bg-deviationSoft px-3 py-2 text-[12.5px] font-bold text-deviation">
              <span className="inline-flex items-center gap-1.5">
                <XCircle className="h-4 w-4 shrink-0" />
                {t.posture.previewBottomAvoidLabel}
              </span>
            </div>
          </div>
        </div>

        {/* Simple Grip Tip */}
        <div className="app-card flex items-start gap-3.5 p-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-elevated text-ink">
            <Smartphone className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[14px] font-bold text-ink">{t.posture.postureHeading}</div>
            <p className="mt-0.5 text-[13.5px] font-medium leading-relaxed text-muted">
              {t.posture.postureBody}
            </p>
          </div>
        </div>
      </main>

      <footer className="pt-2">
        <button
          type="button"
          disabled={isLocked}
          onClick={() => {
            const encodingDurationMs = Math.max(
              2500,
              Math.round(performance.now() - mountPerfRef.current)
            );
            onStartCalibratedBattery(encodingDurationMs);
          }}
          className={`flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-[16px] font-extrabold transition-all ${
            isLocked
              ? 'cursor-not-allowed border border-hairline bg-elevated text-muted'
              : 'primary-cta'
          }`}
        >
          {isLocked ? (
            <span className="clinical-metric">
              {t.posture.lockedButtonPrefix} ({(remainingMs / 1000).toFixed(1)}s)
            </span>
          ) : (
            <>
              <span>{t.posture.readyButton}</span>
              <ArrowRight className="h-5 w-5" />
            </>
          )}
        </button>
      </footer>
    </div>
  );
};
