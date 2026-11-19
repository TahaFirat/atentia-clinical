import React, { useMemo, useState } from 'react';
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

  // Default selected day is first incomplete day (or Day 21 if all completed)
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

  // Fullscreen Interactive Exercise Player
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
          <div>
            {/* Top Progress Header */}
            <header className="border-b border-hairline pb-3">
              <div className="flex items-center justify-between">
                <span className="clinical-metric text-xs font-semibold uppercase tracking-wider text-ink">
                  {t.protocol.dayHeaderPrefix}{' '}
                  {String(selectedDayRecord.dayNumber).padStart(2, '0')} / 21 ·{' '}
                  {catalogEntry.phaseLabel[locale]}
                </span>
                <span className="clinical-metric text-xs text-muted">
                  {completedPercent}% {t.protocol.completedPercentSuffix}
                </span>
              </div>

              <div className="mt-1 text-[11px] font-medium text-muted">
                {t.protocol.focusAxisPrefix}{' '}
                <strong className="font-semibold text-ink">
                  {t.report.axisNames[primaryAxis]}
                </strong>
              </div>

              <div className="mt-2.5 h-1.5 w-full bg-elevated">
                <div
                  className="clinical-transition h-full bg-ink"
                  style={{ width: `${Math.max(4, completedPercent)}%` }}
                />
              </div>
            </header>

            {/* 21-Day Selector Strip */}
            <section className="mt-4">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                {t.protocol.daySelectorLabel}
              </div>
              <div className="mt-1.5 grid grid-cols-7 gap-1">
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
                      className={`clinical-metric border py-1.5 text-xs ${
                        isSelected
                          ? 'border-ink bg-actionFill font-semibold text-actionText'
                          : d.isCompleted
                            ? 'border-ink bg-elevated font-semibold text-ink'
                            : 'border-hairline bg-surface text-muted'
                      }`}
                    >
                      {String(d.dayNumber).padStart(2, '0')}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Today's Neuro-Oculomotor Training Card */}
            <section className="mt-5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                {t.protocol.todayTrainingSection}
              </div>

              <div className="mt-1.5 border border-hairline bg-elevated p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-ink">
                      {t.protocol.exercises[selectedDayRecord.assignedExerciseType].title}
                    </div>
                    <div className="mt-0.5 text-[11px] text-muted">
                      {
                        t.protocol.exercises[selectedDayRecord.assignedExerciseType]
                          .subtitle
                      }
                    </div>
                  </div>
                  {selectedDayRecord.exerciseCompleted && (
                    <span className="clinical-metric shrink-0 border border-ink px-2 py-0.5 text-[10px] font-semibold">
                      {t.protocol.completedBadge}
                    </span>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                  <span className="clinical-metric font-semibold text-ink">
                    {selectedDayRecord.targetDoseValue}{' '}
                    {getDoseUnitLabel(selectedDayRecord.targetDoseUnit)}
                  </span>
                  {selectedDayRecord.isBoostedByWeakAxis && (
                    <span className="border border-ink px-1.5 py-0.5 text-[10px] font-semibold uppercase text-ink">
                      {t.protocol.boostedDoseBadge}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setActiveExercise({
                      type: selectedDayRecord.assignedExerciseType,
                      dayNumber: selectedDayRecord.dayNumber,
                      doseValue: selectedDayRecord.targetDoseValue,
                    })
                  }
                  className="mt-3.5 w-full bg-actionFill py-3 text-xs font-semibold uppercase tracking-wider text-actionText"
                >
                  {t.protocol.startExerciseBtn} →
                </button>
              </div>
            </section>

            {/* Today's Environmental Friction Task Card */}
            <section className="mt-5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                {t.protocol.todayFrictionSection}
              </div>

              <div className="mt-1.5 border border-hairline bg-surface p-4">
                <button
                  type="button"
                  onClick={() => {
                    void triggerLightClinicalHaptic();
                    void onToggleBehavioralTask(selectedDayRecord.dayNumber);
                  }}
                  className="flex w-full items-start gap-3 text-left"
                >
                  <span className="clinical-metric mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center border border-ink text-xs font-semibold">
                    {selectedDayRecord.behavioralTaskCompleted ? '■' : ''}
                  </span>
                  <div>
                    <div className="text-xs leading-relaxed text-ink">
                      {catalogEntry.taskText[locale]}
                    </div>
                    <div className="mt-1 text-[11px] text-muted">
                      {selectedDayRecord.citationShort}
                    </div>
                  </div>
                </button>

                {catalogEntry.usesOsFrictionGuide && (
                  <button
                    type="button"
                    onClick={() => setOsGuideOpen(true)}
                    className="mt-3 w-full border border-hairline bg-elevated py-2.5 text-xs font-semibold text-ink hover:border-ink"
                  >
                    [ {t.protocol.openOsGuideBtn} ]
                  </button>
                )}
              </div>
            </section>

            {/* Weekly RCI Status Card */}
            <section className="mt-5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                {t.protocol.weeklyRciSection}
              </div>

              <div className="mt-1.5 border border-hairline bg-elevated p-4 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted">{t.protocol.nextRciLabel}</span>
                  <span className="clinical-metric font-semibold text-ink">
                    {daysUntilRci === 0
                      ? t.protocol.nextRciReadyNow
                      : `${daysUntilRci} ${t.protocol.nextRciInDays}`}
                  </span>
                </div>

                <div className="mt-2 flex justify-between border-t border-hairline pt-2">
                  <span className="text-muted">
                    {t.protocol.baselineCiiLabel}{' '}
                    <strong className="clinical-metric text-ink">
                      {baselineSession?.compositeCii ?? '--'}
                    </strong>
                  </span>
                  <span className="text-muted">
                    {t.protocol.latestRciLabel}{' '}
                    <strong className="clinical-metric text-ink">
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
                    className="mt-3 w-full border border-ink bg-surface py-2.5 text-xs font-semibold uppercase tracking-wider text-ink hover:bg-actionFill hover:text-actionText"
                  >
                    {t.protocol.launchWeeklyRetestBtn} →
                  </button>
                )}
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: ALL 4 INTERACTIVE EXERCISES */}
        {activeTab === 'EXERCISES' && (
          <div>
            <header className="border-b border-hairline pb-3">
              <h1 className="clinical-metric text-xs font-semibold uppercase tracking-wider">
                {t.protocol.todayTrainingSection}
              </h1>
            </header>

            <div className="mt-4 space-y-3">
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
              ).map((item) => (
                <div
                  key={item.type}
                  className="border border-hairline bg-elevated p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-ink">
                      {t.protocol.exercises[item.type].title}
                    </span>
                    <span className="clinical-metric text-xs text-muted">
                      {item.defaultDose} {item.unit}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-muted">
                    {t.protocol.exercises[item.type].subtitle}
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveExercise({
                        type: item.type,
                        dayNumber: selectedDayNum,
                        doseValue: item.defaultDose,
                      })
                    }
                    className="mt-3 w-full border border-ink bg-surface py-2.5 text-xs font-semibold uppercase tracking-wider text-ink hover:bg-actionFill hover:text-actionText"
                  >
                    {t.protocol.startExerciseBtn} →
                  </button>
                </div>
              ))}
            </div>

            {exerciseHistory.length > 0 && (
              <div className="mt-5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  SON KAYITLAR ({exerciseHistory.length})
                </div>
                <div className="mt-2 divide-y divide-hairline border border-hairline text-xs">
                  {exerciseHistory.slice(0, 6).map((ex) => (
                    <div
                      key={ex.id}
                      className="flex items-center justify-between px-3 py-2"
                    >
                      <span className="text-muted">
                        {t.protocol.dayHeaderPrefix} {String(ex.dayNumber).padStart(2, '0')} ·{' '}
                        {ex.exerciseType}
                      </span>
                      <span className="clinical-metric font-semibold text-ink">
                        {ex.primaryScorePercent}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: PURE SVG JACOBSON-TRUAX RCI CHART */}
        {activeTab === 'RCI_CHART' && (
          <div>
            <header className="border-b border-hairline pb-3">
              <h1 className="clinical-metric text-xs font-semibold uppercase tracking-wider">
                {t.protocol.rciView.title}
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                {t.protocol.rciView.subtitle}
              </p>
            </header>

            {/* Pure Zero-Dependency SVG Chart */}
            <div className="mt-4 border border-hairline bg-elevated p-4">
              {(() => {
                const svgW = 340;
                const svgH = 180;
                const padL = 34;
                const padR = 18;
                const padT = 18;
                const padB = 28;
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
                    {/* Y-Axis Gridlines (0, 50, 100) */}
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
                            x={padL - 6}
                            y={gy + 3}
                            textAnchor="end"
                            fill="var(--text-secondary)"
                            fontSize="9"
                            fontFamily="JetBrains Mono, monospace"
                          >
                            {val}
                          </text>
                        </g>
                      );
                    })}

                    {/* Reliable Recovery Threshold Line (RCI >= +1.96) */}
                    {baselineSession && recoveryTarget < 99 && (
                      <g>
                        <line
                          x1={padL}
                          y1={recoveryY}
                          x2={svgW - padR}
                          y2={recoveryY}
                          stroke="var(--text-secondary)"
                          strokeWidth="1"
                          strokeDasharray="4 3"
                        />
                        <text
                          x={svgW - padR}
                          y={recoveryY - 4}
                          textAnchor="end"
                          fill="var(--text-secondary)"
                          fontSize="8"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          RCI +1.96 ({Math.round(recoveryTarget)})
                        </text>
                      </g>
                    )}

                    {/* Trajectory Polyline */}
                    {points.length >= 2 && (
                      <polyline
                        fill="none"
                        stroke="var(--text-primary)"
                        strokeWidth="2"
                        points={polylineStr}
                      />
                    )}

                    {/* Session Data Nodes */}
                    {points.map((p) => (
                      <g key={p.idx}>
                        <rect
                          x={p.x - 4}
                          y={p.y - 4}
                          width="8"
                          height="8"
                          fill="var(--text-primary)"
                        />
                        <text
                          x={p.x}
                          y={p.y - 9}
                          textAnchor="middle"
                          fill="var(--text-primary)"
                          fontSize="10"
                          fontWeight="600"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {p.cii}
                        </text>
                        <text
                          x={p.x}
                          y={svgH - 8}
                          textAnchor="middle"
                          fill="var(--text-secondary)"
                          fontSize="9"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {p.idx === 0 ? t.protocol.rciView.chartBaselineLabel : `T${p.idx}`}
                        </text>
                      </g>
                    ))}
                  </svg>
                );
              })()}

              {sessions.length < 2 ? (
                <p className="mt-2 border-t border-hairline pt-2.5 text-xs text-muted">
                  {t.protocol.rciView.emptySingleSession}
                </p>
              ) : (
                latestRci && (
                  <div className="mt-2 border-t border-hairline pt-2.5 text-xs">
                    <span className="clinical-metric font-semibold text-ink">
                      RCI = {latestRci.rciScore >= 0 ? '+' : ''}
                      {latestRci.rciScore.toFixed(2)}
                    </span>{' '}
                    —{' '}
                    <span className="text-muted">
                      {t.protocol.rciView.classifications[latestRci.classification]}
                    </span>
                  </div>
                )
              )}
            </div>

            {/* Session Log */}
            <div className="mt-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                {t.protocol.rciView.historyTitle}
              </div>
              <div className="mt-1.5 divide-y divide-hairline border border-hairline text-xs">
                {sessions.map((s, idx) => (
                  <div
                    key={s.sessionId}
                    className="flex items-center justify-between px-3 py-2.5"
                  >
                    <div>
                      <span className="clinical-metric font-semibold text-ink">
                        #{String(idx + 1).padStart(2, '0')}
                      </span>{' '}
                      <span className="text-muted">{s.createdAtIso.slice(0, 10)}</span>
                    </div>
                    <div className="clinical-metric font-semibold text-ink">
                      CII {s.compositeCii}/100
                      {s.report.rci
                        ? ` · RCI ${s.report.rci.rciScore >= 0 ? '+' : ''}${s.report.rci.rciScore.toFixed(2)}`
                        : ''}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={onStartWeeklyRetest}
              className="mt-4 w-full bg-actionFill py-3.5 text-xs font-semibold uppercase tracking-wider text-actionText"
            >
              {t.protocol.rciView.triggerRetestBtn} →
            </button>
          </div>
        )}

        {/* TAB 4: SETTINGS & KVKK/GDPR ERASURE */}
        {activeTab === 'SETTINGS' && (
          <div className="space-y-5">
            <header className="border-b border-hairline pb-3">
              <h1 className="clinical-metric text-xs font-semibold uppercase tracking-wider">
                {t.protocol.settings.title}
              </h1>
            </header>

            {/* Language Switcher */}
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                {t.protocol.settings.languageLabel}
              </div>
              <div className="mt-1.5 grid grid-cols-2 border border-hairline">
                <button
                  type="button"
                  onClick={() => {
                    void triggerSelectionHaptic();
                    void setLocale('tr');
                  }}
                  className={`py-2.5 text-xs font-semibold ${
                    locale === 'tr'
                      ? 'bg-actionFill text-actionText'
                      : 'bg-surface text-muted'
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
                  className={`py-2.5 text-xs font-semibold ${
                    locale === 'en'
                      ? 'bg-actionFill text-actionText'
                      : 'bg-surface text-muted'
                  }`}
                >
                  English (EN)
                </button>
              </div>
            </div>

            {/* Theme Switcher */}
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                {t.protocol.settings.themeLabel}
              </div>
              <div className="mt-1.5 grid grid-cols-2 border border-hairline">
                <button
                  type="button"
                  onClick={() => {
                    void triggerSelectionHaptic();
                    void setTheme('light');
                  }}
                  className={`px-2 py-2.5 text-xs font-semibold ${
                    theme === 'light'
                      ? 'bg-actionFill text-actionText'
                      : 'bg-surface text-muted'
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
                  className={`px-2 py-2.5 text-xs font-semibold ${
                    theme === 'dark'
                      ? 'bg-actionFill text-actionText'
                      : 'bg-surface text-muted'
                  }`}
                >
                  {t.protocol.settings.themeDark}
                </button>
              </div>
            </div>

            {/* Local Notification Reminders */}
            <div className="border border-hairline bg-elevated p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-ink">
                  {t.protocol.settings.notificationsLabel}
                </span>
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
                  className={`border px-3 py-1 text-xs font-semibold ${
                    profile.notificationsEnabled
                      ? 'border-ink bg-actionFill text-actionText'
                      : 'border-hairline bg-surface text-muted'
                  }`}
                >
                  {profile.notificationsEnabled
                    ? t.protocol.settings.notificationsActive
                    : t.protocol.settings.notificationsInactive}
                </button>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-muted">
                {t.protocol.settings.notificationsDesc}
              </p>
            </div>

            {/* Subscription & Report Shortcuts */}
            <div className="space-y-2 border border-hairline p-3.5 text-xs">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                {t.protocol.settings.subscriptionSection}
              </div>
              <div className="font-medium text-ink">
                {billingService.isWebDevPreviewMode()
                  ? t.protocol.settings.subscriptionSandbox
                  : t.protocol.settings.subscriptionActive}
              </div>
              <p className="text-[11px] text-muted">
                {t.protocol.settings.manageStoreSubHint}
              </p>

              {restoreFeedback && (
                <div className="border border-hairline bg-elevated p-2 text-[11px] text-ink">
                  {restoreFeedback}
                </div>
              )}

              <div className="grid grid-cols-1 gap-2 pt-2">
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
                  className="border border-hairline py-2 text-xs font-semibold hover:border-ink"
                >
                  {t.protocol.settings.restorePurchasesBtn}
                </button>
                <button
                  type="button"
                  onClick={onOpenLatestReport}
                  className="border border-hairline py-2 text-xs font-semibold hover:border-ink"
                >
                  {t.protocol.settings.viewLatestReportBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setMethodologyOpen(true)}
                  className="border border-hairline py-2 text-xs font-semibold hover:border-ink"
                >
                  {t.protocol.settings.methodologyBtn}
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void openExternalLegalUrl(LEGAL_URLS.termsOfUse);
                    }}
                    className="border border-hairline py-2 text-xs font-semibold hover:border-ink"
                  >
                    {t.paywall.termsLink}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void openExternalLegalUrl(LEGAL_URLS.privacyPolicy);
                    }}
                    className="border border-hairline py-2 text-xs font-semibold hover:border-ink"
                  >
                    {t.paywall.privacyLink}
                  </button>
                </div>
              </div>
            </div>

            {/* KVKK / GDPR Atomic Data Wipe */}
            <div className="border border-deviation p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-deviation">
                {t.protocol.settings.dataEraseSection}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">
                {t.protocol.settings.dataEraseDesc}
              </p>
              <button
                type="button"
                onClick={() => setConfirmWipeOpen(true)}
                className="mt-3 w-full border border-deviation py-2.5 text-xs font-semibold uppercase tracking-wider text-deviation hover:bg-deviation hover:text-white"
              >
                {t.protocol.settings.dataEraseBtn}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Minimalist 4-Tab Bottom Navigation */}
      <nav className="grid grid-cols-4 border-t border-hairline pt-2">
        {(
          [
            { id: 'PROTOCOL' as const, label: t.protocol.tabs.protocol },
            { id: 'EXERCISES' as const, label: t.protocol.tabs.exercises },
            { id: 'RCI_CHART' as const, label: t.protocol.tabs.rciChart },
            { id: 'SETTINGS' as const, label: t.protocol.tabs.settings },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                void triggerSelectionHaptic();
                setActiveTab(tab.id);
              }}
              className={`py-2 text-center text-xs tracking-tight ${
                active ? 'font-semibold text-ink underline underline-offset-4' : 'text-muted'
              }`}
            >
              {tab.label}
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-surface/95 p-6 text-ink"
        >
          <div className="max-w-md border-2 border-deviation bg-surface p-5">
            <h2 className="clinical-metric text-xs font-semibold uppercase tracking-wider text-deviation">
              {t.protocol.settings.dataEraseConfirmTitle}
            </h2>
            <p className="mt-3 text-xs leading-relaxed text-ink">
              {t.protocol.settings.dataEraseConfirmBody}
            </p>
            <div className="mt-5 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmWipeOpen(false);
                  void onWipeAllData();
                }}
                className="w-full bg-deviation py-3 text-xs font-semibold uppercase tracking-wider text-white"
              >
                {t.protocol.settings.dataEraseFinalBtn}
              </button>
              <button
                type="button"
                onClick={() => setConfirmWipeOpen(false)}
                className="w-full border border-hairline py-2.5 text-xs font-semibold uppercase text-ink"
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
