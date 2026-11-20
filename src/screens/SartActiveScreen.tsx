import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Hand, XOctagon } from 'lucide-react';
import { WarmupCanvas, SartCanvas } from '../battery/SartCanvas';
import { useBatteryBackgroundGuard } from '../hooks/useBatteryBackgroundGuard';
import { useI18n } from '../i18n/I18nProvider';
import {
  setChronometryHapticsLock,
  triggerLightClinicalHaptic,
} from '../services/hapticsService';
import type { RawTrialRecord } from '../types/battery';

interface SartActiveScreenProps {
  sessionId: string;
  onCancel?: () => void;
  onCompleteSart: (
    warmupTrials: RawTrialRecord[],
    sartTrials: RawTrialRecord[],
    detectedHz: number
  ) => void;
}

export const SartActiveScreen: React.FC<SartActiveScreenProps> = ({
  sessionId,
  onCancel,
  onCompleteSart,
}) => {
  const { t } = useI18n();
  const [phase, setPhase] = useState<
    | 'WARMUP_INTRO'
    | 'WARMUP_4S'
    | 'SART_INTRO'
    | 'COUNTDOWN_321'
    | 'RUNNING_25S'
  >('WARMUP_INTRO');
  const [countdownNum, setCountdownNum] = useState<number>(3);
  const [warmupTrials, setWarmupTrials] = useState<RawTrialRecord[]>([]);
  const [detectedHz, setDetectedHz] = useState<number>(60);
  const [warmupRestartNotice, setWarmupRestartNotice] = useState<boolean>(false);
  const [warmupInstanceKey, setWarmupInstanceKey] = useState<number>(0);
  const [restartNotice, setRestartNotice] = useState<boolean>(false);
  const [runInstanceKey, setRunInstanceKey] = useState<number>(0);

  // Lock haptics during active warmup and active SART
  useEffect(() => {
    if (phase === 'WARMUP_4S' || phase === 'RUNNING_25S') {
      setChronometryHapticsLock(true);
    } else {
      setChronometryHapticsLock(false);
      if (phase === 'SART_INTRO') {
        void triggerLightClinicalHaptic();
      }
    }
    return () => {
      setChronometryHapticsLock(false);
    };
  }, [phase]);

  // Smooth 3-2-1 countdown ONLY after user explicitly taps Start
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

  // Background interruption protection for 4-second warmup
  useBatteryBackgroundGuard(phase === 'WARMUP_4S', () => {
    setWarmupRestartNotice(true);
    setWarmupInstanceKey((prev) => prev + 1);
    setPhase('WARMUP_INTRO');
  });

  // Background interruption protection for 3-2-1 countdown and 25-second SART block
  useBatteryBackgroundGuard(
    phase === 'COUNTDOWN_321' || phase === 'RUNNING_25S',
    () => {
      setRestartNotice(true);
      setRunInstanceKey((prev) => prev + 1);
      setPhase('SART_INTRO');
    }
  );

  if (phase === 'WARMUP_INTRO') {
    return (
      <div className="safe-screen mx-auto flex max-w-lg flex-col justify-between bg-surface text-ink">
        <header className="flex flex-wrap items-center justify-between gap-2">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1.5 rounded-xl border border-hairline bg-card px-3 py-1.5 text-[13px] font-bold text-ink shadow-sm"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{t.common.cancel}</span>
            </button>
          )}
          <span className="rounded-full bg-accentSoft px-3.5 py-1.5 text-xs font-bold text-accent">
            {t.battery.warmupBadge}
          </span>
        </header>

        <main className="my-auto space-y-5 py-4">
          <div className="app-card p-6 text-center">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-accentSoft">
              <div className="h-10 w-10 rounded-full bg-actionFill shadow-md" />
            </div>
            <h1 className="mt-5 text-[23px] font-extrabold leading-tight text-ink">
              {t.battery.warmupTitle}
            </h1>
            <p className="mt-2.5 text-[15px] font-medium leading-relaxed text-muted">
              {t.battery.warmupBody}
            </p>
            <div className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-optimalSoft px-4 py-2.5 text-[14px] font-bold text-optimal">
              <Hand className="h-4 w-4" />
              <span>{t.battery.warmupInstruction}</span>
            </div>
          </div>

          {warmupRestartNotice && (
            <div className="rounded-2xl border border-caution bg-cautionSoft p-3.5 text-[13.5px] font-bold text-caution">
              {t.common.warmupInterruptedNotice}
            </div>
          )}
        </main>

        <footer>
          <button
            type="button"
            onClick={() => {
              setWarmupRestartNotice(false);
              setPhase('WARMUP_4S');
            }}
            className="primary-cta flex w-full items-center justify-center gap-2 py-4 text-[16px] font-extrabold"
          >
            <span>{t.common.readyStartBtn}</span>
            <ArrowRight className="h-5 w-5" />
          </button>
        </footer>
      </div>
    );
  }

  if (phase === 'WARMUP_4S') {
    return (
      <WarmupCanvas
        key={warmupInstanceKey}
        sessionId={sessionId}
        badgeLabel={t.battery.warmupBadge}
        instructionText={t.battery.warmupInstruction}
        touchZoneLabel={t.battery.TouchZoneLabel}
        onComplete={(wTrials, hz) => {
          setWarmupTrials(wTrials);
          setDetectedHz(hz);
          setPhase('SART_INTRO');
        }}
      />
    );
  }

  if (phase === 'SART_INTRO') {
    return (
      <div className="safe-screen mx-auto flex max-w-lg flex-col justify-between bg-surface text-ink">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex items-center gap-1.5 rounded-xl border border-hairline bg-card px-3 py-1.5 text-[13px] font-bold text-ink shadow-sm"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>{t.common.cancel}</span>
              </button>
            )}
            <span className="rounded-full bg-accentSoft px-3.5 py-1.5 text-xs font-bold text-accent">
              {t.battery.sartBadge}
            </span>
          </div>
          <span className="clinical-metric text-xs font-bold text-muted">
            {detectedHz}Hz
          </span>
        </header>

        <main className="my-auto space-y-4 py-3">
          <div>
            <h1 className="text-[24px] font-extrabold leading-tight text-ink">
              {t.battery.sartBriefingTitle}
            </h1>
            <p className="mt-1.5 text-[15px] font-medium leading-relaxed text-muted">
              {t.battery.sartBriefingBody}
            </p>
          </div>

          {/* Visual DO TAP vs DO NOT TAP Cards */}
          <div className="grid grid-cols-1 gap-3">
            <div className="rounded-3xl border-2 border-optimal bg-optimalSoft p-5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[15px] font-extrabold text-optimal">
                  <CheckCircle2 className="h-5 w-5" />
                  {t.battery.sartDoTapLabel}
                </span>
              </div>
              <div className="clinical-metric mt-3 flex items-center justify-center gap-2.5 rounded-2xl bg-card py-3 text-[22px] font-extrabold text-ink shadow-sm">
                <span>1</span>
                <span className="text-muted">·</span>
                <span>2</span>
                <span className="text-muted">·</span>
                <span>4</span>
                <span className="text-muted">·</span>
                <span>7</span>
                <span className="text-muted">·</span>
                <span>9</span>
              </div>
              <div className="mt-2.5 text-center text-[14.5px] font-extrabold text-optimal">
                {t.battery.sartDoTapDesc}
              </div>
            </div>

            <div className="rounded-3xl border-2 border-deviation bg-deviationSoft p-5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[15px] font-extrabold text-deviation">
                  <XOctagon className="h-5 w-5" />
                  {t.battery.sartDontTapLabel}
                </span>
              </div>
              <div className="clinical-metric mt-3 flex items-center justify-center rounded-2xl bg-card py-3 text-[32px] font-extrabold text-deviation shadow-sm">
                3
              </div>
              <div className="mt-2.5 text-center text-[14.5px] font-extrabold text-deviation">
                {t.battery.sartDontTapDesc}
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
        <div className="clinical-metric mt-4 flex h-28 w-28 items-center justify-center rounded-full bg-actionFill text-[54px] font-extrabold text-white shadow-cta">
          {countdownNum}
        </div>
        <div className="mt-5 text-[15px] font-extrabold text-deviation">
          {t.battery.sartRuleBottom}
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
