import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  BookOpen,
  CalendarCheck,
  Check,
  Eye,
  Gamepad2,
  Grid3X3,
  Play,
  Settings,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Trash2,
  TrendingUp,
  Wind,
} from 'lucide-react';
import { LEGAL_URLS, openExternalLegalUrl } from '../constants/legalUrls';
import { PROTOCOL_21_DAY_CATALOG } from '../i18n/protocolCatalog';
import { useI18n } from '../i18n/I18nProvider';
import { QuietEyePlayer } from '../exercises/QuietEyePlayer';
import { AntiSaccadePlayer } from '../exercises/AntiSaccadePlayer';
import { SpatialTwoBackPlayer } from '../exercises/SpatialTwoBackPlayer';
import { ResonanceBreathingPlayer } from '../exercises/ResonanceBreathingPlayer';
import { billingService } from '../services/billingService';
import {
  triggerLightClinicalHaptic,
  triggerSelectionHaptic,
} from '../services/hapticsService';
import {
  cancelAllProtocolReminders,
  requestAndScheduleProtocolReminders,
} from '../services/notificationScheduler';
import type {
  AssessmentSessionRecord,
  CognitiveAxisKey,
  UserProfileRecord,
} from '../types/scoring';
import type {
  ExerciseSessionRecord,
  ExerciseType,
  ProtocolDayRecord,
} from '../types/protocol';
import { MethodologyModal } from './modals/MethodologyModal';
import { OsFrictionGuideModal } from './modals/OsFrictionGuideModal';

type DashboardTab = 'PROTOCOL' | 'EXERCISES' | 'RCI_CHART' | 'SETTINGS';

interface ActiveExerciseRun {
  type: ExerciseType;
  dayNumber: number;
  doseValue: number;
}

interface ProtocolDashboardScreenProps {
  profile: UserProfileRecord;
  protocolDays: ProtocolDayRecord[];
  sessions: AssessmentSessionRecord[];
  exerciseHistory: ExerciseSessionRecord[];
  initialTab?: DashboardTab;
  initialSelectedDay?: number;
  onToggleBehavioralTask: (dayNumber: number) => Promise<void>;
  onCompleteExerciseSession: (record: ExerciseSessionRecord) => Promise<void>;
  onStartWeeklyRetest: () => void;
  onOpenLatestReport: () => void;
  onToggleNotificationsPref: (enabled: boolean) => Promise<void>;
  onWipeAllData: () => Promise<void>;
}

const getExerciseIcon = (type: ExerciseType) => {
  switch (type) {
    case 'QUIET_EYE':
      return Eye;
    case 'ANTI_SACCADE':
      return ShieldAlert;
    case 'SPATIAL_2BACK':
      return Grid3X3;
    case 'RESONANCE_BREATHING':
      return Wind;
  }
};

