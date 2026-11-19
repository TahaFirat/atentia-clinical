import React, { useEffect, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { TaskSwitchCanvas } from '../battery/TaskSwitchCanvas';
import { useI18n } from '../i18n/I18nProvider';
import {
  setChronometryHapticsLock,
  triggerLightClinicalHaptic,
} from '../services/hapticsService';
import type { RawTrialRecord } from '../types/battery';

interface TaskSwitchActiveScreenProps {
  sessionId: string;
  initialHz: number;
  onCompleteTaskSwitch: (switchTrials: RawTrialRecord[], detectedHz: number) => void;
}

export const TaskSwitchActiveScreen: React.FC<TaskSwitchActiveScreenProps> = ({
  sessionId,
  initialHz,
  onCompleteTaskSwitch,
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
            {t.battery.switchBadge}
          </div>
          <h2 className="mt-2 text-lg font-semibold">{t.battery.switchBriefingTitle}</h2>
          <p className="mt-3 text-sm leading-relaxed text-ink">
            {t.battery.switchBriefingBody}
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
    <TaskSwitchCanvas
      key={runInstanceKey}
      sessionId={sessionId}
      badgeLabel={t.battery.switchBadge}
      activeRuleLabel={t.battery.activeRuleLabel}
      ruleParityTitle={t.battery.ruleParityTitle}
      ruleMagnitudeTitle={t.battery.ruleMagnitudeTitle}
      leftButtonTitle={t.battery.leftButtonTitle}
      leftButtonSub={t.battery.leftButtonSub}
      rightButtonTitle={t.battery.rightButtonTitle}
      rightButtonSub={t.battery.rightButtonSub}
      initialHz={initialHz}
      onComplete={(switchTrials, finalHz) => {
        setChronometryHapticsLock(false);
        onCompleteTaskSwitch(switchTrials, finalHz);
      }}
    />
  );
};
