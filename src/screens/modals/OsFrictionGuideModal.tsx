import React, { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Smartphone, X } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';

interface OsFrictionGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const OsFrictionGuideModal: React.FC<OsFrictionGuideModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { t } = useI18n();
  const detectedPlatform = Capacitor.getPlatform();
  const [selectedOs, setSelectedOs] = useState<'ios' | 'android'>(
    detectedPlatform === 'android' ? 'android' : 'ios'
  );

  if (!isOpen) return null;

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
        <div className="flex items-center gap-2 text-[17px] font-extrabold text-ink">
          <Smartphone className="h-5 w-5 text-accent" />
          <span>{t.protocol.osGuide.modalTitle}</span>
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

      <div className="mx-auto w-full max-w-lg px-5 pt-1">
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-hairline bg-card p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setSelectedOs('ios')}
            className={`rounded-xl py-2.5 text-[13.5px] font-bold ${
              selectedOs === 'ios'
                ? 'bg-accent text-white shadow-sm'
                : 'text-muted hover:text-ink'
            }`}
          >
            {t.protocol.osGuide.iosTab}
          </button>
          <button
            type="button"
            onClick={() => setSelectedOs('android')}
            className={`rounded-xl py-2.5 text-[13.5px] font-bold ${
              selectedOs === 'android'
                ? 'bg-accent text-white shadow-sm'
                : 'text-muted hover:text-ink'
            }`}
          >
            {t.protocol.osGuide.androidTab}
          </button>
        </div>
      </div>

      <div className="mx-auto flex-1 w-full max-w-lg overflow-y-auto px-5 py-4">
        {selectedOs === 'ios' ? (
          <div className="space-y-4">
            <div className="app-card p-4">
              <h3 className="text-[15px] font-extrabold text-ink">
                {t.protocol.osGuide.iosDelayTitle}
              </h3>
              <ol className="mt-3 space-y-2.5 text-[14px] font-medium leading-relaxed text-muted">
                {t.protocol.osGuide.iosDelaySteps.map((step, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="clinical-metric flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accentSoft text-xs font-extrabold text-accent">
                      {i + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="app-card p-4">
              <h3 className="text-[15px] font-extrabold text-ink">
                {t.protocol.osGuide.iosGrayscaleTitle}
              </h3>
              <p className="mt-2 text-[14px] font-medium leading-relaxed text-muted">
                {t.protocol.osGuide.iosGrayscaleBody}
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="app-card p-4">
              <h3 className="text-[15px] font-extrabold text-ink">
                {t.protocol.osGuide.androidOneUiTitle}
              </h3>
              <ol className="mt-3 space-y-2.5 text-[14px] font-medium leading-relaxed text-muted">
                {t.protocol.osGuide.androidOneUiSteps.map((step, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="clinical-metric flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accentSoft text-xs font-extrabold text-accent">
                      {i + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="app-card p-4">
              <h3 className="text-[15px] font-extrabold text-ink">
                {t.protocol.osGuide.androidStockTitle}
              </h3>
              <ol className="mt-3 space-y-2.5 text-[14px] font-medium leading-relaxed text-muted">
                {t.protocol.osGuide.androidStockSteps.map((step, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="clinical-metric flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accentSoft text-xs font-extrabold text-accent">
                      {i + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
