import React, { useEffect, useMemo, useState } from 'react';
import { Preferences } from '@capacitor/preferences';
import {
  Activity,
  ArrowRight,
  Bell,
  BookOpen,
  Boxes,
  Brain,
  Briefcase,
  CalendarCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Crosshair,
  Crown,
  ExternalLink,
  FileText,
  Filter,
  Globe,
  GraduationCap,
  Grid3X3,
  HelpCircle,
  Home,
  KeyRound,
  Layers,
  LayoutGrid,
  Moon,
  Palette,
  Play,
  Radar,
  RefreshCw,
  Repeat,
  Route,
  Scale,
  ScanSearch,
  Shield,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Sparkles as SparkleIcon,
  Sun,
  Timer,
  Trash2,
  TrendingUp,
  User,
  Volume2,
  VolumeX,
  Waypoints,
  Wind,
  Zap,
} from 'lucide-react';
import { LEGAL_URLS, openExternalLegalUrl } from '../constants/legalUrls';
import {
  ARENA_GAMES,
  buildProceduralDailyWorkout,
  getGameById,
  type DailyMentalState,
} from '../games/gameCatalog';
import { ArenaGameModal } from '../games/ArenaGameModal';
import { FocusShieldHub } from '../focus/FocusShieldHub';
import {
  computeFocusMetrics,
  formatDurationSummary,
  hydrateFocusShieldState,
  loadFocusShieldState,
} from '../focus/focusShieldStore';
import type { FocusShieldState } from '../focus/focusTypes';
import { useI18n } from '../i18n/I18nProvider';
import { PROTOCOL_21_DAY_CATALOG } from '../i18n/protocolCatalog';
import {
  deriveAssessmentSummary,
  getDayCompletedGameIds,
  resolveDefaultViewingDay,
} from '../protocol/protocolDaysLogic';
import { getTimeOfDayGreeting } from '../protocol/userLifecycle';
import {
  billingService,
  type CachedEntitlementState,
} from '../services/billingService';
import { triggerSelectionHaptic } from '../services/hapticsService';
import {
  cancelAllProtocolReminders,
  requestAndScheduleProtocolReminders,
  scheduleSocialBreakCompletionAlert,
} from '../services/notificationScheduler';
import { setSoundEffectsEnabled } from '../services/soundService';
import type {
  AgeBracket,
  AssessmentSessionRecord,
  CognitiveAxisKey,
  UserFocusGoalKey,
  UserProfileRecord,
} from '../types/scoring';
import type {
  ArenaCategoryKey,
  ArenaGameId,
  ExerciseSessionRecord,
  ProtocolDayRecord,
} from '../types/protocol';
import { MethodologyModal } from './modals/MethodologyModal';

export type DashboardTab =
  | 'PROTOCOL'
  | 'SHIELD'
  | 'EXERCISES'
  | 'RCI_CHART'
  | 'SETTINGS';

type DailySaveGoalMinutes = 60 | 90 | 120;

const PREF_DAILY_SAVE_GOAL_KEY = 'atentia_daily_save_goal_min_v1';
const PREF_DAILY_MENTAL_STATE_KEY = 'atentia_daily_mental_state_v1';
const FREE_DAILY_GAME_IDS = new Set<ArenaGameId>(['SCHULTE_GRID', 'FOCUS_STUDIO']);

const ARENA_GAME_ICONS: Record<
  ArenaGameId,
  React.ComponentType<{ className?: string }>
> = {
  SCHULTE_GRID: Grid3X3,
  STROOP_CLASH: Palette,
  MEMORY_MATRIX: LayoutGrid,
  SEQUENCE_TRAIL: Route,
  FLANKER_SWARM: Compass,
  ODD_ONE_OUT: ScanSearch,
  SYMBOL_SNAP: Layers,
  IMPULSE_SHIELD: Shield,
  TWIN_FINDER: Sparkles,
  MIND_SCALE: Scale,
  RULE_SHIFTER: Shuffle,
  PATH_FINDER: Waypoints,
  COLOR_CASCADE: Filter,
  DIGIT_SPAN: KeyRound,
  PERIPHERAL_RADAR: Radar,
  FOCUS_STUDIO: Wind,
  N_BACK_STREAM: Repeat,
  VISUAL_SEARCH: Crosshair,
  PATTERN_MATRIX: Boxes,
  RHYTHM_PACER: Activity,
};

function computeAdaptiveStageForGame(
  gameId: ArenaGameId,
  history: readonly ExerciseSessionRecord[]
): number {
  const matches = history.filter((item) => item.exerciseType === gameId);
  if (matches.length === 0) return 1;
  const recent = matches.slice(0, 3);
  const avg =
    recent.reduce((sum, item) => sum + item.primaryScorePercent, 0) / recent.length;
  if (matches.length >= 3 && avg >= 92) return 5;
  if (matches.length >= 2 && avg >= 85) return 4;
  if (avg >= 78) return 3;
  if (avg >= 62) return 2;
  return 1;
}

