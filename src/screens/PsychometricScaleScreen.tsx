import React, { useState } from 'react';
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
    }, 160);
  };

  return (
    <div className="safe-screen mx-auto flex max-w-lg flex-col justify-between bg-surface text-ink">
      <header>
        <div className="flex items-center justify-between pb-3">
          {index > 0 ? (
            <button
              type="button"
              onClick={() => setIndex((prev) => Math.max(0, prev - 1))}
              className="clinical-metric text-xs font-semibold uppercase tracking-wider text-muted hover:text-ink"
            >
              ← {t.psychometrics.prevButton}
            </button>
          ) : (
            <span className="clinical-metric text-xs text-muted">ATENTIA</span>
          )}

          <span className="clinical-metric text-xs font-semibold uppercase tracking-wider text-muted">
            {t.psychometrics.questionCounter} {index + 1}/{QUESTION_ORDER.length}
          </span>
        </div>

        <div className="h-[2px] w-full bg-hairline">
          <div
            className="clinical-transition h-full bg-ink"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </header>

      <main className="my-auto py-8">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
          {t.psychometrics.timeframeLabel}
        </div>

        <h1 className="mt-3 text-[18px] font-semibold leading-snug tracking-tight text-ink">
          {t.psychometrics.questions[currentQuestionId]}
        </h1>

        <div className="mt-7 space-y-2">
          {optionLabels.map((opt) => {
            const selected = answers[currentQuestionId] === opt.val;
            return (
              <button
                key={opt.val}
                type="button"
                onClick={() => handleSelectOption(opt.val)}
                className={`clinical-transition flex w-full items-center gap-3.5 border px-4 py-3.5 text-left text-sm ${
                  selected
                    ? 'border-ink bg-elevated font-semibold text-ink'
                    : 'border-hairline bg-surface font-normal text-ink hover:border-ink'
                }`}
              >
                <span className="clinical-metric text-xs text-muted">[{opt.val}]</span>
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </main>

      <footer className="h-4" />
    </div>
  );
};
