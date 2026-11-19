import React, { useEffect, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { ArrowRight, Shuffle } from 'lucide-react';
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
  const [phase, setPhase] = useState<'SWITCH_INTRO' | 'COUNTDOWN_321' | 'RUNNING_25S'>(
    'SWITCH_INTRO'
  );
  const [countdownNum, setCountdownNum] = useState<number>(3);
  const [restartNotice, setRestartNotice] = useState<boolean>(false);
  const [runInstanceKey, setRunInstanceKey] = useState<number>(0);

  useEffect(() => {
    if (phase === 'RUNNING_25S') {
      setChronometryHapticsLock(true);
    } else {
      setChronometryHapticsLock(false);
      if (phase === 'SWITCH_INTRO') {
        void triggerLightClinicalHaptic();
      }
    }
    return () => {
      setChronometryHapticsLock(false);
    };
  }, [phase]);

  useEffect(() => {
    if (phase !== 'COUNTDOWN_321') return;
    setCountdownNum(3);
    const t1 = window.setTimeout(() => setCountdownNum(2), 550);
    const t2 = window.setTimeout(() => setCountdownNum(1), 1100);
    const t3 = window.setTimeout(() => {
      setRestartNotice(false);
      setPhase('RUNNING_25S');
    }, 1650);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [phase, runInstanceKey]);

  useEffect(() => {
    if (phase !== 'RUNNING_25S') return;
    let listenerHandle: { remove: () => Promise<void> } | null = null;

    void CapApp.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) {
        setRestartNotice(true);
        setRunInstanceKey((prev) => prev + 1);
        setPhase('SWITCH_INTRO');
      }
    }).then((h) => {
      listenerHandle = h;
    });

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        setRestartNotice(true);
        setRunInstanceKey((prev) => prev + 1);
        setPhase('SWITCH_INTRO');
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

  if (phase === 'SWITCH_INTRO') {
    return (
      <div className="safe-screen mx-auto flex max-w-lg flex-col justify-between bg-surface text-ink">
        <header className="flex items-center justify-between">
          <span className="rounded-full bg-accentSoft px-3.5 py-1.5 text-xs font-bold text-accent">
            {t.battery.switchBadge}
          </span>
          <span className="clinical-metric text-xs font-bold text-muted">
            {initialHz}Hz
          </span>
        </header>

        <main className="my-auto space-y-4 py-3">
          <div>
            <h1 className="text-[24px] font-extrabold leading-tight text-ink">
              {t.battery.switchBriefingTitle}
            </h1>
            <p className="mt-1.5 text-[15px] font-medium leading-relaxed text-muted">
              {t.battery.switchBriefingBody}
            </p>
          </div>

          {/* Visual 2-Rule Cards */}
          <div className="space-y-3">
            <div className="rounded-3xl border-2 border-accent bg-accentSoft p-4">
              <div className="flex items-center gap-2 text-[15px] font-extrabold text-accent">
                <Shuffle className="h-4 w-4" />
                <span>1. {t.battery.ruleParityTitle}</span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-card p-3 text-center shadow-sm">
                  <div className="text-xs font-bold text-muted">{t.battery.leftButtonTitle}</div>
                  <div className="mt-0.5 text-[16px] font-extrabold text-ink">
                    {t.battery.parityLeftMain}
                  </div>
                  <div className="clinical-metric mt-0.5 text-xs font-bold text-accent">
                    {t.battery.parityLeftSub}
                  </div>
                </div>
                <div className="rounded-2xl bg-card p-3 text-center shadow-sm">
                  <div className="text-xs font-bold text-muted">{t.battery.rightButtonTitle}</div>
                  <div className="mt-0.5 text-[16px] font-extrabold text-ink">
                    {t.battery.parityRightMain}
                  </div>
                  <div className="clinical-metric mt-0.5 text-xs font-bold text-accent">
                    {t.battery.parityRightSub}
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border-2 border-optimal bg-optimalSoft p-4">
              <div className="flex items-center gap-2 text-[15px] font-extrabold text-optimal">
                <Shuffle className="h-4 w-4" />
                <span>2. {t.battery.ruleMagnitudeTitle}</span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-card p-3 text-center shadow-sm">
                  <div className="text-xs font-bold text-muted">{t.battery.leftButtonTitle}</div>
                  <div className="mt-0.5 text-[16px] font-extrabold text-ink">
                    {t.battery.magLeftMain}
                  </div>
                  <div className="clinical-metric mt-0.5 text-xs font-bold text-optimal">
                    {t.battery.magLeftSub}
                  </div>
                </div>
                <div className="rounded-2xl bg-card p-3 text-center shadow-sm">
                  <div className="text-xs font-bold text-muted">{t.battery.rightButtonTitle}</div>
                  <div className="mt-0.5 text-[16px] font-extrabold text-ink">
                    {t.battery.magRightMain}
                  </div>
                  <div className="clinical-metric mt-0.5 text-xs font-bold text-optimal">
                    {t.battery.magRightSub}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {restartNotice && (
            <div className="rounded-2xl border border-caution bg-cautionSoft p-3.5 text-[13.5px] font-bold text-caution">
              {t.common.interruptedRestartNotice}
            </div>
          )}
        </main>

        <footer>
          <button
            type="button"
            onClick={() => setPhase('COUNTDOWN_321')}
            className="primary-cta flex w-full items-center justify-center gap-2 py-4 text-[16px] font-extrabold"
          >
            <span>{t.battery.startGameBtn}</span>
            <ArrowRight className="h-5 w-5" />
          </button>
        </footer>
      </div>
    );
  }

  if (phase === 'COUNTDOWN_321') {
    return (
      <div className="safe-screen flex flex-col items-center justify-center bg-surface text-ink">
        <div className="text-[15px] font-bold text-muted">{t.battery.countdownTitle}</div>
        <div className="clinical-metric mt-4 flex h-28 w-28 items-center justify-center rounded-full bg-accent text-[54px] font-extrabold text-white shadow-cta">
          {countdownNum}
        </div>
        <div className="mt-5 text-[15px] font-extrabold text-accent">
          {t.battery.switchBriefingTitle}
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
      parityLeftMain={t.battery.parityLeftMain}
      parityLeftSub={t.battery.parityLeftSub}
      parityRightMain={t.battery.parityRightMain}
      parityRightSub={t.battery.parityRightSub}
      magLeftMain={t.battery.magLeftMain}
      magLeftSub={t.battery.magLeftSub}
      magRightMain={t.battery.magRightMain}
      magRightSub={t.battery.magRightSub}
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
