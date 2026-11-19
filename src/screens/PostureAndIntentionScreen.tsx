import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/I18nProvider';

interface PostureAndIntentionScreenProps {
  onBack: () => void;
  onStartCalibratedBattery: (pmEncodingDurationMs: number) => void;
}

/**
 * Screen 2: Ergonomic Posture Alignment & Prospective Memory Delayed Intention Seed (Chiossi et al., 2023).
 * Enforces a mandatory 2500ms reading gate before unlocking the start button.
 */
export const PostureAndIntentionScreen: React.FC<PostureAndIntentionScreenProps> = ({
  onBack,
  onStartCalibratedBattery,
}) => {
  const { t } = useI18n();
  const mountPerfRef = useRef<number>(performance.now());
  const [remainingMs, setRemainingMs] = useState<number>(2500);

  useEffect(() => {
    mountPerfRef.current = performance.now();
    const interval = window.setInterval(() => {
      const elapsed = performance.now() - mountPerfRef.current;
      const rem = Math.max(0, 2500 - elapsed);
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
      <header className="flex items-center justify-between border-b border-hairline pb-3.5">
        <button
          type="button"
          onClick={onBack}
          className="clinical-metric text-xs font-semibold uppercase tracking-wider text-muted hover:text-ink"
        >
          ← {t.common.back}
        </button>
        <span className="clinical-metric text-xs font-semibold uppercase tracking-wider text-muted">
          {t.posture.stepBadge}
        </span>
      </header>

      <main className="my-auto py-6">
        <h1 className="text-[20px] font-semibold leading-snug tracking-tight">
          {t.posture.title}
        </h1>

        <div className="mt-6">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {t.posture.postureHeading}
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-ink">
            {t.posture.postureBody}
          </p>
        </div>

        {/* Prospective Memory Intention Box */}
        <div className="mt-7 border-2 border-ink bg-elevated p-5">
          <div className="flex items-center justify-between">
            <span className="clinical-metric text-[11px] font-semibold uppercase tracking-wider text-ink">
              {t.posture.intentionBoxLabel}
            </span>
            <span className="inline-flex h-5 w-5 items-center justify-center border border-ink">
              <span className="block h-2.5 w-2.5 bg-ink" />
            </span>
          </div>

          <p className="mt-3 text-sm leading-relaxed text-ink">
            {t.posture.intentionRuleLead}{' '}
            <strong className="font-semibold underline underline-offset-2">
              {t.posture.intentionRuleDoNotTap}
            </strong>
          </p>

          <p className="mt-2.5 text-sm font-semibold leading-relaxed text-ink">
            {t.posture.intentionRuleSealInstruction}
          </p>
        </div>
      </main>

      <footer>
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
          className={`clinical-transition w-full py-4 text-xs font-semibold uppercase tracking-wider ${
            isLocked
              ? 'cursor-not-allowed border border-hairline bg-elevated text-muted'
              : 'bg-actionFill text-actionText'
          }`}
        >
          {isLocked ? (
            <span className="clinical-metric">
              {t.posture.lockedButtonPrefix} ({(remainingMs / 1000).toFixed(1)}s)
            </span>
          ) : (
            <span>{t.posture.readyButton} →</span>
          )}
        </button>
      </footer>
    </div>
  );
};
