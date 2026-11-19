import React, { useState } from 'react';
import { Capacitor } from '@capacitor/core';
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
        paddingTop: 'max(16px, env(safe-area-inset-top))',
        paddingBottom: 'max(20px, env(safe-area-inset-bottom))',
      }}
    >
      <div className="flex items-center justify-between border-b border-hairline px-6 pb-3">
        <span className="clinical-metric text-xs font-semibold uppercase tracking-wider">
          {t.protocol.osGuide.modalTitle}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="border border-hairline px-3 py-1.5 text-xs font-semibold uppercase tracking-wider hover:border-ink"
        >
          {t.common.close}
        </button>
      </div>

      <div className="px-6 pt-4">
        <div className="grid grid-cols-2 border border-hairline">
          <button
            type="button"
            onClick={() => setSelectedOs('ios')}
            className={`py-2.5 text-xs font-semibold uppercase tracking-wider ${
              selectedOs === 'ios'
                ? 'bg-actionFill text-actionText'
                : 'bg-surface text-muted'
            }`}
          >
            {t.protocol.osGuide.iosTab}
          </button>
          <button
            type="button"
            onClick={() => setSelectedOs('android')}
            className={`py-2.5 text-xs font-semibold uppercase tracking-wider ${
              selectedOs === 'android'
                ? 'bg-actionFill text-actionText'
                : 'bg-surface text-muted'
            }`}
          >
            {t.protocol.osGuide.androidTab}
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-5">
        {selectedOs === 'ios' ? (
          <div className="space-y-6">
            <div className="border border-hairline p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-ink">
                {t.protocol.osGuide.iosDelayTitle}
              </h3>
              <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-muted">
                {t.protocol.osGuide.iosDelaySteps.map((step, i) => (
                  <li key={i} className="flex gap-2.5">
                    <span className="clinical-metric font-semibold text-ink">
                      0{i + 1}.
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="border border-hairline bg-elevated p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-ink">
                {t.protocol.osGuide.iosGrayscaleTitle}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                {t.protocol.osGuide.iosGrayscaleBody}
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="border border-hairline p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-ink">
                {t.protocol.osGuide.androidOneUiTitle}
              </h3>
              <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-muted">
                {t.protocol.osGuide.androidOneUiSteps.map((step, i) => (
                  <li key={i} className="flex gap-2.5">
                    <span className="clinical-metric font-semibold text-ink">
                      0{i + 1}.
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="border border-hairline bg-elevated p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-ink">
                {t.protocol.osGuide.androidStockTitle}
              </h3>
              <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-muted">
                {t.protocol.osGuide.androidStockSteps.map((step, i) => (
                  <li key={i} className="flex gap-2.5">
                    <span className="clinical-metric font-semibold text-ink">
                      0{i + 1}.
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
