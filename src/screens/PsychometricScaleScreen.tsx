import React, { useState } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';
import { triggerSelectionHaptic } from '../services/hapticsService';
import type {
  LikertValue,
  PsychometricQuestionId,
  PsychometricResponses,
} from '../types/scoring';

const QUESTION_ORDER: readonly PsychometricQuestionId[] = [
  'Q1_CFQ',
  'Q2_MAAS',
  'Q3_MMI',
  'Q4_ASRS',
  'Q5_DISC',
  'Q6_RES',
];

interface PsychometricScaleScreenProps {
  onCompleteScale: (responses: PsychometricResponses) => void;
}

export const PsychometricScaleScreen: React.FC<PsychometricScaleScreenProps> = ({
  onCompleteScale,
}) => {
  const { t } = useI18n();
  const [index, setIndex] = useState<number>(0);
  const [answers, setAnswers] = useState<Partial<PsychometricResponses>>({});
  const [advancing, setAdvancing] = useState<boolean>(false);

  const currentQuestionId = QUESTION_ORDER[index] ?? 'Q1_CFQ';
  const progressPercent = ((index + 1) / QUESTION_ORDER.length) * 100;

  const optionLabels: ReadonlyArray<{ val: LikertValue; label: string }> = [
    { val: 0, label: t.psychometrics.options.never },
    { val: 1, label: t.psychometrics.options.rarely },
    { val: 2, label: t.psychometrics.options.sometimes },
    { val: 3, label: t.psychometrics.options.often },
    { val: 4, label: t.psychometrics.options.almostAlways },
  ];

  const handleSelectOption = (val: LikertValue) => {
    if (advancing) return;
    void triggerSelectionHaptic();

    const updated: Partial<PsychometricResponses> = {
      ...answers,
      [currentQuestionId]: val,
    };
    setAnswers(updated);
    setAdvancing(true);

    window.setTimeout(() => {
      setAdvancing(false);
      if (index < QUESTION_ORDER.length - 1) {
        setIndex((prev) => prev + 1);
      } else {
        onCompleteScale({
          Q1_CFQ: updated.Q1_CFQ ?? 2,
          Q2_MAAS: updated.Q2_MAAS ?? 2,
          Q3_MMI: updated.Q3_MMI ?? 2,
          Q4_ASRS: updated.Q4_ASRS ?? 2,
          Q5_DISC: updated.Q5_DISC ?? 2,
          Q6_RES: updated.Q6_RES ?? 2,
        });
      }
    }, 180);
  };

  return (
    <div className="safe-screen mx-auto flex max-w-lg flex-col justify-between bg-surface text-ink">
      <header>
        <div className="flex items-center justify-between pb-3">
          {index > 0 ? (
            <button
              type="button"
              onClick={() => setIndex((prev) => Math.max(0, prev - 1))}
              className="inline-flex items-center gap-1.5 rounded-xl border border-hairline bg-card px-3 py-1.5 text-[13px] font-bold text-ink shadow-sm"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{t.psychometrics.prevButton}</span>
            </button>
          ) : (
            <span className="rounded-full bg-accentSoft px-3.5 py-1.5 text-xs font-bold text-accent">
              {t.psychometrics.questionCounter}
            </span>
          )}

          <span className="clinical-metric rounded-full bg-card px-3.5 py-1.5 text-xs font-bold text-ink shadow-sm">
            {index + 1} / {QUESTION_ORDER.length}
          </span>
        </div>

        <div className="h-2.5 w-full overflow-hidden rounded-full bg-elevated">
          <div
            className="clinical-transition h-full rounded-full bg-actionFill"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </header>

      <main className="my-auto py-5">
        <div className="app-card p-5">
          <div className="text-[13px] font-bold text-accent">
            {t.psychometrics.timeframeLabel}
          </div>

          <h1 className="mt-2 text-[19px] font-extrabold leading-snug tracking-tight text-ink">
            {t.psychometrics.questions[currentQuestionId]}
          </h1>

          <p className="mt-2 text-[13px] font-medium text-muted">
            {t.psychometrics.helperNote}
          </p>
        </div>

        <div className="mt-4 space-y-2.5">
          {optionLabels.map((opt) => {
            const selected = answers[currentQuestionId] === opt.val;
            return (
              <button
                key={opt.val}
                type="button"
                onClick={() => handleSelectOption(opt.val)}
                className={`clinical-transition flex w-full items-center justify-between rounded-2xl border px-4 py-4 text-left text-[15px] ${
                  selected
                    ? 'border-2 border-accent bg-accentSoft font-extrabold text-accent shadow-sm'
                    : 'border-hairline bg-card font-semibold text-ink shadow-sm hover:border-accent'
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full border ${
                    selected
                      ? 'border-accent bg-actionFill text-white'
                      : 'border-hairline bg-surface'
                  }`}
                >
                  {selected && <Check className="h-3.5 w-3.5" />}
                </span>
              </button>
            );
          })}
        </div>
      </main>

      <footer className="h-2" />
    </div>
  );
};