interface ProtocolDashboardScreenProps {
  profile: UserProfileRecord;
  protocolDays: ProtocolDayRecord[];
  sessions: AssessmentSessionRecord[];
  exerciseHistory: ExerciseSessionRecord[];
  hasProEntitlement?: boolean;
  onEntitlementRestored?: () => void;
  initialTab?: DashboardTab;
  initialSelectedDay?: number;
  onToggleBehavioralTask: (dayNumber: number) => Promise<void>;
  onCompleteExerciseSession: (record: ExerciseSessionRecord) => Promise<void>;
  onUpdateProfileFields?: (patch: Partial<UserProfileRecord>) => Promise<void>;
  onOpenPaywall?: () => void;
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
  hasProEntitlement = true,
  onEntitlementRestored,
  initialTab,
  initialSelectedDay,
  onToggleBehavioralTask,
  onCompleteExerciseSession,
  onUpdateProfileFields,
  onOpenPaywall,
  onStartWeeklyRetest,
  onOpenLatestReport,
  onToggleNotificationsPref,
  onWipeAllData,
}) => {
  const { locale, theme, setLocale, setTheme, t } = useI18n();
  const isTr = locale === 'tr';

  const [activeTab, setActiveTab] = useState<DashboardTab>(initialTab ?? 'PROTOCOL');
  const [categoryFilter, setCategoryFilter] = useState<ArenaCategoryKey>('ALL');
  const [mixSeed, setMixSeed] = useState(0);
  const [mentalState, setMentalState] = useState<DailyMentalState>('FOCUSED');
  const [focusShieldState, setFocusShieldState] = useState<FocusShieldState>(() =>
    loadFocusShieldState()
  );

  // Active Game Modal (supports both single drill & chained 3-step guided therapy)
  const [activeGame, setActiveGame] = useState<{
    gameId: ArenaGameId;
    slotIdx?: number;
    variantSeed: number;
    guidedMode?: boolean;
  } | null>(null);

  // Quick 20-minute Mindful Focus Break Live Countdown
  const [socialBreakEndMs, setSocialBreakEndMs] = useState<number | null>(null);
  const [socialBreakRemSec, setSocialBreakRemSec] = useState<number>(0);

  // Profile / Settings / Cancellation Center state
  const [nameInput, setNameInput] = useState<string>(profile.displayName ?? '');
  const [dailySaveGoalMin, setDailySaveGoalMin] =
    useState<DailySaveGoalMinutes>(90);
  const [entitlementDetails, setEntitlementDetails] =
    useState<CachedEntitlementState | null>(null);
  const [cancelGuideOpen, setCancelGuideOpen] = useState<boolean>(false);
  const [methodologyOpen, setMethodologyOpen] = useState(false);
  const [confirmWipeOpen, setConfirmWipeOpen] = useState(false);
  const [restoreFeedback, setRestoreFeedback] = useState<string | null>(null);

  const soundOn = profile.soundEnabled !== false;

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  useEffect(() => {
    setSoundEffectsEnabled(soundOn);
  }, [soundOn]);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      try {
        const [savedGoal, savedMental, entState] = await Promise.all([
          Preferences.get({ key: PREF_DAILY_SAVE_GOAL_KEY }),
          Preferences.get({ key: PREF_DAILY_MENTAL_STATE_KEY }),
          billingService.checkEntitlementStatus(),
        ]);
        if (!mounted) return;
        if (
          savedGoal.value === '60' ||
          savedGoal.value === '90' ||
          savedGoal.value === '120'
        ) {
          setDailySaveGoalMin(Number(savedGoal.value) as DailySaveGoalMinutes);
        }
        if (
          savedMental.value === 'SCATTERED' ||
          savedMental.value === 'TIRED' ||
          savedMental.value === 'FOCUSED'
        ) {
          setMentalState(savedMental.value);
        }
        setEntitlementDetails(entState);
      } catch {
        // Ignore offline storage read error
      }
    })();
    return () => {
      mounted = false;
    };
  }, [hasProEntitlement]);

  useEffect(() => {
    if (!socialBreakEndMs) return;
    const timer = window.setInterval(() => {
      const rem = Math.max(0, Math.ceil((socialBreakEndMs - Date.now()) / 1000));
      setSocialBreakRemSec(rem);
      if (rem <= 0) {
        window.clearInterval(timer);
        setSocialBreakEndMs(null);
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [socialBreakEndMs]);

  useEffect(() => {
    let mounted = true;
    void hydrateFocusShieldState().then((st) => {
      if (mounted) {
        setFocusShieldState(st);
      }
    });
    return () => {
      mounted = false;
    };
  }, [activeTab]);

  const defaultDay = useMemo(
    () => resolveDefaultViewingDay(protocolDays, initialSelectedDay),
    [protocolDays, initialSelectedDay]
  );
  const [viewingDay, setViewingDay] = useState<number>(defaultDay);

  useEffect(() => {
    if (typeof initialSelectedDay === 'number') {
      setViewingDay(resolveDefaultViewingDay(protocolDays, initialSelectedDay));
    }
  }, [initialSelectedDay, protocolDays]);

  const primaryAxis: CognitiveAxisKey =
    profile.primaryWeakAxis ??
    sessions[sessions.length - 1]?.primaryWeakAxis ??
    'IMPULSE_INHIBITION';

  const dailyWorkout = useMemo(
    () => buildProceduralDailyWorkout(viewingDay, primaryAxis, mixSeed, mentalState),
    [viewingDay, primaryAxis, mixSeed, mentalState]
  );

  const activeProtocolDay = useMemo(
    () => protocolDays.find((d) => d.dayNumber === viewingDay) ?? null,
    [protocolDays, viewingDay]
  );

  const activeCatalogEntry = useMemo(
    () =>
      PROTOCOL_21_DAY_CATALOG.find((c) => c.dayNumber === viewingDay) ??
      PROTOCOL_21_DAY_CATALOG[0]!,
    [viewingDay]
  );

  const completedGameIds = useMemo(
    () => getDayCompletedGameIds(viewingDay, protocolDays, exerciseHistory),
    [viewingDay, protocolDays, exerciseHistory]
  );

  const completedSlotsCount = useMemo(
    () => dailyWorkout.filter((slot) => completedGameIds.has(slot.gameId)).length,
    [dailyWorkout, completedGameIds]
  );

  const nextIncompleteSlot = useMemo(
    () => dailyWorkout.find((slot) => !completedGameIds.has(slot.gameId)) ?? null,
    [dailyWorkout, completedGameIds]
  );

  const completedProtocolDaysCount = useMemo(
    () => protocolDays.filter((d) => d.isCompleted).length,
    [protocolDays]
  );

  const assessmentSummary = useMemo(
    () => deriveAssessmentSummary(sessions),
    [sessions]
  );
  const baselineSession = assessmentSummary?.baselineSession ?? null;
  const latestSession = assessmentSummary?.latestSession ?? null;
  const latestRci = assessmentSummary?.latestRci ?? null;

  const focusMetrics = useMemo(
    () => computeFocusMetrics(focusShieldState),
    [focusShieldState]
  );

  const meanExerciseAccuracy = useMemo(() => {
    if (exerciseHistory.length === 0) return null;
    const sum = exerciseHistory.reduce((acc, item) => acc + item.primaryScorePercent, 0);
    return Math.round(sum / exerciseHistory.length);
  }, [exerciseHistory]);

  const latestAccuracyByGame = useMemo(() => {
    const map = new Map<string, number>();
    for (const ex of exerciseHistory) {
      if (!map.has(ex.exerciseType)) {
        map.set(ex.exerciseType, ex.primaryScorePercent);
      }
    }
    return map;
  }, [exerciseHistory]);

  // Visible 7-day strip centered around viewingDay
  const windowStartDay = Math.min(15, Math.max(1, viewingDay - 3));
  const dayChain = Array.from({ length: 7 }, (_, i) => windowStartDay + i);

  // Current treatment phase (1..7, 8..14, 15..21)
  const activePhaseIndex = viewingDay <= 7 ? 0 : viewingDay <= 14 ? 1 : 2;

  // Membership status label
  const isInThreeDayTrial = useMemo(() => {
    if (!hasProEntitlement || !entitlementDetails?.expirationDateIso) {
      return false;
    }
    const diffMs =
      new Date(entitlementDetails.expirationDateIso).getTime() - Date.now();
    const diffDays = diffMs / (24 * 60 * 60 * 1000);
    return diffDays > 0 && diffDays <= 4;
  }, [hasProEntitlement, entitlementDetails]);

  const membershipBadgeLabel = !hasProEntitlement
    ? isTr
      ? 'Ücretsiz Temel Paket'
      : 'Free Basic Plan'
    : isInThreeDayTrial
      ? isTr
        ? '3 Gün Ücretsiz Deneme'
        : '3-Day Free Trial'
      : isTr
        ? 'Atentia Pro Aktif'
        : 'Atentia Pro Active';

  const personalGreeting = getTimeOfDayGreeting(
    locale,
    new Date().getHours(),
    profile.displayName
  );

  const scoreDeltaFromBaseline =
    baselineSession && latestSession && sessions.length >= 2
      ? latestSession.compositeCii - baselineSession.compositeCii
      : null;

  const handleSelectDailySaveGoal = async (minutes: DailySaveGoalMinutes) => {
    void triggerSelectionHaptic();
    setDailySaveGoalMin(minutes);
    try {
      await Preferences.set({
        key: PREF_DAILY_SAVE_GOAL_KEY,
        value: String(minutes),
      });
    } catch {
      // Ignore storage write error
    }
  };

  const handleSelectMentalState = async (next: DailyMentalState) => {
    void triggerSelectionHaptic();
    setMentalState(next);
    try {
      await Preferences.set({
        key: PREF_DAILY_MENTAL_STATE_KEY,
        value: next,
      });
    } catch {
      // Ignore storage write error
    }
  };

  const handleLaunchGame = (
    gameId: ArenaGameId,
    variantSeed: number,
    slotIdx?: number,
    guidedMode = false
  ) => {
    if (!hasProEntitlement && !FREE_DAILY_GAME_IDS.has(gameId) && slotIdx !== 0) {
      if (onOpenPaywall) {
        onOpenPaywall();
        return;
      }
    }
    setActiveGame({ gameId, slotIdx, variantSeed, guidedMode });
  };

  // Fullscreen Arena Game Modal (supports Guided 3-Step Therapy Progression)
  if (activeGame !== null) {
    const gId = activeGame.gameId;
    const stageTier = computeAdaptiveStageForGame(gId, exerciseHistory);
    const isGuided = Boolean(
      activeGame.guidedMode && typeof activeGame.slotIdx === 'number'
    );
    const currentStepIdx = activeGame.slotIdx ?? 0;
    const nextSlot =
      isGuided && currentStepIdx + 1 < dailyWorkout.length
        ? dailyWorkout[currentStepIdx + 1] ?? null
        : null;
    const canAdvanceNext = Boolean(
      nextSlot &&
        (hasProEntitlement || FREE_DAILY_GAME_IDS.has(nextSlot.gameId))
    );

    return (
      <ArenaGameModal
        key={`${gId}-${activeGame.variantSeed}-${currentStepIdx}`}
        gameId={gId}
        dayNumber={viewingDay}
        initialVariantSeed={activeGame.variantSeed}
        adaptiveDifficultyTier={stageTier}
        guidedSessionStep={
          isGuided
            ? {
                current: currentStepIdx + 1,
                total: dailyWorkout.length,
                hasNext: canAdvanceNext,
              }
            : undefined
        }
        onAdvanceGuidedSession={
          canAdvanceNext && nextSlot
            ? () => {
                setActiveGame({
                  gameId: nextSlot.gameId,
                  slotIdx: nextSlot.slotIndex,
                  variantSeed: nextSlot.variantSeed,
                  guidedMode: true,
                });
              }
            : undefined
        }
        locale={locale}
        onFinishSession={async (rec) => {
          await onCompleteExerciseSession(rec);
        }}
        onClose={() => setActiveGame(null)}
      />
    );
  }

  const filteredArenaGames = ARENA_GAMES.filter(
    (g) => categoryFilter === 'ALL' || g.category === categoryFilter
  );

  const goalOptions: ReadonlyArray<{
    key: UserFocusGoalKey;
    tr: string;
    en: string;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      key: 'STUDY_EXAM',
      tr: 'Sınav & Ders',
      en: 'Study & Exams',
      Icon: GraduationCap,
    },
    {
      key: 'WORK_PRODUCTIVITY',
      tr: 'İş Verimliliği',
      en: 'Work Productivity',
      Icon: Briefcase,
    },
    {
      key: 'REDUCE_SCROLLING',
      tr: 'Sosyal Medya Kalkanı',
      en: 'Social Media Shield',
      Icon: ShieldCheck,
    },
    {
      key: 'SHARP_MEMORY',
      tr: 'Güçlü Hafıza',
      en: 'Sharp Memory',
      Icon: Brain,
    },
  ];

  const therapyPhases = [
    {
      trTitle: '1. Faz · Dürtü Freni',
      enTitle: 'Phase 1 · Impulse Brake',
      range: '1–7',
    },
    {
      trTitle: '2. Faz · Derin Odak',
      enTitle: 'Phase 2 · Deep Focus',
      range: '8–14',
    },
    {
      trTitle: '3. Faz · Özerklik',
      enTitle: 'Phase 3 · Autonomy',
      range: '15–21',
    },
  ] as const;

  return (
    <div className="min-h-[100dvh] bg-surface text-ink">
      {/* Scrollable Main Container with generous bottom clearance for Fixed 5-Tab Navbar */}
      <div
        className="mx-auto max-w-lg px-5 pb-32"
        style={{ paddingTop: 'max(18px, env(safe-area-inset-top))' }}
      >
        {/* =================================================================
         * TAB 1: ANA SAYFA / HOME (STRUCTURED THERAPEUTIC DAILY HOME)
         * =============================================================== */}
        {activeTab === 'PROTOCOL' && (
          <div className="space-y-4">
            {/* Top Brand & Day Bar */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <img
                  src="/app-icon-192.png"
                  alt={t.common.appName}
                  className="h-9 w-9 shrink-0 rounded-xl border border-hairline shadow-sm"
                />
                <div className="min-w-0">
                  <div className="truncate text-[16px] font-extrabold tracking-tight text-ink">
                    {t.common.appName}
                  </div>
                  <div className="truncate text-[11.5px] font-semibold text-muted">
                    {isTr
                      ? 'Bilişsel Odak & Terapi Merkezi'
                      : 'Cognitive Focus & Therapy Hub'}
                  </div>
                </div>
              </div>

              <span className="clinical-metric inline-flex shrink-0 items-center gap-1.5 rounded-full border border-hairline bg-card px-3 py-1.5 text-xs font-extrabold text-ink shadow-sm">
                <CalendarCheck className="h-3.5 w-3.5 text-accent" />
                <span>
                  {t.protocol.dayHeaderPrefix} {viewingDay} / 21
                </span>
              </span>
            </div>

            {/* 1. Hero Greeting, Mental State Check-In & 3-Metric Clinical Snapshot */}
            <header className="clinical-hero-surface p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h1 className="truncate text-[21px] font-extrabold tracking-tight text-white">
                    {personalGreeting}
                  </h1>
                  <p className="mt-0.5 text-xs font-medium text-slate-200">
                    {scoreDeltaFromBaseline !== null && scoreDeltaFromBaseline > 0
                      ? isTr
                        ? `İlk ölçüme göre +${scoreDeltaFromBaseline} odak puanı ilerleme`
                        : `+${scoreDeltaFromBaseline} Focus Score gain since your baseline check`
                      : isTr
                        ? `Öncelikli terapi eksenin: ${t.report.axisNames[primaryAxis]}`
                        : `Priority therapy target: ${t.report.axisNames[primaryAxis]}`}
                  </p>
                </div>
              </div>

              {/* 1-Tap Daily Mental State Check-In (Adapts Today's Prescription) */}
              <div className="mt-3.5 rounded-2xl border border-white/12 bg-slate-900/90 p-2.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-200">
                  <span>
                    {isTr
                      ? 'Bugün zihnin nasıl hissediyor?'
                      : 'How does your mind feel right now?'}
                  </span>
                  <span className="text-sky-200">
                    {isTr ? 'Seansı uyarlar' : 'Adapts session'}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  {(
                    [
                      {
                        id: 'SCATTERED' as const,
                        tr: 'Dağınık',
                        en: 'Scattered',
                      },
                      {
                        id: 'TIRED' as const,
                        tr: 'Yorgun',
                        en: 'Tired',
                      },
                      {
                        id: 'FOCUSED' as const,
                        tr: 'Dengeli',
                        en: 'Balanced',
                      },
                    ] as const
                  ).map((stOpt) => {
                    const selected = mentalState === stOpt.id;
                    return (
                      <button
                        key={stOpt.id}
                        type="button"
                        onClick={() => {
                          void handleSelectMentalState(stOpt.id);
                        }}
                        className={`rounded-xl py-1.5 text-xs font-extrabold transition-all ${
                          selected
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'border border-white/15 bg-slate-800 text-slate-100 hover:bg-slate-700'
                        }`}
                      >
                        {stOpt[locale]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* At-a-Glance 3-Stat Clinical Snapshot */}
              <div className="mt-3 grid grid-cols-3 gap-2">
                <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-2.5">
                  <div className="text-[10.5px] font-bold text-slate-200">
                    {isTr ? 'Odak Puanı' : 'Focus Score'}
                  </div>
                  {assessmentSummary ? (
                    <div className="clinical-metric mt-0.5 text-[18px] font-extrabold text-white">
                      {assessmentSummary.ciiScore}
                      <span className="text-xs font-bold text-slate-300">/100</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={onStartWeeklyRetest}
                      className="mt-0.5 inline-flex items-center gap-1 text-xs font-extrabold text-emerald-300 hover:underline"
                    >
                      <Zap className="h-3.5 w-3.5" />
                      <span>{isTr ? '75 sn Ölç' : '75s Test'}</span>
                    </button>
                  )}
                </div>

                <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-2.5">
                  <div className="text-[10.5px] font-bold text-slate-200">
                    {isTr ? 'Bugün Kalkan' : 'Today Shield'}
                  </div>
                  <div className="clinical-metric mt-0.5 text-[18px] font-extrabold text-emerald-300">
                    {formatDurationSummary(focusMetrics.verifiedFocusSecondsToday, locale)}
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-2.5">
                  <div className="text-[10.5px] font-bold text-slate-200">
                    {isTr ? 'Program' : 'Plan'}
                  </div>
                  <div className="clinical-metric mt-0.5 text-[13.5px] font-extrabold text-sky-200">
                    {completedProtocolDaysCount} / 21 {t.protocol.completedPercentSuffix}
                  </div>
                </div>
              </div>
            </header>

            {/* 2. Guided 3-Stage Daily Cognitive Therapy Prescription */}
            <section className="clinical-card p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-accent">
                    {isTr ? 'GÜNLÜK TERAPİ REÇETESİ' : 'DAILY THERAPY PRESCRIPTION'}
                  </div>
                  <h2 className="mt-0.5 text-[16.5px] font-extrabold text-ink">
                    {isTr
                      ? `3 Aşamalı Bilişsel Seans (${completedSlotsCount}/3)`
                      : `3-Stage Cognitive Session (${completedSlotsCount}/3)`}
                  </h2>
                  <p className="mt-0.5 text-xs font-medium text-muted">
                    {isTr
                      ? 'Yaklaşık 4 dakika · Zihin durumuna göre uyarlanmış protokol'
                      : 'About 4 minutes · Tailored to your priority skill and state'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    void triggerSelectionHaptic();
                    setMixSeed((s) => s + 1);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-accentSoft px-3 py-1.5 text-xs font-extrabold text-accent"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{isTr ? 'Karıştır' : 'Shuffle'}</span>
                </button>
              </div>

              {/* 3-Segment Therapy Progress Bar */}
              <div className="mt-3 grid grid-cols-3 gap-1.5">
                {dailyWorkout.map((slot, sIdx) => {
                  const done = completedGameIds.has(slot.gameId);
                  const isNext = nextIncompleteSlot?.gameId === slot.gameId;
                  return (
                    <div
                      key={sIdx}
                      className={`h-1.5 rounded-full transition-colors ${
                        done
                          ? 'bg-optimal'
                          : isNext
                            ? 'bg-accent'
                            : 'bg-elevated'
                      }`}
                    />
                  );
                })}
              </div>

              <div className="mt-3 space-y-2.5">
                {dailyWorkout.map((slot, idx) => {
                  const meta = getGameById(slot.gameId);
                  const GameIcon = ARENA_GAME_ICONS[slot.gameId];
                  const isDone = completedGameIds.has(slot.gameId);
                  const lockedPro =
                    !hasProEntitlement &&
                    idx > 0 &&
                    !FREE_DAILY_GAME_IDS.has(slot.gameId);

                  return (
                    <div
                      key={`${slot.gameId}-${slot.variantSeed}`}
                      className="rounded-2xl border border-hairline bg-surface p-3"
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold text-accent">
                          {slot.stageTitle[locale]}
                        </span>
                        <span className="clinical-metric text-[11px] font-bold text-muted">
                          {meta.durationLabel[locale]}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-sm"
                            style={{ backgroundColor: meta.accentHex }}
                          >
                            {isDone ? (
                              <CheckCircle2 className="h-5 w-5" />
                            ) : (
                              <GameIcon className="h-5 w-5" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-[14.5px] font-extrabold text-ink">
                                {meta.title[locale]}
                              </span>
                              {isDone && (
                                <span className="clinical-badge clinical-badge-teal !py-0 !text-[10px]">
                                  {t.protocol.completedBadge}
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 line-clamp-1 text-xs font-medium text-muted">
                              {meta.realWorldBenefit[locale]}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            handleLaunchGame(
                              slot.gameId,
                              slot.variantSeed,
                              slot.slotIndex,
                              false
                            )
                          }
                          className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold shadow-sm transition-transform active:scale-95 ${
                            isDone
                              ? 'bg-optimalSoft text-optimal'
                              : lockedPro
                                ? 'bg-amber-700 text-white'
                                : 'bg-actionFill text-white'
                          }`}
                        >
                          {lockedPro ? (
                            <>
                              <Crown className="h-3.5 w-3.5" />
                              <span>Pro</span>
                            </>
                          ) : (
                            <>
                              <Play className="h-3.5 w-3.5 fill-current" />
                              <span>
                                {isDone
                                  ? isTr
                                    ? 'Tekrar'
                                    : 'Replay'
                                  : isTr
                                    ? 'Başla'
                                    : 'Play'}
                              </span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* 1-Tap Guided Session CTA (Chains Steps 1 -> 2 -> 3 seamlessly) */}
              {nextIncompleteSlot ? (
                <button
                  type="button"
                  onClick={() =>
                    handleLaunchGame(
                      nextIncompleteSlot.gameId,
                      nextIncompleteSlot.variantSeed,
                      nextIncompleteSlot.slotIndex,
                      true
                    )
                  }
                  className="clinical-cta mt-3.5 flex w-full items-center justify-center gap-2 py-3.5 text-[14.5px] font-extrabold"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>
                    {completedSlotsCount === 0
                      ? isTr
                        ? 'Günlük Terapi Seansını Başlat'
                        : 'Start Guided Therapy Session'
                      : isTr
                        ? 'Sıradaki Terapi Aşamasına Geç'
                        : 'Continue Guided Therapy'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <div className="mt-3.5 flex items-center justify-center gap-2 rounded-2xl bg-optimalSoft px-3.5 py-3 text-xs font-extrabold text-optimal">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {isTr
                      ? 'Bugünkü 3 aşamalı bilişsel terapi seansı tamamlandı'
                      : 'All 3 stages of today’s cognitive therapy completed'}
                  </span>
                </div>
              )}
            </section>

            {/* 3. Quick Focus Shield & Mindful 20m Break */}
            <section className="clinical-card p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-optimalSoft text-optimal">
                    <ShieldCheck className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-[14.5px] font-extrabold text-ink">
                      {isTr ? 'Dijital Koruma & Mola' : 'Digital Shield & Reset'}
                    </h2>
                    <p className="text-xs font-medium text-muted">
                      {focusShieldState.activeSession
                        ? isTr
                          ? 'Uygulama kalkanı şu an aktif olarak koruyor'
                          : 'App shield is actively protecting your focus'
                        : isTr
                          ? 'Sosyal medya akışlarını kilitle veya 20 dk mola ver'
                          : 'Lock distracting feeds or take a mindful 20m break'}
                    </p>
                  </div>
                </div>
              </div>

              {socialBreakEndMs ? (
                <div className="mt-3 flex items-center justify-between rounded-2xl border border-optimal/30 bg-optimalSoft px-4 py-2.5 text-optimal">
                  <div className="flex items-center gap-2 text-xs font-extrabold">
                    <Timer className="h-4 w-4" />
                    <span>
                      {isTr ? 'Hızlı Odak Molası Aktif:' : 'Quick Focus Break:'}
                    </span>
                  </div>
                  <span className="clinical-metric text-[16px] font-extrabold">
                    {String(Math.floor(socialBreakRemSec / 60)).padStart(2, '0')}:
                    {String(socialBreakRemSec % 60).padStart(2, '0')}
                  </span>
                </div>
              ) : (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void triggerSelectionHaptic();
                      setActiveTab('SHIELD');
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-actionFill py-2.5 text-xs font-extrabold text-white shadow-sm"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>
                      {focusShieldState.activeSession
                        ? isTr
                          ? 'Aktif Kalkanı Gör'
                          : 'View Active Shield'
                        : isTr
                          ? 'Kalkanı Aç'
                          : 'Open Shield'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      void triggerSelectionHaptic();
                      setSocialBreakEndMs(Date.now() + 20 * 60 * 1000);
                      setSocialBreakRemSec(20 * 60);
                      void scheduleSocialBreakCompletionAlert(20, locale);
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-hairline bg-surface py-2.5 text-xs font-extrabold text-ink hover:border-accent"
                  >
                    <Timer className="h-4 w-4 text-accent" />
                    <span>{isTr ? '20 dk Hızlı Mola' : '20m Quick Break'}</span>
                  </button>
                </div>
              )}
            </section>

            {/* 4. 21-Day 3-Phase Therapy Roadmap & Daily Behavioral Habit */}
            <section className="clinical-card space-y-3.5 p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-accent">
                    {isTr ? '21 GÜNLÜK TEDAVİ YOL HARİTASI' : '21-DAY THERAPY ROADMAP'}
                  </div>
                  <h2 className="mt-0.5 text-[15.5px] font-extrabold text-ink">
                    {t.protocol.todayFrictionSection}
                  </h2>
                </div>
                <span className="clinical-metric text-xs font-extrabold text-muted">
                  {t.protocol.dayHeaderPrefix} {viewingDay}
                </span>
              </div>

              {/* 3 Clinical Phases Overview */}
              <div className="grid grid-cols-3 gap-1.5">
                {therapyPhases.map((ph, pIdx) => {
                  const isCurrentPhase = pIdx === activePhaseIndex;
                  return (
                    <div
                      key={ph.range}
                      className={`rounded-xl border px-2.5 py-2 text-center ${
                        isCurrentPhase
                          ? 'border-accent bg-accentSoft text-accent'
                          : 'border-hairline bg-surface text-muted'
                      }`}
                    >
                      <div className="truncate text-[10.5px] font-extrabold">
                        {isTr ? ph.trTitle : ph.enTitle}
                      </div>
                      <div className="clinical-metric mt-0.5 text-[10px] font-bold">
                        {t.protocol.dayHeaderPrefix} {ph.range}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* 7-Day Interactive Selector Strip */}
              <div className="grid grid-cols-7 gap-1.5">
                {dayChain.map((dNum) => {
                  const dayRow = protocolDays.find((d) => d.dayNumber === dNum);
                  const isDone = Boolean(dayRow?.isCompleted);
                  const isCurrent = dNum === viewingDay;
                  return (
                    <button
                      key={dNum}
                      type="button"
                      onClick={() => {
                        void triggerSelectionHaptic();
                        setViewingDay(dNum);
                      }}
                      className={`clinical-metric flex flex-col items-center justify-center rounded-xl border py-1.5 text-xs font-extrabold transition-all ${
                        isCurrent
                          ? 'border-accent bg-actionFill text-white shadow-sm'
                          : isDone
                            ? 'border-optimal/40 bg-optimalSoft text-optimal'
                            : 'border-hairline bg-surface text-ink hover:border-accent/60'
                      }`}
                    >
                      <span>{dNum}</span>
                      {isDone ? (
                        <Check className="mt-0.5 h-3 w-3" />
                      ) : (
                        <span className="mt-0.5 h-1 w-1 rounded-full bg-current opacity-60" />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="rounded-2xl border border-hairline bg-surface p-3">
                <p className="text-[13.5px] font-medium leading-relaxed text-ink">
                  {activeCatalogEntry.taskText[locale]}
                </p>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void triggerSelectionHaptic();
                      void onToggleBehavioralTask(viewingDay);
                    }}
                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold transition-colors ${
                      activeProtocolDay?.behavioralTaskCompleted
                        ? 'bg-optimal text-white shadow-sm'
                        : 'border border-accent bg-accentSoft text-accent'
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>
                      {activeProtocolDay?.behavioralTaskCompleted
                        ? t.protocol.completedBadge
                        : isTr
                          ? 'Alışkanlık Görevini Tamamla'
                          : 'Mark Habit Task Complete'}
                    </span>
                  </button>

                  {activeCatalogEntry.requiresWeeklyRetest && (
                    <button
                      type="button"
                      onClick={onStartWeeklyRetest}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-hairline bg-card px-3 py-2 text-xs font-bold text-accent"
                    >
                      <Zap className="h-3.5 w-3.5" />
                      <span>
                        {activeProtocolDay?.retestCompleted
                          ? isTr
                            ? 'Haftalık Ölçüm Tamamlandı'
                            : 'Weekly Check Done'
                          : t.protocol.launchWeeklyRetestBtn}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </section>
          </div>
        )}

        {/* =================================================================
         * TAB 2: KALKAN / SHIELD (AT-A-GLANCE FOCUS SHIELD HUB)
         * =============================================================== */}
        {activeTab === 'SHIELD' && (
          <FocusShieldHub
            locale={locale}
            hasProEntitlement={hasProEntitlement}
            onOpenPaywall={() => {
              if (onOpenPaywall) {
                onOpenPaywall();
              }
            }}
          />
        )}

        {/* =================================================================
         * TAB 3: TERAPİ / GAMES (20 CLINICAL COGNITIVE THERAPY MODULES)
         * =============================================================== */}
        {activeTab === 'EXERCISES' && (
          <div className="space-y-3.5">
            <header>
              <div className="flex items-center justify-between gap-2">
                <h1 className="text-[22px] font-extrabold tracking-tight text-ink">
                  {isTr ? 'Bilişsel Terapi Modülleri' : 'Cognitive Therapy Library'}
                </h1>
                <span className="clinical-badge shrink-0">
                  {isTr ? '20 Modül' : '20 Trainings'}
                </span>
              </div>
              <p className="mt-1 text-[13px] font-medium text-muted">
                {isTr
                  ? 'Dikkat, çalışma belleği, dürtü freni ve zihinsel esneklik için 20 bilimsel protokol.'
                  : '20 peer-reviewed protocols for attention, working memory, impulse control, and agility.'}
              </p>

              {/* Category Filter Pills (6 + 4 + 4 + 4 + 2 = 20) */}
              <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto pb-1">
                {(
                  [
                    { id: 'ALL' as const, tr: 'Tümü (20)', en: 'All (20)' },
                    { id: 'ATTENTION' as const, tr: 'Dikkat', en: 'Attention' },
                    { id: 'MEMORY' as const, tr: 'Hafıza', en: 'Memory' },
                    { id: 'SPEED' as const, tr: 'Hız & Refleks', en: 'Speed' },
                    { id: 'AGILITY' as const, tr: 'Çeviklik', en: 'Agility' },
                    { id: 'FOCUS_RESET' as const, tr: 'Odak & Nefes', en: 'Calm & Timer' },
                  ] as const
                ).map((cat) => {
                  const active = categoryFilter === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        void triggerSelectionHaptic();
                        setCategoryFilter(cat.id);
                      }}
                      className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition-colors ${
                        active
                          ? 'bg-actionFill text-white shadow-sm'
                          : 'border border-hairline bg-card text-muted'
                      }`}
                    >
                      {cat[locale]}
                    </button>
                  );
                })}
              </div>
            </header>

            <div className="space-y-3">
              {filteredArenaGames.map((g, idx) => {
                const lastAcc = latestAccuracyByGame.get(g.id);
                const stageNum = computeAdaptiveStageForGame(g.id, exerciseHistory);
                const GameIcon = ARENA_GAME_ICONS[g.id];
                const lockedPro =
                  !hasProEntitlement && !FREE_DAILY_GAME_IDS.has(g.id);

                return (
                  <div key={g.id} className="clinical-card p-4">
                    <div className="flex items-start gap-3">
                      <div
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm"
                        style={{ backgroundColor: g.accentHex }}
                      >
                        <GameIcon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="text-[15.5px] font-extrabold text-ink">
                            {g.title[locale]}
                          </span>
                          <span className="clinical-metric text-xs font-bold text-muted">
                            {g.durationLabel[locale]}
                          </span>
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 rounded-md border border-hairline bg-surface px-2 py-0.5 text-[10.5px] font-bold text-accent">
                            <SparkleIcon className="h-3 w-3" />
                            <span>{g.neuralTarget[locale]}</span>
                          </span>
                          <span className="clinical-metric rounded-md border border-hairline bg-surface px-2 py-0.5 text-[10.5px] font-bold text-muted">
                            {isTr ? `Kademe ${stageNum}` : `Stage ${stageNum}`}
                          </span>
                          {lastAcc !== undefined && (
                            <span className="clinical-badge clinical-badge-teal !py-0 !text-[10.5px]">
                              %{lastAcc} {isTr ? 'Son Doğruluk' : 'Last Score'}
                            </span>
                          )}
                        </div>

                        <p className="mt-1.5 text-[12.5px] font-medium leading-snug text-ink">
                          {g.tagline[locale]}
                        </p>
                        <p className="mt-0.5 text-[11.5px] font-medium leading-snug text-muted">
                          {g.realWorldBenefit[locale]}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        handleLaunchGame(g.id, (Date.now() % 97) + idx)
                      }
                      className={`mt-3 flex w-full items-center justify-center gap-2 rounded-2xl py-2.5 text-[13.5px] font-extrabold transition-all active:scale-[0.99] ${
                        lockedPro
                          ? 'bg-amber-700 text-white shadow-sm'
                          : 'bg-accentSoft text-accent hover:bg-actionFill hover:text-white'
                      }`}
                    >
                      {lockedPro ? (
                        <>
                          <Crown className="h-4 w-4" />
                          <span>
                            {isTr
                              ? '3 Gün Ücretsiz Denemeyle Aç'
                              : 'Unlock with 3-Day Free Trial'}
                          </span>
                        </>
                      ) : (
                        <>
                          <Play className="h-4 w-4 fill-current" />
                          <span>{isTr ? 'Eğitime Başla' : 'Start Training'}</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* =================================================================
         * TAB 4: GELİŞİM / STATS (PLAIN-LANGUAGE FOCUS SCORE + 4 SKILLS + CHART)
         * =============================================================== */}
        {activeTab === 'RCI_CHART' && (
          <div className="space-y-3.5">
            <header className="flex items-center justify-between gap-2">
              <div>
                <h1 className="text-[22px] font-extrabold tracking-tight text-ink">
                  {t.protocol.rciView.title}
                </h1>
                <p className="mt-0.5 text-[13px] font-medium text-muted">
                  {t.protocol.rciView.subtitle}
                </p>
              </div>
              {latestSession && (
                <button
                  type="button"
                  onClick={onOpenLatestReport}
                  className="shrink-0 rounded-xl border border-hairline bg-card px-3 py-2 text-xs font-extrabold text-accent shadow-sm"
                >
                  {isTr ? 'Tam Karne' : 'Full Card'}
                </button>
              )}
            </header>

            {/* 1. Primary 3-Card Summary (Plain Human Language) */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="clinical-card p-3 text-center">
                <div className="text-[11px] font-bold text-muted">
                  {isTr ? 'Odak Puanı' : 'Focus Score'}
                </div>
                <div className="clinical-metric mt-1 text-[20px] font-extrabold text-accent">
                  {assessmentSummary ? `${assessmentSummary.ciiScore}` : '—'}
                </div>
              </div>
              <div className="clinical-card p-3 text-center">
                <div className="text-[11px] font-bold text-muted">
                  {isTr ? 'Tepki Hızı' : 'Reaction Speed'}
                </div>
                <div className="clinical-metric mt-1 text-[20px] font-extrabold text-optimal">
                  {assessmentSummary ? `${assessmentSummary.medianRtMs} ms` : '—'}
                </div>
              </div>
              <div className="clinical-card p-3 text-center">
                <div className="text-[11px] font-bold text-muted">
                  {isTr ? '7g Kalkan' : '7d Shield'}
                </div>
                <div className="clinical-metric mt-1 text-[20px] font-extrabold text-ink">
                  {formatDurationSummary(focusMetrics.verifiedFocusSeconds7d, locale)}
                </div>
              </div>
            </div>

            {/* 2. 4 Core Focus Skills Directly Visible */}
            {latestSession && (
              <section className="clinical-card space-y-2.5 p-4">
                <div className="text-[14.5px] font-extrabold text-ink">
                  {isTr ? '4 Temel Odak Becerin' : 'Your 4 Core Focus Skills'}
                </div>
                <div className="space-y-2.5">
                  {[
                    latestSession.report.axes.inhib,
                    latestSession.report.axes.vigil,
                    latestSession.report.axes.switchAxis,
                    latestSession.report.axes.memory,
                  ].map((ax) => {
                    const strong = !ax.isDeviated && ax.finalScore >= 58;
                    return (
                      <div key={ax.key}>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-ink">
                            {t.report.axisNames[ax.key]}
                          </span>
                          <span className="clinical-metric font-extrabold text-ink">
                            {ax.finalScore}/100
                          </span>
                        </div>
                        <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-elevated">
                          <div
                            className={`h-full rounded-full ${
                              strong
                                ? 'bg-optimal'
                                : ax.finalScore >= 40
                                  ? 'bg-caution'
                                  : 'bg-deviation'
                            }`}
                            style={{ width: `${Math.max(6, ax.finalScore)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 3. Secondary Glance Metrics */}
            <div className="clinical-card grid grid-cols-2 gap-3 p-3.5 text-xs">
              <div>
                <div className="font-bold text-muted">
                  {isTr ? 'Dürtü Kontrolü Hatası' : 'Impulse Mistakes'}
                </div>
                <div className="clinical-metric mt-0.5 text-sm font-extrabold text-ink">
                  {assessmentSummary
                    ? `%${assessmentSummary.commissionErrorPercent}`
                    : '—'}
                </div>
              </div>
              <div>
                <div className="font-bold text-muted">
                  {isTr ? 'Geçiş Hızı Farkı' : 'Switch Speed Cost'}
                </div>
                <div className="clinical-metric mt-0.5 text-sm font-extrabold text-ink">
                  {assessmentSummary ? `+${assessmentSummary.switchCostMs} ms` : '—'}
                </div>
              </div>
              <div>
                <div className="font-bold text-muted">
                  {isTr ? 'Egzersiz Doğruluğu' : 'Training Accuracy'}
                </div>
                <div className="clinical-metric mt-0.5 text-sm font-extrabold text-optimal">
                  {meanExerciseAccuracy !== null
                    ? `%${meanExerciseAccuracy} (${exerciseHistory.length})`
                    : `${exerciseHistory.length}`}
                </div>
              </div>
              <div>
                <div className="font-bold text-muted">
                  {isTr ? 'Engellenen Girişim' : 'Blocked Attempts'}
                </div>
                <div className="clinical-metric mt-0.5 text-sm font-extrabold text-accent">
                  {focusMetrics.blockedAttemptsTotal}
                </div>
              </div>
            </div>

            {/* 4. Progress Chart Card */}
            <div className="clinical-card p-4">
              {sessions.length === 0 ? (
                <div className="space-y-2.5 py-3 text-center">
                  <div className="text-[15px] font-extrabold text-ink">
                    {isTr
                      ? 'Henüz Odak Ölçümü Yapılmadı'
                      : 'No Focus Check Recorded Yet'}
                  </div>
                  <p className="text-xs font-medium leading-relaxed text-muted">
                    {isTr
                      ? 'Başlangıç odak puanını ve kişisel gelişim grafiğini oluşturmak için 75 saniyelik ilk testi tamamla.'
                      : 'Complete your 75-second focus check to see your starting Focus Score and progress chart.'}
                  </p>
                  <button
                    type="button"
                    onClick={onStartWeeklyRetest}
                    className="clinical-cta inline-flex items-center gap-2 px-5 py-3 text-xs font-extrabold"
                  >
                    <Zap className="h-4 w-4" />
                    <span>
                      {isTr ? '75 sn İlk Ölçümü Başlat' : 'Start 75s Focus Check'}
                    </span>
                  </button>
                </div>
              ) : (
                <>
                  {(() => {
                    const svgW = 340;
                    const svgH = 185;
                    const padL = 36;
                    const padR = 18;
                    const padT = 20;
                    const padB = 30;
                    const plotW = svgW - padL - padR;
                    const plotH = svgH - padT - padB;

                    const yForScore = (sc: number) =>
                      padT + plotH - (Math.max(0, Math.min(100, sc)) / 100) * plotH;

                    const baseScore = baselineSession!.compositeCii;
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
                                fontFamily="var(--font-mono)"
                              >
                                {val}
                              </text>
                            </g>
                          );
                        })}

                        {recoveryTarget < 99 && (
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
                              fontFamily="var(--font-sans)"
                            >
                              {isTr
                                ? `Hedef: ${Math.round(recoveryTarget)}`
                                : `Goal: ${Math.round(recoveryTarget)}`}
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
                              fontFamily="var(--font-mono)"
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
                              fontFamily="var(--font-sans)"
                            >
                              {p.idx === 0
                                ? t.protocol.rciView.chartBaselineLabel
                                : `${p.idx + 1}. Test`}
                            </text>
                          </g>
                        ))}
                      </svg>
                    );
                  })()}

                  {sessions.length < 2 ? (
                    <p className="mt-3 rounded-2xl bg-surface p-3 text-[13px] font-medium text-muted">
                      {t.protocol.rciView.emptySingleSession}
                    </p>
                  ) : (
                    latestRci && (
                      <div className="mt-3 rounded-2xl bg-optimalSoft p-3 text-[13.5px] font-extrabold text-optimal">
                        {t.protocol.rciView.classifications[latestRci.classification]}
                      </div>
                    )
                  )}
                </>
              )}
            </div>

            {/* 5. Recent Trainings Log */}
            <div className="clinical-card p-4">
              <div className="text-[13.5px] font-extrabold text-ink">
                {isTr ? 'Son Tamamlanan Terapi Modülleri' : 'Recent Completed Trainings'}
              </div>
              {exerciseHistory.length === 0 ? (
                <p className="mt-1.5 text-xs font-medium text-muted">
                  {isTr
                    ? 'Tamamladığın egzersizler ve doğruluk oranların burada görünür.'
                    : 'Your completed exercises and accuracy scores appear here.'}
                </p>
              ) : (
                <div className="mt-2 divide-y divide-hairline text-[13.5px]">
                  {exerciseHistory.slice(0, 8).map((ex) => {
                    const meta = ARENA_GAMES.find((g) => g.id === ex.exerciseType);
                    const label = meta ? meta.title[locale] : ex.exerciseType;
                    return (
                      <div
                        key={ex.id}
                        className="flex items-center justify-between py-2"
                      >
                        <span className="font-bold text-ink">{label}</span>
                        <span className="clinical-metric font-extrabold text-optimal">
                          %{ex.primaryScorePercent}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onStartWeeklyRetest}
              className="clinical-cta flex w-full items-center justify-center gap-2 py-4 text-[15.5px] font-extrabold"
            >
              <Zap className="h-5 w-5" />
              <span>{t.protocol.rciView.triggerRetestBtn}</span>
              <ArrowRight className="h-5 w-5" />
            </button>
          </div>
        )}

        {/* =================================================================
         * TAB 5: PROFİL / PROFILE (ZERO-EMOJI CLEAN PROFILE, MEMBERSHIP & PREFS)
         * =============================================================== */}
        {activeTab === 'SETTINGS' && (
          <div className="space-y-3.5">
            <header>
              <h1 className="text-[22px] font-extrabold tracking-tight text-ink">
                {isTr ? 'Profil & Ayarlar' : 'Profile & Settings'}
              </h1>
              <p className="mt-0.5 text-[13px] font-medium text-muted">
                {isTr
                  ? 'Kişisel hedeflerin, şeffaf üyelik yönetimi ve uygulama tercihleri.'
                  : 'Your focus goals, transparent membership controls, and preferences.'}
              </p>
            </header>

            {/* 1. Personal Profile & Focus Goals Card */}
            <section className="clinical-card space-y-3.5 p-4">
              <div className="flex items-center gap-3.5">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-teal-600 text-[20px] font-extrabold text-white shadow-md">
                  {(nameInput.trim()[0] ?? 'A').toUpperCase()}
                </div>
                <div className="flex-1">
                  <label className="block text-xs font-bold text-muted">
                    {isTr ? 'Adın veya Rumuzun' : 'Display Name'}
                  </label>
                  <input
                    type="text"
                    value={nameInput}
                    maxLength={28}
                    placeholder={isTr ? 'Adını yaz...' : 'Enter your name...'}
                    onChange={(e) => setNameInput(e.target.value)}
                    onBlur={() => {
                      if (onUpdateProfileFields) {
                        void onUpdateProfileFields({ displayName: nameInput.trim() });
                      }
                    }}
                    className="mt-1 w-full rounded-xl border border-hairline bg-surface px-3 py-2 text-[14px] font-bold text-ink outline-none focus:border-accent"
                  />
                </div>
              </div>

              {/* Clean Summary Strip */}
              <div className="grid grid-cols-3 gap-2 rounded-2xl bg-surface p-3 text-center">
                <div>
                  <div className="text-[11px] font-bold text-muted">
                    {isTr ? 'Odak Puanı' : 'Focus Score'}
                  </div>
                  <div className="clinical-metric mt-0.5 text-[15px] font-extrabold text-accent">
                    {assessmentSummary ? `${assessmentSummary.ciiScore}/100` : '—'}
                  </div>
                </div>
                <div className="border-x border-hairline px-1">
                  <div className="text-[11px] font-bold text-muted">
                    {isTr ? '7g Kalkan' : '7d Shield'}
                  </div>
                  <div className="clinical-metric mt-0.5 truncate text-[15px] font-extrabold text-ink">
                    {formatDurationSummary(focusMetrics.verifiedFocusSeconds7d, locale)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-bold text-muted">
                    {isTr ? 'Program' : 'Plan'}
                  </div>
                  <div className="clinical-metric mt-0.5 text-[15px] font-extrabold text-optimal">
                    {completedProtocolDaysCount}/21
                  </div>
                </div>
              </div>

              {/* Daily Time-Saving Goal */}
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-muted">
                    {isTr
                      ? 'Günlük Zaman Kazanım Hedefi'
                      : 'Daily Time-Saving Goal'}
                  </span>
                  <Clock className="h-3.5 w-3.5 text-optimal" />
                </div>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {(
                    [
                      { min: 60 as const, tr: '1 sa / gün', en: '1h / day' },
                      { min: 90 as const, tr: '1.5 sa / gün', en: '1.5h / day' },
                      { min: 120 as const, tr: '2 sa / gün', en: '2h / day' },
                    ] as const
                  ).map((opt) => {
                    const selected = dailySaveGoalMin === opt.min;
                    return (
                      <button
                        key={opt.min}
                        type="button"
                        onClick={() => {
                          void handleSelectDailySaveGoal(opt.min);
                        }}
                        className={`clinical-metric rounded-xl border py-2 text-xs font-extrabold transition-all ${
                          selected
                            ? 'border-optimal bg-optimal text-white shadow-sm'
                            : 'border-hairline bg-surface text-ink'
                        }`}
                      >
                        {opt[locale]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Primary Focus Goal (Vector Icons — Zero Emojis) */}
              <div>
                <div className="text-xs font-bold text-muted">
                  {isTr ? 'Öncelikli Odak Hedefin' : 'Primary Focus Goal'}
                </div>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {goalOptions.map((goal) => {
                    const selected =
                      (profile.focusGoal ?? 'REDUCE_SCROLLING') === goal.key;
                    const GoalIcon = goal.Icon;
                    return (
                      <button
                        key={goal.key}
                        type="button"
                        onClick={() => {
                          void triggerSelectionHaptic();
                          if (onUpdateProfileFields) {
                            void onUpdateProfileFields({ focusGoal: goal.key });
                          }
                        }}
                        className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-extrabold transition-all ${
                          selected
                            ? 'border-accent bg-accentSoft text-accent'
                            : 'border-hairline bg-surface text-ink'
                        }`}
                      >
                        <GoalIcon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{goal[locale]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Age Bracket */}
              <div>
                <div className="text-xs font-bold text-muted">
                  {isTr ? 'Yaş Grubun' : 'Age Group'}
                </div>
                <div className="mt-1.5 grid grid-cols-5 gap-1.5">
                  {(['18-24', '25-34', '35-44', '45-54', '55+'] as AgeBracket[]).map(
                    (ab) => (
                      <button
                        key={ab}
                        type="button"
                        onClick={() => {
                          void triggerSelectionHaptic();
                          if (onUpdateProfileFields) {
                            void onUpdateProfileFields({ ageBracket: ab });
                          }
                        }}
                        className={`clinical-metric rounded-xl border py-2 text-xs font-extrabold ${
                          profile.ageBracket === ab
                            ? 'border-accent bg-actionFill text-white'
                            : 'border-hairline bg-surface text-ink'
                        }`}
                      >
                        {ab}
                      </button>
                    )
                  )}
                </div>
              </div>
            </section>

            {/* 2. Prominent Subscription Management & Zero-Risk Cancellation Center */}
            <section className="space-y-3 rounded-3xl border-2 border-accent/40 bg-card p-4 shadow-card">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300">
                    <Crown className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-[15.5px] font-extrabold text-ink">
                      {isTr
                        ? 'Üyelik & Tek Dokunuşla İptal Merkezi'
                        : 'Subscription & Cancellation Center'}
                    </div>
                    <div className="text-xs font-semibold text-muted">
                      {isTr
                        ? 'Şeffaf mağaza kontrolü · Sıfır sürpriz ücret'
                        : '1-tap store management · Zero surprise charges'}
                    </div>
                  </div>
                </div>

                <span
                  className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-extrabold ${
                    !hasProEntitlement
                      ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                      : isInThreeDayTrial
                        ? 'bg-sky-500/15 text-sky-800 dark:text-sky-300'
                        : 'bg-optimalSoft text-optimal'
                  }`}
                >
                  {membershipBadgeLabel}
                </span>
              </div>

              <div className="rounded-2xl bg-surface p-3 text-xs font-semibold text-muted">
                {hasProEntitlement ? (
                  <span>
                    {isTr
                      ? 'Tüm Pro özellikler (Uygulama Kalkanı, Odak Sesleri ve 20 Bilişsel Terapi Modülü) hesabında açık. Planını dilediğin an aşağıdan yönetebilir veya tek dokunuşla iptal edebilirsin.'
                      : 'All Pro features (App Shield, Focus Sounds & all 20 Cognitive Therapy Trainings) are active. Manage or cancel anytime below in one tap.'}
                  </span>
                ) : (
                  <span>
                    {isTr
                      ? 'Şu anda Ücretsiz Temel Paket kullanıyorsun. Yıllık ₺499,99 (ayda ₺41,66) veya Aylık ₺99,99 planlarıyla 3 gün 0 TL deneyebilirsin.'
                      : 'You are on the Free Basic Plan. Try Atentia Pro 3 days for $0.00 ($19.99/yr or $3.99/mo, cancel anytime).'}
                  </span>
                )}
              </div>

              {restoreFeedback && (
                <div className="rounded-xl bg-accentSoft p-3 text-xs font-extrabold text-accent">
                  {restoreFeedback}
                </div>
              )}

              <div className="space-y-2">
                {!hasProEntitlement && onOpenPaywall && (
                  <button
                    type="button"
                    onClick={onOpenPaywall}
                    className="clinical-cta flex w-full items-center justify-center gap-2 py-3.5 text-[14px] font-extrabold"
                  >
                    <Zap className="h-4 w-4" />
                    <span>
                      {isTr
                        ? '3 Gün Ücretsiz Denemeyi Başlat (0 TL)'
                        : 'Start 3-Day Free Trial ($0.00)'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    void triggerSelectionHaptic();
                    void billingService.openStoreSubscriptionManagement();
                  }}
                  className="flex w-full items-center justify-between rounded-2xl border-2 border-accent bg-accentSoft px-4 py-3.5 text-left text-[13.5px] font-extrabold text-accent transition-colors hover:bg-actionFill hover:text-white"
                >
                  <span className="inline-flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span>
                      {isTr
                        ? 'Aboneliği Yönet / Tek Dokunuşla İptal Et'
                        : 'Manage Subscription / 1-Tap Cancel'}
                    </span>
                  </span>
                  <ExternalLink className="h-4 w-4 shrink-0" />
                </button>

                <div className="rounded-2xl border border-hairline bg-surface">
                  <button
                    type="button"
                    onClick={() => {
                      void triggerSelectionHaptic();
                      setCancelGuideOpen((prev) => !prev);
                    }}
                    className="flex w-full items-center justify-between px-3.5 py-3 text-left text-xs font-extrabold text-ink"
                  >
                    <span>
                      {isTr
                        ? 'Nasıl İptal Edilir? (Sıfır Risk Güvencesi)'
                        : 'How to Cancel? (Zero-Risk Guarantee)'}
                    </span>
                    {cancelGuideOpen ? (
                      <ChevronUp className="h-4 w-4 text-muted" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-muted" />
                    )}
                  </button>

                  {cancelGuideOpen && (
                    <div className="border-t border-hairline px-3.5 py-3 text-xs font-medium leading-relaxed text-muted">
                      {isTr
                        ? 'Yukarıdaki "Aboneliği Yönet / Tek Dokunuşla İptal Et" butonuna dokunduğunda doğrudan Apple App Store veya Google Play resmi abonelik ekranın açılır ve üyeliğini 5 saniye içinde tek dokunuşla iptal edebilirsin. 3. gün sona ermeden iptal ettiğinde kartından 0 TL çekilir.'
                        : 'Tapping "Manage Subscription / 1-Tap Cancel" above opens your official Apple App Store or Google Play subscriptions page, where you can cancel in 5 seconds with a single tap. Cancel anytime before Day 3 ends and pay $0.00.'}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    void triggerSelectionHaptic();
                    void billingService.restorePurchases().then((res) => {
                      if (res.restored) onEntitlementRestored?.();
                      setRestoreFeedback(
                        res.restored
                          ? t.paywall.restoreSuccessMsg
                          : t.paywall.restoreEmptyMsg
                      );
                    });
                  }}
                  className="w-full rounded-xl border border-hairline bg-surface py-3 text-[13px] font-bold text-ink transition-colors hover:border-accent"
                >
                  {t.protocol.settings.restorePurchasesBtn}
                </button>
              </div>
            </section>

            {/* 3. App Preferences, Scientific References & Data Privacy */}
            <section className="clinical-card space-y-3.5 p-4">
              {/* Sound Effects Toggle */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  {soundOn ? (
                    <Volume2 className="h-5 w-5 text-accent" />
                  ) : (
                    <VolumeX className="h-5 w-5 text-muted" />
                  )}
                  <div>
                    <div className="text-[14px] font-extrabold text-ink">
                      {isTr ? 'Ses Efektleri' : 'Sound Effects'}
                    </div>
                    <div className="text-xs font-medium text-muted">
                      {isTr
                        ? 'Egzersiz geri bildirim sesleri'
                        : 'Subtle exercise feedback chimes'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = !soundOn;
                    setSoundEffectsEnabled(next);
                    if (onUpdateProfileFields) {
                      void onUpdateProfileFields({ soundEnabled: next });
                    }
                  }}
                  className={`rounded-full px-4 py-1.5 text-xs font-extrabold ${
                    soundOn ? 'bg-optimal text-white' : 'bg-elevated text-muted'
                  }`}
                >
                  {soundOn ? (isTr ? 'Açık' : 'On') : isTr ? 'Kapalı' : 'Muted'}
                </button>
              </div>

              {/* Reminders */}
              <div className="flex items-center justify-between border-t border-hairline pt-3.5">
                <div className="flex items-center gap-2.5">
                  <Bell className="h-5 w-5 text-accent" />
                  <div>
                    <div className="text-[14px] font-extrabold text-ink">
                      {isTr ? 'Günlük Odak Hatırlatıcıları' : 'Daily Focus Reminders'}
                    </div>
                    <div className="text-xs font-medium text-muted">
                      {isTr
                        ? 'Nazik antrenman ve odak hatırlatmaları'
                        : 'Gentle daily training & focus nudges'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void (async () => {
                      const next = !profile.notificationsEnabled;
                      if (next) {
                        const granted = await requestAndScheduleProtocolReminders(
                          t,
                          false
                        );
                        await onToggleNotificationsPref(granted);
                      } else {
                        await cancelAllProtocolReminders();
                        await onToggleNotificationsPref(false);
                      }
                    })();
                  }}
                  className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-extrabold ${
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

              {/* Theme Selector */}
              <div className="border-t border-hairline pt-3.5">
                <div className="text-xs font-bold text-muted">
                  {t.protocol.settings.themeLabel}
                </div>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void triggerSelectionHaptic();
                      void setTheme('dark');
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-extrabold transition-all ${
                      theme === 'dark'
                        ? 'border-accent bg-actionFill text-white shadow-sm'
                        : 'border-hairline bg-surface text-ink'
                    }`}
                  >
                    <Moon className="h-3.5 w-3.5" />
                    <span>{t.protocol.settings.themeDark}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      void triggerSelectionHaptic();
                      void setTheme('light');
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-extrabold transition-all ${
                      theme === 'light'
                        ? 'border-accent bg-actionFill text-white shadow-sm'
                        : 'border-hairline bg-surface text-ink'
                    }`}
                  >
                    <Sun className="h-3.5 w-3.5" />
                    <span>{t.protocol.settings.themeLight}</span>
                  </button>
                </div>
              </div>

              {/* Language Selector */}
              <div className="border-t border-hairline pt-3.5">
                <div className="text-xs font-bold text-muted">
                  {t.protocol.settings.languageLabel}
                </div>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void triggerSelectionHaptic();
                      void setLocale('tr');
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-extrabold transition-all ${
                      locale === 'tr'
                        ? 'border-accent bg-actionFill text-white shadow-sm'
                        : 'border-hairline bg-surface text-ink'
                    }`}
                  >
                    <Globe className="h-3.5 w-3.5" />
                    <span>Türkçe (TR)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      void triggerSelectionHaptic();
                      void setLocale('en');
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-extrabold transition-all ${
                      locale === 'en'
                        ? 'border-accent bg-actionFill text-white shadow-sm'
                        : 'border-hairline bg-surface text-ink'
                    }`}
                  >
                    <Globe className="h-3.5 w-3.5" />
                    <span>English (EN)</span>
                  </button>
                </div>
              </div>

              {/* Links */}
              <div className="space-y-2 border-t border-hairline pt-3.5">
                <button
                  type="button"
                  onClick={onOpenLatestReport}
                  className="flex w-full items-center justify-between rounded-xl bg-surface px-3.5 py-3 text-[13px] font-bold text-ink"
                >
                  <span className="inline-flex items-center gap-2">
                    <FileText className="h-4 w-4 text-accent" />
                    {latestSession
                      ? t.protocol.settings.viewLatestReportBtn
                      : isTr
                        ? 'İlk 75 sn Odak Ölçümünü Yap'
                        : 'Take Initial 75s Focus Check'}
                  </span>
                  <ArrowRight className="h-4 w-4 text-muted" />
                </button>

                <button
                  type="button"
                  onClick={() => setMethodologyOpen(true)}
                  className="flex w-full items-center justify-between rounded-xl bg-surface px-3.5 py-3 text-[13px] font-bold text-ink"
                >
                  <span className="inline-flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-accent" />
                    {t.protocol.settings.methodologyBtn}
                  </span>
                  <ArrowRight className="h-4 w-4 text-muted" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void openExternalLegalUrl(LEGAL_URLS.support);
                  }}
                  className="flex w-full items-center justify-between rounded-xl bg-surface px-3.5 py-3 text-[13px] font-bold text-ink"
                >
                  <span className="inline-flex items-center gap-2">
                    <HelpCircle className="h-4 w-4 text-accent" />
                    {isTr ? 'Destek ve İletişim' : 'Help & Support'}
                  </span>
                  <ExternalLink className="h-4 w-4 text-muted" />
                </button>

                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      void openExternalLegalUrl(LEGAL_URLS.termsOfUse);
                    }}
                    className="rounded-xl border border-hairline bg-surface py-2.5 text-xs font-bold text-muted hover:text-ink"
                  >
                    {t.paywall.termsLink}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void openExternalLegalUrl(LEGAL_URLS.privacyPolicy);
                    }}
                    className="rounded-xl border border-hairline bg-surface py-2.5 text-xs font-bold text-muted hover:text-ink"
                  >
                    {t.paywall.privacyLink}
                  </button>
                </div>
              </div>
            </section>

            {/* 4. Atomic Local Data Reset */}
            <section className="rounded-3xl border border-deviation/35 bg-deviationSoft p-4">
              <div className="flex items-center gap-2 text-[14px] font-extrabold text-deviation">
                <Trash2 className="h-4 w-4" />
                <span>{t.protocol.settings.dataEraseSection}</span>
              </div>
              <p className="mt-1 text-xs font-medium text-ink/80">
                {t.protocol.settings.dataEraseDesc}
              </p>
              <button
                type="button"
                onClick={() => setConfirmWipeOpen(true)}
                className="mt-3 w-full rounded-xl bg-deviation py-3 text-xs font-extrabold text-white"
              >
                {t.protocol.settings.dataEraseBtn}
              </button>
            </section>
          </div>
        )}
      </div>

      {/* ===================================================================
       * ROCK-SOLID PINNED 5-TAB FROSTED-GLASS BOTTOM NAVIGATION BAR
       * (`Ana Sayfa` / `Home` first on the left!)
       * ================================================================= */}
      <nav
        className="frosted-nav fixed inset-x-0 bottom-0 z-40 border-t border-hairline bg-card/88 backdrop-blur-xl"
        style={{
          paddingBottom: 'max(10px, env(safe-area-inset-bottom))',
          paddingTop: '7px',
        }}
      >
        <div className="mx-auto grid max-w-lg grid-cols-5 gap-1 px-2.5">
          {(
            [
              {
                id: 'PROTOCOL' as const,
                label: isTr ? 'Ana Sayfa' : 'Home',
                Icon: Home,
              },
              {
                id: 'SHIELD' as const,
                label: isTr ? 'Kalkan' : 'Shield',
                Icon: ShieldCheck,
              },
              {
                id: 'EXERCISES' as const,
                label: isTr ? 'Terapi' : 'Games',
                Icon: Brain,
              },
              {
                id: 'RCI_CHART' as const,
                label: isTr ? 'Gelişim' : 'Stats',
                Icon: TrendingUp,
              },
              {
                id: 'SETTINGS' as const,
                label: isTr ? 'Profil' : 'Profile',
                Icon: User,
              },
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
                className={`flex flex-col items-center justify-center gap-0.5 rounded-2xl py-2 text-[11px] font-extrabold transition-all ${
                  active ? 'bg-accentSoft text-accent' : 'text-muted hover:text-ink'
                }`}
              >
                <IconComp className="h-5 w-5" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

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
          <div className="clinical-card max-w-md p-6">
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
