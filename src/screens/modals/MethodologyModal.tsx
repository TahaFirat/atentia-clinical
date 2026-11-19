import React from 'react';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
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
        paddingTop: 'max(16px, env(safe-area-inset-top))',
        paddingBottom: 'max(20px, env(safe-area-inset-bottom))',
      }}
    >
      <div className="flex items-center justify-between border-b border-hairline px-6 pb-3">
        <div>
          <div className="clinical-metric text-xs font-semibold uppercase tracking-wider">
            {t.methodology.modalTitle}
          </div>
          <div className="mt-0.5 text-[11px] text-muted">{t.methodology.subtitle}</div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="border border-hairline px-3 py-1.5 text-xs font-semibold uppercase tracking-wider hover:border-ink"
        >
          {t.common.close}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-5">
        <div className="border border-hairline bg-elevated p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-ink">
            {t.methodology.hardwareIsolationTitle}
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            {t.methodology.hardwareIsolationBody}
          </p>
        </div>

        <div className="mt-5 border border-hairline p-4">
          <p className="text-xs leading-relaxed text-ink">
            {t.methodology.medicalDisclaimer}
          </p>
        </div>

        <h2 className="mt-6 text-[11px] font-semibold uppercase tracking-wider text-muted">
          {t.methodology.referencesHeading}
        </h2>

        <div className="mt-3 divide-y divide-hairline border-t border-b border-hairline">
          {ACADEMIC_REFERENCES.map((ref) => (
            <div key={ref.id} className="py-3.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="clinical-metric text-[11px] font-semibold text-ink">
                  [{String(ref.id).padStart(2, '0')}] {ref.domain[locale]}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void openCitationUrl(ref.url);
                  }}
                  className="shrink-0 text-[11px] font-medium underline underline-offset-2 text-ink hover:text-muted"
                >
                  {t.methodology.openSourceLink} ↗
                </button>
              </div>
              <div className="mt-1 text-xs font-medium text-ink">{ref.authorsAndYear}</div>
              <div className="mt-0.5 text-xs italic text-muted">{ref.title}</div>
              <div className="mt-0.5 text-[11px] text-muted">{ref.venue}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
