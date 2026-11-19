import React from 'react';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { ExternalLink, ShieldCheck, X } from 'lucide-react';
import { ACADEMIC_REFERENCES } from '../../i18n/academicReferences';
import { useI18n } from '../../i18n/I18nProvider';

interface MethodologyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const MethodologyModal: React.FC<MethodologyModalProps> = ({ isOpen, onClose }) => {
  const { locale, t } = useI18n();

  if (!isOpen) return null;

  const openCitationUrl = async (url: string) => {
    if (Capacitor.isNativePlatform()) {
      try {
        await Browser.open({ url });
        return;
      } catch {
        // Fallback to window.open
      }
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex flex-col bg-surface text-ink"
      style={{
        paddingTop: 'max(18px, env(safe-area-inset-top))',
        paddingBottom: 'max(22px, env(safe-area-inset-bottom))',
      }}
    >
      <div className="mx-auto flex w-full max-w-lg items-center justify-between px-5 pb-3">
        <div>
          <div className="text-[18px] font-extrabold text-ink">
            {t.methodology.modalTitle}
          </div>
          <div className="text-[12.5px] font-semibold text-muted">
            {t.methodology.subtitle}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 rounded-xl border border-hairline bg-card px-3.5 py-2 text-xs font-bold text-ink shadow-sm"
        >
          <X className="h-4 w-4" />
          <span>{t.common.close}</span>
        </button>
      </div>

      <div className="mx-auto flex-1 w-full max-w-lg space-y-4 overflow-y-auto px-5 py-3">
        <div className="app-card p-4">
          <div className="flex items-center gap-2 text-[14.5px] font-extrabold text-accent">
            <ShieldCheck className="h-4 w-4" />
            <span>{t.methodology.hardwareIsolationTitle}</span>
          </div>
          <p className="mt-2 text-[13.5px] font-medium leading-relaxed text-muted">
            {t.methodology.hardwareIsolationBody}
          </p>
        </div>

        <div className="rounded-2xl border border-caution/30 bg-cautionSoft p-4">
          <p className="text-[13px] font-semibold leading-relaxed text-ink">
            {t.methodology.medicalDisclaimer}
          </p>
        </div>

        <h2 className="pt-1 text-[14px] font-extrabold text-ink">
          {t.methodology.referencesHeading}
        </h2>

        <div className="space-y-2.5">
          {ACADEMIC_REFERENCES.map((ref) => (
            <div key={ref.id} className="app-card p-3.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[13px] font-extrabold text-accent">
                  #{ref.id} · {ref.domain[locale]}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void openCitationUrl(ref.url);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-accentSoft px-2.5 py-1 text-xs font-bold text-accent"
                >
                  <span>{t.methodology.openSourceLink}</span>
                  <ExternalLink className="h-3 w-3" />
                </button>
              </div>
              <div className="mt-1 text-[13.5px] font-bold text-ink">
                {ref.authorsAndYear}
              </div>
              <div className="mt-0.5 text-[13px] font-medium italic text-muted">
                {ref.title}
              </div>
              <div className="mt-0.5 text-xs font-semibold text-muted">{ref.venue}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
