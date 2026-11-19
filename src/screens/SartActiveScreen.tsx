import React, { useEffect, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { WarmupCanvas, SartCanvas } from '../battery/SartCanvas';
import { useI18n } from '../i18n/I18nProvider';
import {
  setChronometryHapticsLock,
  triggerLightClinicalHaptic,
} from '../services/hapticsService';
import type { RawTrialRecord } from '../types/battery';

interface SartActiveScreenProps {
  sessionId: string;
  onCompleteSart: (
    warmupTrials: RawTrialRecord[],
    sartTrials: RawTrialRecord[],
    detectedHz: number
  ) => void;
}

export const SartActiveScreen: React.FC<SartActiveScreenProps> = ({
  sessionId,
  onCompleteSart,
}) => {
  const { t } = useI18n();
  const [phase, setPhase] = useState<'WARMUP_4S' | 'BRIEFING_2500MS' | 'RUNNING_25S'>(
    'WARMUP_4S'
  );
  const [warmupTrials, setWarmupTrials] = useState<RawTrialRecord[]>([]);
  const [detectedHz, setDetectedHz] = useState<number>(60);
  const [restartNotice, setRestartNotice] = useState<boolean>(false);
  const [runInstanceKey, setRunInstanceKey] = useState<number>(0);

  // Lock haptics during active warmup and active SART
  useEffect(() => {
    if (phase === 'WARMUP_4S' || phase === 'RUNNING_25S') {
      setChronometryHapticsLock(true);
    } else {
      setChronometryHapticsLock(false);
      void triggerLightClinicalHaptic();
    }
    return () => {
      setChronometryHapticsLock(false);
    };
  }, [phase]);

  // 2.5-second briefing transition timer
  useEffect(() => {
    if (phase !== 'BRIEFING_2500MS') return;
    const timer = window.setTimeout(() => {
      setRestartNotice(false);
      setPhase('RUNNING_25S');
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [phase, runInstanceKey]);

  // Background interruption protection (@capacitor/app)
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

  if (phase === 'WARMUP_4S') {
    return (
      <WarmupCanvas
        sessionId={sessionId}
        badgeLabel={t.battery.warmupBadge}
        instructionText={t.battery.warmupInstruction}
        touchZoneLabel={t.battery.TouchZoneLabel}
        onComplete={(wTrials, hz) => {
          setWarmupTrials(wTrials);
          setDetectedHz(hz);
          setPhase('BRIEFING_2500MS');
        }}
      />
    );
  }

  if (phase === 'BRIEFING_2500MS') {
    return (
      <div className="safe-screen mx-auto flex max-w-lg flex-col justify-center bg-surface text-ink">
        <div className="border border-hairline bg-elevated p-6">
          <div className="clinical-metric text-xs font-semibold uppercase tracking-wider text-muted">
            {t.battery.sartBadge}
          </div>
          <h2 className="mt-2 text-lg font-semibold">{t.battery.sartBriefingTitle}</h2>
          <p className="mt-3 text-sm leading-relaxed text-ink">
            {t.battery.sartBriefingBody}
          </p>
          {restartNotice && (
            <p className="mt-3 border-t border-hairline pt-2 text-xs text-deviation">
              {t.common.interruptedRestartNotice}
            </p>
          )}
          <div className="clinical-metric mt-5 text-xs text-muted">
            {t.battery.startingIn} 2.5s · {detectedHz}Hz
          </div>
        </div>
      </div>
    );
  }

  return (
    <SartCanvas
      key={runInstanceKey}
      sessionId={sessionId}
      badgeLabel={t.battery.sartBadge}
      ruleTopText={t.battery.sartRuleTop}
      ruleBottomText={t.battery.sartRuleBottom}
      touchZoneLabel={t.battery.TouchZoneLabel}
      touchZoneSub={t.battery.TouchZoneSub}
      initialHz={detectedHz}
      onComplete={(sartTrials, finalHz) => {
        setChronometryHapticsLock(false);
        onCompleteSart(warmupTrials, sartTrials, finalHz);
      }}
    />
  );
};