export const ProtocolDashboardScreen: React.FC<ProtocolDashboardScreenProps> = ({
  profile,
  protocolDays,
  sessions,
  exerciseHistory,
  initialTab,
  initialSelectedDay,
  onToggleBehavioralTask,
  onCompleteExerciseSession,
  onStartWeeklyRetest,
  onOpenLatestReport,
  onToggleNotificationsPref,
  onWipeAllData,
}) => {
  const { locale, theme, setLocale, setTheme, t } = useI18n();
  const [activeTab, setActiveTab] = useState<DashboardTab>(initialTab ?? 'PROTOCOL');

  const initialDay = useMemo(() => {
    if (initialSelectedDay) return initialSelectedDay;
    const firstIncomplete = protocolDays.find((d) => !d.isCompleted);
    return firstIncomplete ? firstIncomplete.dayNumber : 1;
  }, [protocolDays, initialSelectedDay]);

  const [selectedDayNum, setSelectedDayNum] = useState<number>(initialDay);
  const [activeExercise, setActiveExercise] = useState<ActiveExerciseRun | null>(null);
  const [osGuideOpen, setOsGuideOpen] = useState(false);
  const [methodologyOpen, setMethodologyOpen] = useState(false);
  const [confirmWipeOpen, setConfirmWipeOpen] = useState(false);
  const [restoreFeedback, setRestoreFeedback] = useState<string | null>(null);

  const selectedDayRecord =
    protocolDays.find((d) => d.dayNumber === selectedDayNum) ?? protocolDays[0];
  const catalogEntry =
    PROTOCOL_21_DAY_CATALOG.find((c) => c.dayNumber === selectedDayNum) ??
    PROTOCOL_21_DAY_CATALOG[0]!;

  const completedDaysCount = protocolDays.filter((d) => d.isCompleted).length;
  const completedPercent = Math.round((completedDaysCount / 21) * 100);

  const primaryAxis: CognitiveAxisKey =
    profile.primaryWeakAxis ??
    sessions[sessions.length - 1]?.primaryWeakAxis ??
    'IMPULSE_INHIBITION';

  const baselineSession = sessions[0] ?? null;
  const latestSession = sessions[sessions.length - 1] ?? null;
  const latestRci = latestSession?.report.rci ?? null;

  if (activeExercise !== null) {
    const handleFinish = async (rec: ExerciseSessionRecord) => {
      await onCompleteExerciseSession(rec);
      setActiveExercise(null);
    };

    if (activeExercise.type === 'QUIET_EYE') {
      return (
        <QuietEyePlayer
          dayNumber={activeExercise.dayNumber}
          targetDurationSec={activeExercise.doseValue}
          onFinish={handleFinish}
          onCancel={() => setActiveExercise(null)}
        />
      );
    }
    if (activeExercise.type === 'ANTI_SACCADE') {
      return (
        <AntiSaccadePlayer
          dayNumber={activeExercise.dayNumber}
          targetTrials={activeExercise.doseValue}
          onFinish={handleFinish}
          onCancel={() => setActiveExercise(null)}
        />
      );
    }
    if (activeExercise.type === 'SPATIAL_2BACK') {
      return (
        <SpatialTwoBackPlayer
          dayNumber={activeExercise.dayNumber}
          targetTrials={activeExercise.doseValue}
          onFinish={handleFinish}
          onCancel={() => setActiveExercise(null)}
        />
      );
    }
    return (
      <ResonanceBreathingPlayer
        dayNumber={activeExercise.dayNumber}
        targetCycles={activeExercise.doseValue}
        onFinish={handleFinish}
        onCancel={() => setActiveExercise(null)}
      />
    );
  }

  const getDoseUnitLabel = (unit: 'SEC' | 'TRIALS' | 'CYCLES'): string => {
    if (unit === 'SEC') return t.common.secUnit;
    if (unit === 'TRIALS') return t.common.trialsUnit;
    return t.common.cyclesUnit;
  };

  const nextMilestoneDay = selectedDayNum <= 7 ? 7 : selectedDayNum <= 14 ? 14 : 21;
  const daysUntilRci = Math.max(0, nextMilestoneDay - selectedDayNum);

  return (
    <div className="safe-screen mx-auto flex max-w-lg flex-col justify-between bg-surface text-ink">
      {/* Main Scrollable Content */}
      <div className="flex-1 overflow-y-auto pb-4">
        {activeTab === 'PROTOCOL' && selectedDayRecord && (
          <div className="space-y-4">
            {/* Hero Progress Banner */}
            <header className="rounded-3xl bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#1E1B4B] p-5 text-white shadow-md">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-white/12 px-3 py-1 text-xs font-bold text-sky-300">
                  {t.protocol.dayHeaderPrefix} {selectedDayRecord.dayNumber} / 21 ·{' '}
                  {catalogEntry.phaseLabel[locale]}
                </span>
                <span className="clinical-metric text-sm font-extrabold text-emerald-300">
                  %{completedPercent} {t.protocol.completedPercentSuffix}
                </span>
              </div>

              <div className="mt-2.5 text-[14px] font-semibold text-slate-200">
                {t.protocol.focusAxisPrefix}{' '}
                <strong className="font-extrabold text-white">
                  {t.report.axisNames[primaryAxis]}
                </strong>
              </div>

              <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="clinical-transition h-full rounded-full bg-gradient-to-r from-emerald-400 to-sky-400"
                  style={{ width: `${Math.max(5, completedPercent)}%` }}
                />
              </div>
            </header>

            {/* 21-Day Calendar Selector Card */}
            <section className="app-card p-4">
              <div className="text-[13px] font-bold text-muted">
                {t.protocol.daySelectorLabel}
              </div>
              <div className="mt-2.5 grid grid-cols-7 gap-1.5">
                {protocolDays.map((d) => {
                  const isSelected = d.dayNumber === selectedDayNum;
                  return (
                    <button
                      key={d.dayNumber}
                      type="button"
                      onClick={() => {
                        void triggerSelectionHaptic();
                        setSelectedDayNum(d.dayNumber);
                      }}
                      className={`clinical-metric rounded-xl border py-2 text-[13px] font-bold transition-all ${
                        isSelected
                          ? 'border-accent bg-accent text-white shadow-sm'
                          : d.isCompleted
                            ? 'border-optimal bg-optimalSoft text-optimal'
                            : 'border-hairline bg-surface text-ink hover:border-accent'
                      }`}
                    >
                      {d.dayNumber}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Step 1: Today's Interactive Brain Exercise */}
            <section className="app-card p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-extrabold text-accent">
                  {t.protocol.todayTrainingSection}
                </span>
                {selectedDayRecord.exerciseCompleted && (
                  <span className="rounded-full bg-optimalSoft px-2.5 py-0.5 text-xs font-extrabold text-optimal">
                    {t.protocol.completedBadge}
                  </span>
                )}
              </div>

              {(() => {
                const IconComp = getExerciseIcon(selectedDayRecord.assignedExerciseType);
                return (
                  <div className="mt-3 flex items-start gap-3.5">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accentSoft text-accent">
                      <IconComp className="h-6 w-6" />
                    </div>
                    <div className="flex-1">
                      <div className="text-[16px] font-extrabold text-ink">
                        {t.protocol.exercises[selectedDayRecord.assignedExerciseType].title}
                      </div>
                      <p className="mt-0.5 text-[13.5px] font-medium leading-snug text-muted">
                        {
                          t.protocol.exercises[selectedDayRecord.assignedExerciseType]
                            .subtitle
                        }
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span className="clinical-metric rounded-lg bg-surface px-2.5 py-1 text-xs font-bold text-ink">
                          {selectedDayRecord.targetDoseValue}{' '}
                          {getDoseUnitLabel(selectedDayRecord.targetDoseUnit)}
                        </span>
                        {selectedDayRecord.isBoostedByWeakAxis && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-cautionSoft px-2.5 py-1 text-xs font-bold text-caution">
                            <Sparkles className="h-3 w-3" />
                            {t.protocol.boostedDoseBadge}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              <button
                type="button"
                onClick={() =>
                  setActiveExercise({
                    type: selectedDayRecord.assignedExerciseType,
                    dayNumber: selectedDayRecord.dayNumber,
                    doseValue: selectedDayRecord.targetDoseValue,
                  })
                }
                className="primary-cta mt-4 flex w-full items-center justify-center gap-2 py-3.5 text-[15px] font-extrabold"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>{t.protocol.startExerciseBtn}</span>
              </button>
            </section>

            {/* Step 2: Today's Daily Phone Habit Task */}
            <section className="app-card p-4">
              <div className="text-[13px] font-extrabold text-optimal">
                {t.protocol.todayFrictionSection}
              </div>

              <button
                type="button"
                onClick={() => {
                  void triggerLightClinicalHaptic();
                  void onToggleBehavioralTask(selectedDayRecord.dayNumber);
                }}
                className="mt-3 flex w-full items-start gap-3.5 rounded-2xl bg-surface p-3.5 text-left"
              >
                <span
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 transition-colors ${
                    selectedDayRecord.behavioralTaskCompleted
                      ? 'border-optimal bg-optimal text-white'
                      : 'border-hairline bg-card'
                  }`}
                >
                  {selectedDayRecord.behavioralTaskCompleted && (
                    <Check className="h-4 w-4" />
                  )}
                </span>
                <div>
                  <div className="text-[14.5px] font-semibold leading-relaxed text-ink">
                    {catalogEntry.taskText[locale]}
                  </div>
                  <div className="mt-1 text-xs font-semibold text-muted">
                    {selectedDayRecord.citationShort}
                  </div>
                </div>
              </button>

              {catalogEntry.usesOsFrictionGuide && (
                <button
                  type="button"
                  onClick={() => setOsGuideOpen(true)}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-hairline bg-elevated py-3 text-[13.5px] font-bold text-ink"
                >
                  <Smartphone className="h-4 w-4 text-accent" />
                  <span>{t.protocol.openOsGuideBtn}</span>
                </button>
              )}
            </section>

            {/* Weekly Check-In Card */}
            <section className="app-card p-4">
              <div className="flex items-center justify-between text-[14px]">
                <span className="font-bold text-muted">{t.protocol.nextRciLabel}</span>
                <span className="clinical-metric font-extrabold text-accent">
                  {daysUntilRci === 0
                    ? t.protocol.nextRciReadyNow
                    : `${daysUntilRci} ${t.protocol.nextRciInDays}`}
                </span>
              </div>

              <div className="mt-2.5 flex justify-between border-t border-hairline pt-2.5 text-[13.5px]">
                <span className="font-semibold text-muted">
                  {t.protocol.baselineCiiLabel}{' '}
                  <strong className="clinical-metric font-extrabold text-ink">
                    {baselineSession?.compositeCii ?? '--'}
                  </strong>
                </span>
                <span className="font-semibold text-muted">
                  {t.protocol.latestRciLabel}{' '}
                  <strong className="clinical-metric font-extrabold text-optimal">
                    {latestRci
                      ? `${latestRci.rciScore >= 0 ? '+' : ''}${latestRci.rciScore.toFixed(2)}`
                      : t.protocol.rciNotYetMeasured}
                  </strong>
                </span>
              </div>

              {selectedDayRecord.requiresWeeklyRetest && (
                <button
                  type="button"
                  onClick={onStartWeeklyRetest}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-accent bg-accentSoft py-3 text-[14px] font-extrabold text-accent"
                >
                  <span>{t.protocol.launchWeeklyRetestBtn}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: ALL 4 INTERACTIVE EXERCISES */}
        {activeTab === 'EXERCISES' && (
          <div className="space-y-3.5">
            <header>
              <h1 className="text-[22px] font-extrabold tracking-tight text-ink">
                {t.protocol.tabs.exercises}
              </h1>
            </header>

            <div className="space-y-3">
              {(
                [
                  { type: 'QUIET_EYE' as const, defaultDose: 90, unit: t.common.secUnit },
                  {
                    type: 'ANTI_SACCADE' as const,
                    defaultDose: 24,
                    unit: t.common.trialsUnit,
                  },
                  {
                    type: 'SPATIAL_2BACK' as const,
                    defaultDose: 30,
                    unit: t.common.trialsUnit,
                  },
                  {
                    type: 'RESONANCE_BREATHING' as const,
                    defaultDose: 10,
                    unit: t.common.cyclesUnit,
                  },
                ] as const
              ).map((item) => {
                const IconComp = getExerciseIcon(item.type);
                return (
                  <div key={item.type} className="app-card p-4">
                    <div className="flex items-start gap-3.5">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accentSoft text-accent">
                        <IconComp className="h-5 w-5" />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[15.5px] font-extrabold text-ink">
                            {t.protocol.exercises[item.type].title}
                          </span>
                          <span className="clinical-metric shrink-0 rounded-lg bg-surface px-2.5 py-1 text-xs font-bold text-muted">
                            {item.defaultDose} {item.unit}
                          </span>
                        </div>
                        <p className="mt-1 text-[13.5px] font-medium leading-snug text-muted">
                          {t.protocol.exercises[item.type].subtitle}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setActiveExercise({
                          type: item.type,
                          dayNumber: selectedDayNum,
                          doseValue: item.defaultDose,
                        })
                      }
                      className="mt-3.5 flex w-full items-center justify-center gap-2 rounded-2xl bg-accentSoft py-3 text-[14px] font-extrabold text-accent hover:bg-accent hover:text-white"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      <span>{t.protocol.startExerciseBtn}</span>
                    </button>
                  </div>
                );
              })}
            </div>

            {exerciseHistory.length > 0 && (
              <div className="app-card p-4">
                <div className="text-[13px] font-bold text-muted">
                  Son Antrenmanlar ({exerciseHistory.length})
                </div>
                <div className="mt-2 divide-y divide-hairline text-[13.5px]">
                  {exerciseHistory.slice(0, 6).map((ex) => (
                    <div
                      key={ex.id}
                      className="flex items-center justify-between py-2.5"
                    >
                      <span className="font-semibold text-ink">
                        {t.protocol.dayHeaderPrefix} {ex.dayNumber} ·{' '}
                        {t.protocol.exercises[ex.exerciseType].title}
                      </span>
                      <span className="clinical-metric font-extrabold text-optimal">
                        %{ex.primaryScorePercent}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: PROGRESS GRAPH */}
        {activeTab === 'RCI_CHART' && (
          <div className="space-y-4">
            <header>
              <h1 className="text-[22px] font-extrabold tracking-tight text-ink">
                {t.protocol.rciView.title}
              </h1>
              <p className="mt-1 text-[14px] font-medium leading-relaxed text-muted">
                {t.protocol.rciView.subtitle}
              </p>
            </header>

            <div className="app-card p-4">
              {(() => {
                const svgW = 340;
                const svgH = 190;
                const padL = 36;
                const padR = 18;
                const padT = 20;
                const padB = 30;
                const plotW = svgW - padL - padR;
                const plotH = svgH - padT - padB;

                const yForScore = (score: number) =>
                  padT + plotH - (Math.max(0, Math.min(100, score)) / 100) * plotH;

                const baseScore = baselineSession?.compositeCii ?? 50;
                const recoveryTarget = Math.min(100, baseScore + 1.5 + 1.96 * 8.03);
                const recoveryY = yForScore(recoveryTarget);

                const points = sessions.map((s, idx) => {
                  const x =
                    sessions.length === 1
                      ? padL + plotW / 2
                      : padL + (idx / (sessions.length - 1)) * plotW;
                  const y = yForScore(s.compositeCii);
                  return { x, y, cii: s.compositeCii, idx };
                });

                const polylineStr = points.map((p) => `${p.x},${p.y}`).join(' ');

                return (
                  <svg
                    viewBox={`0 0 ${svgW} ${svgH}`}
                    className="w-full overflow-visible"
                    role="img"
                    aria-label={t.protocol.rciView.title}
                  >
                    {[0, 50, 100].map((val) => {
                      const gy = yForScore(val);
                      return (
                        <g key={val}>
                          <line
                            x1={padL}
                            y1={gy}
                            x2={svgW - padR}
                            y2={gy}
                            stroke="var(--border-hairline)"
                            strokeWidth="1"
                          />
                          <text
                            x={padL - 8}
                            y={gy + 4}
                            textAnchor="end"
                            fill="var(--text-secondary)"
                            fontSize="11"
                            fontWeight="700"
                            fontFamily="JetBrains Mono, monospace"
                          >
                            {val}
                          </text>
                        </g>
                      );
                    })}

                    {baselineSession && recoveryTarget < 99 && (
                      <g>
                        <line
                          x1={padL}
                          y1={recoveryY}
                          x2={svgW - padR}
                          y2={recoveryY}
                          stroke="var(--signal-optimal)"
                          strokeWidth="1.5"
                          strokeDasharray="5 4"
                        />
                        <text
                          x={svgW - padR}
                          y={recoveryY - 5}
                          textAnchor="end"
                          fill="var(--signal-optimal)"
                          fontSize="10"
                          fontWeight="700"
                          fontFamily="Plus Jakarta Sans, sans-serif"
                        >
                          Hedef: {Math.round(recoveryTarget)} puan
                        </text>
                      </g>
                    )}

                    {points.length >= 2 && (
                      <polyline
                        fill="none"
                        stroke="var(--accent-primary)"
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={polylineStr}
                      />
                    )}

                    {points.map((p) => (
                      <g key={p.idx}>
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r="6"
                          fill="var(--accent-primary)"
                          stroke="var(--bg-card)"
                          strokeWidth="2.5"
                        />
                        <text
                          x={p.x}
                          y={p.y - 12}
                          textAnchor="middle"
                          fill="var(--text-primary)"
                          fontSize="12"
                          fontWeight="800"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {p.cii}
                        </text>
                        <text
                          x={p.x}
                          y={svgH - 6}
                          textAnchor="middle"
                          fill="var(--text-secondary)"
                          fontSize="11"
                          fontWeight="700"
                          fontFamily="Plus Jakarta Sans, sans-serif"
                        >
                          {p.idx === 0 ? t.protocol.rciView.chartBaselineLabel : `${p.idx + 1}. Test`}
                        </text>
                      </g>
                    ))}
                  </svg>
                );
              })()}

              {sessions.length < 2 ? (
                <p className="mt-3 rounded-2xl bg-surface p-3 text-[13.5px] font-medium text-muted">
                  {t.protocol.rciView.emptySingleSession}
                </p>
              ) : (
                latestRci && (
                  <div className="mt-3 rounded-2xl bg-optimalSoft p-3 text-[13.5px] font-bold text-optimal">
                    {t.protocol.rciView.classifications[latestRci.classification]}
                  </div>
                )
              )}
            </div>

            {/* Session Log */}
            <div className="app-card p-4">
              <div className="text-[13px] font-bold text-muted">
                {t.protocol.rciView.historyTitle}
              </div>
              <div className="mt-2 divide-y divide-hairline text-[14px]">
                {sessions.map((s, idx) => (
                  <div
                    key={s.sessionId}
                    className="flex items-center justify-between py-2.5"
                  >
                    <div>
                      <span className="clinical-metric font-extrabold text-ink">
                        #{idx + 1}
                      </span>{' '}
                      <span className="font-medium text-muted">
                        {s.createdAtIso.slice(0, 10)}
                      </span>
                    </div>
                    <div className="clinical-metric font-extrabold text-accent">
                      {s.compositeCii} / 100
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={onStartWeeklyRetest}
              className="primary-cta flex w-full items-center justify-center gap-2 py-4 text-[15.5px] font-extrabold"
            >
              <span>{t.protocol.rciView.triggerRetestBtn}</span>
              <ArrowRight className="h-5 w-5" />
            </button>
          </div>
        )}

        {/* TAB 4: SETTINGS */}
        {activeTab === 'SETTINGS' && (
          <div className="space-y-4">
            <header>
              <h1 className="text-[22px] font-extrabold tracking-tight text-ink">
                {t.protocol.settings.title}
              </h1>
            </header>

            <div className="app-card space-y-4 p-4">
              {/* Language Switcher */}
              <div>
                <div className="text-[13.5px] font-bold text-ink">
                  {t.protocol.settings.languageLabel}
                </div>
                <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-2xl bg-surface p-1">
                  <button
                    type="button"
                    onClick={() => {
                      void triggerSelectionHaptic();
                      void setLocale('tr');
                    }}
                    className={`rounded-xl py-2.5 text-[13.5px] font-bold ${
                      locale === 'tr'
                        ? 'bg-accent text-white shadow-sm'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    Türkçe (TR)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void triggerSelectionHaptic();
                      void setLocale('en');
                    }}
                    className={`rounded-xl py-2.5 text-[13.5px] font-bold ${
                      locale === 'en'
                        ? 'bg-accent text-white shadow-sm'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    English (EN)
                  </button>
                </div>
              </div>

              {/* Theme Switcher */}
              <div>
                <div className="text-[13.5px] font-bold text-ink">
                  {t.protocol.settings.themeLabel}
                </div>
                <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-2xl bg-surface p-1">
                  <button
                    type="button"
                    onClick={() => {
                      void triggerSelectionHaptic();
                      void setTheme('light');
                    }}
                    className={`rounded-xl py-2.5 text-[13.5px] font-bold ${
                      theme === 'light'
                        ? 'bg-accent text-white shadow-sm'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    {t.protocol.settings.themeLight}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void triggerSelectionHaptic();
                      void setTheme('dark');
                    }}
                    className={`rounded-xl py-2.5 text-[13.5px] font-bold ${
                      theme === 'dark'
                        ? 'bg-accent text-white shadow-sm'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    {t.protocol.settings.themeDark}
                  </button>
                </div>
              </div>
            </div>

            {/* Reminders */}
            <div className="app-card p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Bell className="h-5 w-5 text-accent" />
                  <span className="text-[14.5px] font-extrabold text-ink">
                    {t.protocol.settings.notificationsLabel}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void (async () => {
                      const next = !profile.notificationsEnabled;
                      if (next) {
                        const granted = await requestAndScheduleProtocolReminders(t, false);
                        await onToggleNotificationsPref(granted);
                      } else {
                        await cancelAllProtocolReminders();
                        await onToggleNotificationsPref(false);
                      }
                    })();
                  }}
                  className={`rounded-full px-4 py-1.5 text-xs font-extrabold ${
                    profile.notificationsEnabled
                      ? 'bg-optimal text-white'
                      : 'bg-elevated text-muted'
                  }`}
                >
                  {profile.notificationsEnabled
                    ? t.protocol.settings.notificationsActive
                    : t.protocol.settings.notificationsInactive}
                </button>
              </div>
              <p className="mt-2 text-[13px] font-medium text-muted">
                {t.protocol.settings.notificationsDesc}
              </p>
            </div>

            {/* Subscription & Links */}
            <div className="app-card space-y-3 p-4">
              <div className="text-[13px] font-bold text-muted">
                {t.protocol.settings.subscriptionSection}
              </div>
              <div className="text-[15px] font-extrabold text-optimal">
                {billingService.isWebDevPreviewMode()
                  ? t.protocol.settings.subscriptionSandbox
                  : t.protocol.settings.subscriptionActive}
              </div>
              <p className="text-[12.5px] font-medium text-muted">
                {t.protocol.settings.manageStoreSubHint}
              </p>

              {restoreFeedback && (
                <div className="rounded-xl bg-accentSoft p-3 text-[13px] font-bold text-accent">
                  {restoreFeedback}
                </div>
              )}

              <div className="grid grid-cols-1 gap-2 pt-1">
                <button
                  type="button"
                  onClick={onOpenLatestReport}
                  className="rounded-xl border border-hairline bg-surface py-3 text-[13.5px] font-bold text-ink"
                >
                  {t.protocol.settings.viewLatestReportBtn}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void billingService.restorePurchases().then((res) => {
                      setRestoreFeedback(
                        res.restored
                          ? t.paywall.restoreSuccessMsg
                          : t.paywall.restoreEmptyMsg
                      );
                    });
                  }}
                  className="rounded-xl border border-hairline bg-surface py-3 text-[13.5px] font-bold text-ink"
                >
                  {t.protocol.settings.restorePurchasesBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setMethodologyOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-hairline bg-surface py-3 text-[13.5px] font-bold text-accent"
                >
                  <BookOpen className="h-4 w-4" />
                  <span>{t.protocol.settings.methodologyBtn}</span>
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void openExternalLegalUrl(LEGAL_URLS.termsOfUse);
                    }}
                    className="rounded-xl border border-hairline bg-surface py-2.5 text-[13px] font-bold text-muted hover:text-ink"
                  >
                    {t.paywall.termsLink}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void openExternalLegalUrl(LEGAL_URLS.privacyPolicy);
                    }}
                    className="rounded-xl border border-hairline bg-surface py-2.5 text-[13px] font-bold text-muted hover:text-ink"
                  >
                    {t.paywall.privacyLink}
                  </button>
                </div>
              </div>
            </div>

            {/* Data Wipe */}
            <div className="rounded-3xl border border-deviation/40 bg-deviationSoft p-4">
              <div className="flex items-center gap-2 text-[14.5px] font-extrabold text-deviation">
                <Trash2 className="h-4 w-4" />
                <span>{t.protocol.settings.dataEraseSection}</span>
              </div>
              <p className="mt-1 text-[13px] font-medium text-ink/80">
                {t.protocol.settings.dataEraseDesc}
              </p>
              <button
                type="button"
                onClick={() => setConfirmWipeOpen(true)}
                className="mt-3 w-full rounded-xl bg-deviation py-3 text-[13.5px] font-extrabold text-white"
              >
                {t.protocol.settings.dataEraseBtn}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modern Iconified 4-Tab Bottom Bar */}
      <nav className="grid grid-cols-4 gap-1 rounded-2xl border border-hairline bg-card p-1.5 shadow-card">
        {(
          [
            { id: 'PROTOCOL' as const, label: t.protocol.tabs.protocol, Icon: CalendarCheck },
            { id: 'EXERCISES' as const, label: t.protocol.tabs.exercises, Icon: Gamepad2 },
            { id: 'RCI_CHART' as const, label: t.protocol.tabs.rciChart, Icon: TrendingUp },
            { id: 'SETTINGS' as const, label: t.protocol.tabs.settings, Icon: Settings },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          const IconComp = tab.Icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                void triggerSelectionHaptic();
                setActiveTab(tab.id);
              }}
              className={`flex flex-col items-center justify-center gap-1 rounded-xl py-2 text-[12px] font-bold transition-all ${
                active ? 'bg-accentSoft text-accent' : 'text-muted hover:text-ink'
              }`}
            >
              <IconComp className="h-5 w-5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <OsFrictionGuideModal
        isOpen={osGuideOpen}
        onClose={() => setOsGuideOpen(false)}
      />
      <MethodologyModal
        isOpen={methodologyOpen}
        onClose={() => setMethodologyOpen(false)}
      />

      {confirmWipeOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-6 text-ink backdrop-blur-sm"
        >
          <div className="app-card max-w-md p-6">
            <h2 className="text-[18px] font-extrabold text-deviation">
              {t.protocol.settings.dataEraseConfirmTitle}
            </h2>
            <p className="mt-2.5 text-[14px] font-medium leading-relaxed text-muted">
              {t.protocol.settings.dataEraseConfirmBody}
            </p>
            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setConfirmWipeOpen(false);
                  void onWipeAllData();
                }}
                className="w-full rounded-2xl bg-deviation py-3.5 text-[14.5px] font-extrabold text-white"
              >
                {t.protocol.settings.dataEraseFinalBtn}
              </button>
              <button
                type="button"
                onClick={() => setConfirmWipeOpen(false)}
                className="w-full rounded-2xl border border-hairline bg-surface py-3 text-[14px] font-bold text-ink"
              >
                {t.common.cancel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
