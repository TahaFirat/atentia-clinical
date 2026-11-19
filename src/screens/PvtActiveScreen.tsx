import React, { useEffect, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { ArrowRight, Clock, Zap } from 'lucide-react';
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
  const [phase, setPhase] = useState<'PVT_INTRO' | 'COUNTDOWN_321' | 'RUNNING_25S'>(
    'PVT_INTRO'
  );
  const [countdownNum, setCountdownNum] = useState<number>(3);
  const [restartNotice, setRestartNotice] = useState<boolean>(false);
  const [runInstanceKey, setRunInstanceKey] = useState<number>(0);

  useEffect(() => {
    if (phase === 'RUNNING_25S') {
      setChronometryHapticsLock(true);
    } else {
      setChronometryHapticsLock(false);
      if (phase === 'PVT_INTRO') {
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
        setPhase('PVT_INTRO');
      }
    }).then((h) => {
      listenerHandle = h;
    });

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        setRestartNotice(true);
        setRunInstanceKey((prev) => prev + 1);
        setPhase('PVT_INTRO');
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

  if (phase === 'PVT_INTRO') {
    return (
      <div className="safe-screen mx-auto flex max-w-lg flex-col justify-between bg-surface text-ink">
        <header className="flex items-center justify-between">
          <span className="rounded-full bg-accentSoft px-3.5 py-1.5 text-xs font-bold text-accent">
            {t.battery.pvtBadge}
          </span>
          <span className="clinical-metric text-xs font-bold text-muted">
            {initialHz}Hz
          </span>
        </header>

        <main className="my-auto space-y-4 py-3">
          <div>
            <h1 className="text-[24px] font-extrabold leading-tight text-ink">
              {t.battery.pvtBriefingTitle}
            </h1>
            <p className="mt-1.5 text-[15px] font-medium leading-relaxed text-muted">
              {t.battery.pvtBriefingBody}
            </p>
          </div>

          {/* Visual WAIT vs TAP NOW Cards */}
          <div className="grid grid-cols-1 gap-3">
            <div className="rounded-3xl border-2 border-caution bg-cautionSoft p-5">
              <div className="flex items-center gap-2 text-[15px] font-extrabold text-caution">
                <Clock className="h-5 w-5" />
                <span>{t.battery.pvtWaitCardTitle}</span>
              </div>
              <div className="clinical-metric mt-3 rounded-2xl bg-card py-3.5 text-center text-[20px] font-extrabold text-muted shadow-sm">
                {t.battery.pvtWaitCue}
              </div>
              <div className="mt-2.5 text-center text-[14.5px] font-extrabold text-caution">
                {t.battery.pvtWaitCardDesc}
              </div>
            </div>

            <div className="rounded-3xl border-2 border-optimal bg-optimalSoft p-5">
              <div className="flex items-center gap-2 text-[15px] font-extrabold text-optimal">
                <Zap className="h-5 w-5" />
                <span>{t.battery.pvtTapCardTitle}</span>
              </div>
              <div className="clinical-metric mt-3 rounded-2xl bg-card py-3 text-center text-[28px] font-extrabold text-optimal shadow-sm">
                0214 ms
              </div>
              <div className="mt-2.5 text-center text-[14.5px] font-extrabold text-optimal">
                {t.battery.pvtTapCardDesc}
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
        <div className="mt-5 text-[15px] font-extrabold text-optimal">
          {t.battery.pvtRuleTop}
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
