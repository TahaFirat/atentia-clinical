import React, { useEffect, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { PvtCanvas } from '../battery/PvtCanvas';
import { useI18n } from '../i18n/I18nProvider';
import {
  setChronometryHapticsLock,
  triggerLightClinicalHaptic,
} from '../services/hapticsService';
import type { RawTrialRecord } from '../types/battery';

interface PvtActiveScreenProps {
  sessionId: string;
  initialHz: number;
  onCompletePvt: (pvtTrials: RawTrialRecord[], detectedHz: number) => void;
}

export const PvtActiveScreen: React.FC<PvtActiveScreenProps> = ({
  sessionId,
  initialHz,
  onCompletePvt,
}) => {
  const { t } = useI18n();
  const [phase, setPhase] = useState<'BRIEFING_2500MS' | 'RUNNING_25S'>('BRIEFING_2500MS');
  const [restartNotice, setRestartNotice] = useState<boolean>(false);
  const [runInstanceKey, setRunInstanceKey] = useState<number>(0);

  useEffect(() => {
    if (phase === 'RUNNING_25S') {
      setChronometryHapticsLock(true);
    } else {
      setChronometryHapticsLock(false);
      void triggerLightClinicalHaptic();
    }
    return () => {
      setChronometryHapticsLock(false);
    };
  }, [phase]);

  useEffect(() => {
    if (phase !== 'BRIEFING_2500MS') return;
    const timer = window.setTimeout(() => {
      setRestartNotice(false);
      setPhase('RUNNING_25S');
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [phase, runInstanceKey]);

  useEffect(() => {
    if (phase !== 'RUNNING_25S') return;
    let listenerHandle: { remove: () => Promise<void> } | null = null;

    void CapApp.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) {
        setRestartNotice(true);
        setRunInstanceKey((prev) => prev + 1);
        setPhase('BRIEFING_2500MS');
      }
    }).then((h) => {
      listenerHandle = h;
    });

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        setRestartNotice(true);
        setRunInstanceKey((prev) => prev + 1);
        setPhase('BRIEFING_2500MS');
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (listenerHandle) {
        void listenerHandle.remove();
      }
    };
  }, [phase]);

  if (phase === 'BRIEFING_2500MS') {
    return (
      <div className="safe-screen mx-auto flex max-w-lg flex-col justify-center bg-surface text-ink">
        <div className="border border-hairline bg-elevated p-6">
          <div className="clinical-metric text-xs font-semibold uppercase tracking-wider text-muted">
            {t.battery.pvtBadge}
          </div>
          <h2 className="mt-2 text-lg font-semibold">{t.battery.pvtBriefingTitle}</h2>
          <p className="mt-3 text-sm leading-relaxed text-ink">
            {t.battery.pvtBriefingBody}
          </p>
          {restartNotice && (
            <p className="mt-3 border-t border-hairline pt-2 text-xs text-deviation">
              {t.common.interruptedRestartNotice}
            </p>
          )}
          <div className="clinical-metric mt-5 text-xs text-muted">
            {t.battery.startingIn} 2.5s · {initialHz}Hz
          </div>
        </div>
      </div>
    );
  }

  return (
    <PvtCanvas
      key={runInstanceKey}
      sessionId={sessionId}
      badgeLabel={t.battery.pvtBadge}
      ruleTopText={t.battery.pvtRuleTop}
      ruleBottomText={t.battery.pvtRuleBottom}
      falseStartText={t.battery.pvtFalseStart}
      waitText={t.battery.pvtWaitCue}
      touchZoneLabel={t.battery.TouchZoneLabel}
      touchZoneSub={t.battery.TouchZoneSub}
      initialHz={initialHz}
      onComplete={(pvtTrials, finalHz) => {
        setChronometryHapticsLock(false);
        onCompletePvt(pvtTrials, finalHz);
      }}
    />
  );
};
