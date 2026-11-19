import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  CalendarCheck,
  Check,
  CheckCircle2,
  Crown,
  ExternalLink,
  Flame,
  Gamepad2,
  HelpCircle,
  Lock,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Timer,
  Trash2,
  TrendingUp,
  User,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { LEGAL_URLS, openExternalLegalUrl } from '../constants/legalUrls';
import {
  ARENA_GAMES,
  buildProceduralDailyWorkout,
  getGameById,
  getXpRankTitle,
} from '../games/gameCatalog';
import { ArenaGameModal } from '../games/ArenaGameModal';
import { useI18n } from '../i18n/I18nProvider';
import { billingService } from '../services/billingService';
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

type DashboardTab = 'PROTOCOL' | 'EXERCISES' | 'RCI_CHART' | 'SETTINGS';

const FREE_DAILY_GAME_IDS = new Set<ArenaGameId>(['SCHULTE_GRID', 'FOCUS_STUDIO']);

interface ProtocolDashboardScreenProps {
  profile: UserProfileRecord;
  protocolDays: ProtocolDayRecord[];
  sessions: AssessmentSessionRecord[];
  exerciseHistory: ExerciseSessionRecord[];
  hasProEntitlement?: boolean;
  initialTab?: DashboardTab;
  initialSelectedDay?: number;
  onToggleBehavioralTask: (dayNumber: number) => Promise<void>;
  onCompleteExerciseSession: (
    record: ExerciseSessionRecord,
    earnedXp?: number,
    nextGameLevel?: number,
    newHighScore?: number
  ) => Promise<void>;
  onUpdateProfileFields?: (patch: Partial<UserProfileRecord>) => Promise<void>;
  onOpenPaywall?: () => void;
  onStartWeeklyRetest: () => void;
  onOpenLatestReport: () => void;
  onToggleNotificationsPref: (enabled: boolean) => Promise<void>;
  onWipeAllData: () => Promise<void>;
}

export const ProtocolDashboardScreen: React.FC<ProtocolDashboardScreenProps> = ({
  profile,
  sessions,
  exerciseHistory,
  hasProEntitlement = true,
  initialTab,
  initialSelectedDay,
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
  const [completedSlotsToday, setCompletedSlotsToday] = useState<Set<number>>(
    () => new Set()
  );
  const [lockedDayNotice, setLockedDayNotice] = useState<string | null>(null);

  // Active Game Modal
  const [activeGame, setActiveGame] = useState<{
    gameId: ArenaGameId;
    slotIdx?: number;
    variantSeed: number;
  } | null>(null);

  // Social Media Break Live Countdown (Zero Shortcuts!)
  const [socialBreakEndMs, setSocialBreakEndMs] = useState<number | null>(null);
  const [socialBreakRemSec, setSocialBreakRemSec] = useState<number>(0);

  // Profile / Settings state
  const [nameInput, setNameInput] = useState<string>(profile.displayName ?? '');
  const [methodologyOpen, setMethodologyOpen] = useState(false);
  const [confirmWipeOpen, setConfirmWipeOpen] = useState(false);
  const [restoreFeedback, setRestoreFeedback] = useState<string | null>(null);

  const soundOn = profile.soundEnabled !== false;

  useEffect(() => {
    setSoundEffectsEnabled(soundOn);
  }, [soundOn]);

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

  const unlockedDay = Math.max(
    1,
    initialSelectedDay ?? profile.unlockedWorkoutDay ?? 1
  );
  const [viewingDay, setViewingDay] = useState<number>(unlockedDay);

  const totalXp =
    profile.totalXp ??
    Math.max(120, exerciseHistory.length * 85 + (unlockedDay - 1) * 180);
  const currentStreak = profile.currentStreak ?? Math.max(1, unlockedDay);
  const rankInfo = getXpRankTitle(totalXp, locale);

  const primaryAxis: CognitiveAxisKey =
    profile.primaryWeakAxis ??
    sessions[sessions.length - 1]?.primaryWeakAxis ??
    'IMPULSE_INHIBITION';

  const gameLevels = profile.gameLevels ?? {};
  const gameHighScores = profile.gameHighScores ?? {};

  const dailyWorkout = useMemo(
    () =>
      buildProceduralDailyWorkout(viewingDay, primaryAxis, gameLevels, mixSeed),
    [viewingDay, primaryAxis, gameLevels, mixSeed]
  );

  const baselineSession = sessions[0] ?? null;
  const latestSession = sessions[sessions.length - 1] ?? null;
  const latestRci = latestSession?.report.rci ?? null;
  const focusIndex1000 = (latestSession?.compositeCii ?? 62) * 10;

  // Visible locked progression strip (shows sliding window of 7 days around unlockedDay)
  const windowStartDay = Math.max(1, unlockedDay - 2);
  const dayChain = Array.from({ length: 7 }, (_, i) => windowStartDay + i);

  const handleLaunchGame = (
    gameId: ArenaGameId,
    variantSeed: number,
    slotIdx?: number
  ) => {
    if (!hasProEntitlement && !FREE_DAILY_GAME_IDS.has(gameId) && slotIdx !== 0) {
      if (onOpenPaywall) {
        onOpenPaywall();
        return;
      }
    }
    setActiveGame({ gameId, slotIdx, variantSeed });
  };

  // Fullscreen Arena Game Modal
  if (activeGame !== null) {
    const gId = activeGame.gameId;
    return (
      <ArenaGameModal
        gameId={gId}
        dayNumber={viewingDay}
        currentLevel={Math.max(1, gameLevels[gId] ?? 1)}
        highScore={gameHighScores[gId] ?? 0}
        initialVariantSeed={activeGame.variantSeed}
        locale={locale}
        onFinishSession={async (rec, earnedXp, nextLv, bestScore) => {
          const nextCompletedSlots = new Set(completedSlotsToday);
          if (activeGame.slotIdx !== undefined) {
            nextCompletedSlots.add(activeGame.slotIdx);
            setCompletedSlotsToday(nextCompletedSlots);
          }

          const updatedLevels = { ...gameLevels, [gId]: nextLv };
          const updatedHighs = { ...gameHighScores, [gId]: bestScore };
          const completedAllThree =
            nextCompletedSlots.size >= 3 && viewingDay === unlockedDay;

          if (onUpdateProfileFields) {
            await onUpdateProfileFields({
              totalXp: totalXp + earnedXp + (completedAllThree ? 150 : 0),
              currentStreak: completedAllThree ? currentStreak + 1 : currentStreak,
              unlockedWorkoutDay: completedAllThree ? unlockedDay + 1 : unlockedDay,
              lastCompletedWorkoutDay: completedAllThree
                ? unlockedDay
                : profile.lastCompletedWorkoutDay,
              gameLevels: updatedLevels,
              gameHighScores: updatedHighs,
            });
          }

          await onCompleteExerciseSession(rec, earnedXp, nextLv, bestScore);
        }}
        onClose={() => setActiveGame(null)}
      />
    );
  }

  const filteredArenaGames = ARENA_GAMES.filter(
    (g) => categoryFilter === 'ALL' || g.category === categoryFilter
  );

  return (
    <div className="min-h-[100dvh] bg-surface text-ink">
      {/* Scrollable Main Container with ample bottom padding for Fixed Navbar */}
      <div
        className="mx-auto max-w-lg px-5 pb-32"
        style={{ paddingTop: 'max(18px, env(safe-area-inset-top))' }}
      >
        {/* =================================================================
         * TAB 1: BUGÜN (LOCKED DAILY PROGRESSION + INFINITE MIX + SOCIAL SHIELD)
         * =============================================================== */}
        {activeTab === 'PROTOCOL' && (
          <div className="space-y-4">
            {/* Hero Status Card (Streak + XP + Rank + Focus Index) */}
            <header className="rounded-3xl bg-gradient-to-br from-[#312E81] via-[#3730A3] to-[#1E1B4B] p-5 text-white shadow-lg">
              <div className="flex items-center justify-between">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-extrabold text-amber-300">
                  <Flame className="h-4 w-4 fill-current" />
                  <span>
                    {currentStreak} {isTr ? 'Günlük Seri' : 'Day Streak'}
                  </span>
                </div>

                <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-extrabold text-emerald-300">
                  <Award className="h-3.5 w-3.5" />
                  <span>
                    Sv.{rankInfo.levelNum} · {rankInfo.rankName}
                  </span>
                </div>
              </div>

              <div className="mt-4 flex items-end justify-between">
                <div>
                  <div className="text-xs font-bold text-indigo-200">
                    {profile.displayName
                      ? `${isTr ? 'Hoş geldin,' : 'Welcome,'} ${profile.displayName}`
                      : isTr
                        ? 'Atentia Odak Endeksi'
                        : 'Atentia Focus Index'}
                  </div>
                  <div className="clinical-metric mt-0.5 text-[32px] font-extrabold leading-none text-white">
                    {focusIndex1000}
                    <span className="text-base font-bold text-indigo-200"> / 1000</span>
                  </div>
                </div>

                <div className="text-right">
                  <div className="clinical-metric text-sm font-extrabold text-sky-300">
                    {totalXp} / {rankInfo.nextXp} XP
                  </div>
                  <div className="text-[11.5px] font-semibold text-indigo-200">
                    {t.report.axisNames[primaryAxis]}
                  </div>
                </div>
              </div>

              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-300 to-emerald-400"
                  style={{
                    width: `${Math.min(100, Math.max(8, ((totalXp % 250) / 250) * 100))}%`,
                  }}
                />
              </div>
            </header>

            {/* STRICT LOCKED DAILY PROGRESSION BAR (Future Days Locked!) */}
            <section className="app-card p-4">
              <div className="flex items-center justify-between">
                <span className="text-[13.5px] font-extrabold text-ink">
                  {isTr
                    ? 'Günlük İlerleme Zincirin'
                    : 'Your Locked Daily Training Chain'}
                </span>
                <span className="text-xs font-bold text-accent">
                  {isTr ? `Gün ${viewingDay}` : `Day ${viewingDay}`}
                </span>
              </div>

              <div className="mt-2.5 grid grid-cols-7 gap-1.5">
                {dayChain.map((dNum) => {
                  const isLocked = dNum > unlockedDay;
                  const isDone = dNum < unlockedDay;
                  const isCurrent = dNum === viewingDay;
                  return (
                    <button
                      key={dNum}
                      type="button"
                      onClick={() => {
                        void triggerSelectionHaptic();
                        if (isLocked) {
                          setLockedDayNotice(
                            isTr
                              ? `🔒 ${dNum}. Gün kilitli! Önce bugünün 3 antrenman oyununu tamamla.`
                              : `🔒 Day ${dNum} is locked! Complete today's 3 workout games first.`
                          );
                          return;
                        }
                        setLockedDayNotice(null);
                        setViewingDay(dNum);
                      }}
                      className={`clinical-metric flex flex-col items-center justify-center rounded-xl border py-2 text-xs font-extrabold transition-all ${
                        isCurrent
                          ? 'border-accent bg-accent text-white shadow-sm'
                          : isDone
                            ? 'border-optimal bg-optimalSoft text-optimal'
                            : 'border-hairline bg-surface/70 text-muted opacity-75'
                      }`}
                    >
                      <span>{dNum}</span>
                      {isLocked ? (
                        <Lock className="mt-0.5 h-3 w-3" />
                      ) : isDone ? (
                        <Check className="mt-0.5 h-3 w-3" />
                      ) : (
                        <span className="mt-0.5 h-1.5 w-1.5 rounded-full bg-current" />
                      )}
                    </button>
                  );
                })}
              </div>

              {lockedDayNotice && (
                <div className="mt-2.5 rounded-xl bg-amber-500/12 px-3 py-2 text-xs font-bold text-amber-700 dark:text-amber-300">
                  {lockedDayNotice}
                </div>
              )}
            </section>

            {/* Today's 3-Game Personalized Procedural Workout */}
            <section className="app-card p-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-[16px] font-extrabold text-ink">
                    {isTr
                      ? `Günün Kişisel Antrenmanı (${completedSlotsToday.size}/3)`
                      : `Today's Curated Workout (${completedSlotsToday.size}/3)`}
                  </h2>
                  <p className="text-xs font-semibold text-muted">
                    {isTr
                      ? 'Her gün farklı oyun ve kurallarla beynini şaşırtır'
                      : 'Fresh procedural game modes tailored to your focus profile'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    void triggerSelectionHaptic();
                    setMixSeed((s) => s + 1);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-accentSoft px-3 py-1.5 text-xs font-extrabold text-accent"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{isTr ? 'Karıştır' : 'Shuffle'}</span>
                </button>
              </div>

              <div className="mt-3.5 space-y-2.5">
                {dailyWorkout.map((slot, idx) => {
                  const meta = getGameById(slot.gameId);
                  const isDone = completedSlotsToday.has(slot.slotIndex);
                  const lockedPro =
                    !hasProEntitlement &&
                    idx > 0 &&
                    !FREE_DAILY_GAME_IDS.has(slot.gameId);

                  return (
                    <div
                      key={`${slot.gameId}-${slot.variantSeed}`}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-hairline bg-surface p-3.5"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm"
                          style={{ backgroundColor: meta.accentHex }}
                        >
                          {isDone ? (
                            <CheckCircle2 className="h-6 w-6" />
                          ) : (
                            <span className="clinical-metric text-[15px] font-extrabold">
                              {idx + 1}
                            </span>
                          )}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[15px] font-extrabold text-ink">
                              {meta.title[locale]}
                            </span>
                            <span className="rounded-md bg-card px-2 py-0.5 text-[11px] font-extrabold text-accent">
                              Sv.{slot.level}
                            </span>
                          </div>
                          <div className="mt-0.5 text-xs font-semibold text-muted">
                            ✦ {slot.variantLabel[locale]} · {meta.durationLabel[locale]}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          handleLaunchGame(
                            slot.gameId,
                            slot.variantSeed,
                            slot.slotIndex
                          )
                        }
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-extrabold shadow-sm transition-transform active:scale-95 ${
                          isDone
                            ? 'bg-optimalSoft text-optimal'
                            : lockedPro
                              ? 'bg-amber-500 text-white'
                              : 'bg-accent text-white'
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
                            <span>{isDone ? (isTr ? 'Tekrar' : 'Replay') : isTr ? 'Başla' : 'Play'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Zero-Shortcuts Smart Social Media Shield Card */}
            <section className="app-card p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-optimal" />
                  <h2 className="text-[15.5px] font-extrabold text-ink">
                    {isTr
                      ? 'Sosyal Medya Farkındalık Kalkanı'
                      : 'Smart Social Media Shield'}
                  </h2>
                </div>
                <span className="rounded-full bg-optimalSoft px-2.5 py-0.5 text-[11px] font-extrabold text-optimal">
                  {isTr ? 'Kurulumsuz' : 'Zero Setup'}
                </span>
              </div>

              <p className="mt-1.5 text-[13px] font-medium leading-relaxed text-muted">
                {isTr
                  ? 'Karmaşık telefon kestirmeleriyle uğraşma! Tek dokunuşla 20 dakikalık sosyal medya detoks molası başlat veya akıllı saat hatırlatıcılarını aç.'
                  : 'No complex phone Shortcuts needed! Start a 1-tap 20-minute break from social scrolling or enable smart daily mindfulness nudges.'}
              </p>

              {socialBreakEndMs ? (
                <div className="mt-3 flex items-center justify-between rounded-2xl bg-optimalSoft px-4 py-3 text-optimal">
                  <div className="flex items-center gap-2 font-extrabold">
                    <Timer className="h-5 w-5" />
                    <span>
                      {isTr ? 'Sosyal Medya Molası Aktif:' : 'Focus Break Active:'}
                    </span>
                  </div>
                  <span className="clinical-metric text-[18px] font-extrabold">
                    {String(Math.floor(socialBreakRemSec / 60)).padStart(2, '0')}:
                    {String(socialBreakRemSec % 60).padStart(2, '0')}
                  </span>
                </div>
              ) : (
                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      void triggerSelectionHaptic();
                      setSocialBreakEndMs(Date.now() + 20 * 60 * 1000);
                      setSocialBreakRemSec(20 * 60);
                      void scheduleSocialBreakCompletionAlert(20, locale);
                    }}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-optimal py-3 text-xs font-extrabold text-white shadow-sm active:scale-95"
                  >
                    <Timer className="h-4 w-4" />
                    <span>{isTr ? '20 dk Mola Başlat' : '20m Scroll Break'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      void (async () => {
                        const next = !profile.notificationsEnabled;
                        if (next) {
                          const ok = await requestAndScheduleProtocolReminders(t, false);
                          await onToggleNotificationsPref(ok);
                        } else {
                          await cancelAllProtocolReminders();
                          await onToggleNotificationsPref(false);
                        }
                      })();
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border py-3 text-xs font-extrabold ${
                      profile.notificationsEnabled
                        ? 'border-accent bg-accentSoft text-accent'
                        : 'border-hairline bg-surface text-ink'
                    }`}
                  >
                    <Bell className="h-4 w-4" />
                    <span>
                      {profile.notificationsEnabled
                        ? isTr
                          ? 'Hatırlatıcı Açık ✓'
                          : 'Nudges On ✓'
                        : isTr
                          ? 'Hatırlatıcıyı Aç'
                          : 'Enable Nudges'}
                    </span>
                  </button>
                </div>
              )}
            </section>
          </div>
        )}

        {/* =================================================================
         * TAB 2: OYUNLAR (12 DISTINCT GAMES · INFINITE PROCEDURAL VARIETY)
         * =============================================================== */}
        {activeTab === 'EXERCISES' && (
          <div className="space-y-4">
            <header>
              <div className="flex items-center justify-between">
                <h1 className="text-[23px] font-extrabold tracking-tight text-ink">
                  {isTr ? 'Zihin & Odak Arenası' : 'Brain & Focus Arena'}
                </h1>
                <span className="rounded-full bg-accentSoft px-3 py-1 text-xs font-extrabold text-accent">
                  {isTr ? '12 Oyun · Sonsuz Mod' : '12 Games · Endless'}
                </span>
              </div>
              <p className="mt-1 text-[13.5px] font-medium text-muted">
                {isTr
                  ? 'Her oyun seviyen yükseldikçe yeni kurallar, hız ve tablolar üretir.'
                  : 'Every game mutates its boards, rules, and speed as you level up.'}
              </p>

              {/* Category Filter Strip */}
              <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
                {(
                  [
                    { id: 'ALL' as const, tr: 'Tümü (12)', en: 'All (12)' },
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
                      onClick={() => setCategoryFilter(cat.id)}
                      className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition-colors ${
                        active
                          ? 'bg-accent text-white shadow-sm'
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
                const lv = Math.max(1, gameLevels[g.id] ?? 1);
                const best = gameHighScores[g.id] ?? 0;
                const lockedPro =
                  !hasProEntitlement && !FREE_DAILY_GAME_IDS.has(g.id);

                return (
                  <div key={g.id} className="app-card p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3.5">
                        <div
                          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm"
                          style={{ backgroundColor: g.accentHex }}
                        >
                          <Sparkles className="h-6 w-6" />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[16px] font-extrabold text-ink">
                              {g.title[locale]}
                            </span>
                            <span className="rounded-lg bg-surface px-2 py-0.5 text-[11px] font-extrabold text-accent">
                              Sv.{lv}
                            </span>
                            {best > 0 && (
                              <span className="clinical-metric text-[11px] font-bold text-optimal">
                                ★ {best}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[13px] font-medium leading-snug text-muted">
                            {g.tagline[locale]}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {g.mutatorBadges[locale].slice(0, 2).map((m, mIdx) => (
                              <span
                                key={mIdx}
                                className="rounded-md bg-surface px-2 py-0.5 text-[11px] font-bold text-muted"
                              >
                                {m}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        handleLaunchGame(g.id, Date.now() % 97 + idx)
                      }
                      className={`mt-3.5 flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-[14px] font-extrabold transition-all active:scale-[0.99] ${
                        lockedPro
                          ? 'bg-amber-500 text-white shadow-sm'
                          : 'bg-accentSoft text-accent hover:bg-accent hover:text-white'
                      }`}
                    >
                      {lockedPro ? (
                        <>
                          <Crown className="h-4 w-4" />
                          <span>
                            {isTr ? '3 Gün Ücretsiz Denemeyle Aç' : 'Unlock with 3-Day Free Trial'}
                          </span>
                        </>
                      ) : (
                        <>
                          <Play className="h-4 w-4 fill-current" />
                          <span>{isTr ? 'Oyna' : 'Play Now'}</span>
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
         * TAB 3: GELİŞİMİM (VISIBLE SCIENTIFIC PROGRESS & WEEKLY CHECK-IN)
         * =============================================================== */}
        {activeTab === 'RCI_CHART' && (
          <div className="space-y-4">
            <header className="flex items-center justify-between">
              <div>
                <h1 className="text-[23px] font-extrabold tracking-tight text-ink">
                  {t.protocol.rciView.title}
                </h1>
                <p className="mt-0.5 text-[13.5px] font-medium text-muted">
                  {t.protocol.rciView.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenLatestReport}
                className="shrink-0 rounded-xl border border-hairline bg-card px-3 py-2 text-xs font-extrabold text-accent shadow-sm"
              >
                {isTr ? 'Detaylı Karne' : 'Full Card'}
              </button>
            </header>

            {/* Quick KPI Summary Grid */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="app-card p-3.5 text-center">
                <div className="text-[11.5px] font-bold text-muted">
                  {isTr ? 'Odak Endeksi' : 'Focus Index'}
                </div>
                <div className="clinical-metric mt-1 text-[20px] font-extrabold text-accent">
                  {focusIndex1000}
                </div>
              </div>
              <div className="app-card p-3.5 text-center">
                <div className="text-[11.5px] font-bold text-muted">
                  {isTr ? 'Tepki Hızı' : 'Speed'}
                </div>
                <div className="clinical-metric mt-1 text-[20px] font-extrabold text-optimal">
                  {latestSession?.report.rawMedianRtMs ?? 284}ms
                </div>
              </div>
              <div className="app-card p-3.5 text-center">
                <div className="text-[11.5px] font-bold text-muted">
                  {isTr ? 'Oyun Sayısı' : 'Workouts'}
                </div>
                <div className="clinical-metric mt-1 text-[20px] font-extrabold text-ink">
                  {exerciseHistory.length}
                </div>
              </div>
            </div>

            {/* Trajectory Chart Card */}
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

                const yForScore = (sc: number) =>
                  padT + plotH - (Math.max(0, Math.min(100, sc)) / 100) * plotH;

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
                          {isTr ? `Hedef: ${Math.round(recoveryTarget)}` : `Goal: ${Math.round(recoveryTarget)}`}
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
            </div>

            {/* Recent Game Sessions */}
            {exerciseHistory.length > 0 && (
              <div className="app-card p-4">
                <div className="text-[13.5px] font-extrabold text-ink">
                  {isTr ? 'Son Antrenmanların' : 'Recent Brain Workouts'}
                </div>
                <div className="mt-2 divide-y divide-hairline text-[13.5px]">
                  {exerciseHistory.slice(0, 6).map((ex) => {
                    const meta = ARENA_GAMES.find((g) => g.id === ex.exerciseType);
                    const label = meta
                      ? meta.title[locale]
                      : ex.exerciseType;
                    return (
                      <div
                        key={ex.id}
                        className="flex items-center justify-between py-2.5"
                      >
                        <span className="font-bold text-ink">{label}</span>
                        <span className="clinical-metric font-extrabold text-optimal">
                          %{ex.primaryScorePercent}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={onStartWeeklyRetest}
              className="primary-cta flex w-full items-center justify-center gap-2 py-4 text-[15.5px] font-extrabold"
            >
              <Zap className="h-5 w-5" />
              <span>{t.protocol.rciView.triggerRetestBtn}</span>
              <ArrowRight className="h-5 w-5" />
            </button>
          </div>
        )}

        {/* =================================================================
         * TAB 4: PROFİL & AYARLAR (ACCOUNT, SUBSCRIPTION, SOCIAL SHIELD, PREFS)
         * =============================================================== */}
        {activeTab === 'SETTINGS' && (
          <div className="space-y-4">
            <header>
              <h1 className="text-[23px] font-extrabold tracking-tight text-ink">
                {isTr ? 'Profil, Üyelik ve Ayarlar' : 'Profile, Membership & Settings'}
              </h1>
            </header>

            {/* 1. Personal Focus Profile Card */}
            <section className="app-card space-y-3.5 p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-[18px] font-extrabold text-white shadow-sm">
                  {(nameInput.trim()[0] ?? 'A').toUpperCase()}
                </div>
                <div className="flex-1">
                  <label className="block text-xs font-bold text-muted">
                    {isTr ? 'Adın veya Rumuzun' : 'Your Display Name'}
                  </label>
                  <div className="mt-1 flex gap-2">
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
                      className="w-full rounded-xl border border-hairline bg-surface px-3 py-2 text-[14px] font-bold text-ink outline-none focus:border-accent"
                    />
                  </div>
                </div>
              </div>

              {/* Primary Focus Goal */}
              <div>
                <div className="text-xs font-bold text-muted">
                  {isTr ? 'Öncelikli Odak Hedefin' : 'Primary Focus Goal'}
                </div>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {(
                    [
                      {
                        key: 'STUDY_EXAM' as UserFocusGoalKey,
                        tr: '📚 Sınav & Ders Odağı',
                        en: '📚 Study & Exams',
                      },
                      {
                        key: 'WORK_PRODUCTIVITY' as UserFocusGoalKey,
                        tr: '💼 İş Verimliliği',
                        en: '💼 Deep Work',
                      },
                      {
                        key: 'REDUCE_SCROLLING' as UserFocusGoalKey,
                        tr: '📵 Ekran Azaltma',
                        en: '📵 Less Scrolling',
                      },
                      {
                        key: 'SHARP_MEMORY' as UserFocusGoalKey,
                        tr: '🧠 Güçlü Hafıza',
                        en: '🧠 Sharp Memory',
                      },
                    ] as const
                  ).map((goal) => {
                    const selected =
                      (profile.focusGoal ?? 'REDUCE_SCROLLING') === goal.key;
                    return (
                      <button
                        key={goal.key}
                        type="button"
                        onClick={() => {
                          if (onUpdateProfileFields) {
                            void onUpdateProfileFields({ focusGoal: goal.key });
                          }
                        }}
                        className={`rounded-xl border px-3 py-2.5 text-left text-xs font-extrabold ${
                          selected
                            ? 'border-accent bg-accentSoft text-accent'
                            : 'border-hairline bg-surface text-ink'
                        }`}
                      >
                        {goal[locale]}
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
                          if (onUpdateProfileFields) {
                            void onUpdateProfileFields({ ageBracket: ab });
                          }
                        }}
                        className={`clinical-metric rounded-xl border py-2 text-xs font-extrabold ${
                          profile.ageBracket === ab
                            ? 'border-accent bg-accent text-white'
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

            {/* 2. Membership & Subscription Management Card */}
            <section className="app-card space-y-3 p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Crown className="h-5 w-5 text-amber-500" />
                  <span className="text-[15px] font-extrabold text-ink">
                    {t.protocol.settings.subscriptionSection}
                  </span>
                </div>
                <span
                  className={`rounded-full px-3 py-0.5 text-xs font-extrabold ${
                    hasProEntitlement
                      ? 'bg-optimalSoft text-optimal'
                      : 'bg-amber-500/15 text-amber-600'
                  }`}
                >
                  {hasProEntitlement
                    ? isTr
                      ? 'Pro Aktif ✓'
                      : 'Pro Active ✓'
                    : isTr
                      ? 'Ücretsiz Mod'
                      : 'Basic Free'}
                </span>
              </div>

              <p className="text-[13px] font-medium text-muted">
                {t.protocol.settings.manageStoreSubHint}
              </p>

              {restoreFeedback && (
                <div className="rounded-xl bg-accentSoft p-3 text-xs font-extrabold text-accent">
                  {restoreFeedback}
                </div>
              )}

              <div className="grid grid-cols-1 gap-2">
                {!hasProEntitlement && onOpenPaywall && (
                  <button
                    type="button"
                    onClick={onOpenPaywall}
                    className="primary-cta py-3.5 text-[14px] font-extrabold"
                  >
                    {isTr
                      ? '3 Gün Ücretsiz Denemeyi Başlat (0 TL)'
                      : 'Start 3-Day Free Trial ($0.00)'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    void billingService.openStoreSubscriptionManagement();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-hairline bg-surface py-3 text-[13.5px] font-extrabold text-ink"
                >
                  <span>
                    {isTr
                      ? 'Aboneliği Yönet / İptal Et (Mağaza)'
                      : 'Manage or Cancel Subscription'}
                  </span>
                  <ExternalLink className="h-3.5 w-3.5 text-muted" />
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
              </div>
            </section>

            {/* 3. App Preferences (Sound, Notifications, Theme, Language) */}
            <section className="app-card space-y-4 p-4">
              {/* Sound Effects Toggle */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  {soundOn ? (
                    <Volume2 className="h-5 w-5 text-accent" />
                  ) : (
                    <VolumeX className="h-5 w-5 text-muted" />
                  )}
                  <span className="text-[14.5px] font-extrabold text-ink">
                    {isTr ? 'Oyun Ses Efektleri' : 'Game Sound Effects'}
                  </span>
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

              {/* Smart Social Media Notifications */}
              <div className="flex items-center justify-between border-t border-hairline pt-3.5">
                <div className="flex items-center gap-2.5">
                  <Bell className="h-5 w-5 text-accent" />
                  <div>
                    <div className="text-[14.5px] font-extrabold text-ink">
                      {isTr
                        ? 'Sosyal Medya Farkındalık Bildirimleri'
                        : 'Smart Social Mindfulness Nudges'}
                    </div>
                    <div className="text-xs font-medium text-muted">
                      {isTr
                        ? '09:30 · 13:15 · 17:45 · 22:30 nazik odak uyarıları'
                        : '09:30 · 13:15 · 17:45 · 22:30 gentle reminders'}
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

              {/* Theme & Language */}
              <div className="grid grid-cols-2 gap-2 border-t border-hairline pt-3.5">
                <button
                  type="button"
                  onClick={() => {
                    void setTheme(theme === 'light' ? 'dark' : 'light');
                  }}
                  className="rounded-xl border border-hairline bg-surface py-2.5 text-xs font-extrabold text-ink"
                >
                  {theme === 'light'
                    ? `☀️ ${t.protocol.settings.themeLight}`
                    : `🌙 ${t.protocol.settings.themeDark}`}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void setLocale(locale === 'tr' ? 'en' : 'tr');
                  }}
                  className="rounded-xl border border-hairline bg-surface py-2.5 text-xs font-extrabold text-ink"
                >
                  🌐 {locale === 'tr' ? 'Türkçe (TR)' : 'English (EN)'}
                </button>
              </div>
            </section>

            {/* 4. Science, Support & Legal */}
            <section className="app-card space-y-2 p-4">
              <button
                type="button"
                onClick={() => setMethodologyOpen(true)}
                className="flex w-full items-center justify-between rounded-xl bg-surface px-3.5 py-3 text-[13.5px] font-bold text-ink"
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
                className="flex w-full items-center justify-between rounded-xl bg-surface px-3.5 py-3 text-[13.5px] font-bold text-ink"
              >
                <span className="inline-flex items-center gap-2">
                  <HelpCircle className="h-4 w-4 text-accent" />
                  {isTr ? 'Destek ve İletişim' : 'Help & Support'}
                </span>
                <ExternalLink className="h-4 w-4 text-muted" />
              </button>

              <div className="grid grid-cols-2 gap-2 pt-1">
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
            </section>

            {/* 5. Atomic Local Data Reset */}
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
       * ROCK-SOLID PINNED BOTTOM NAVIGATION BAR (fixed inset-x-0 bottom-0)
       * Never scrolls off-screen!
       * ================================================================= */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-hairline bg-card/95 backdrop-blur-xl"
        style={{
          paddingBottom: 'max(10px, env(safe-area-inset-bottom))',
          paddingTop: '8px',
        }}
      >
        <div className="mx-auto grid max-w-lg grid-cols-4 gap-1 px-4">
          {(
            [
              {
                id: 'PROTOCOL' as const,
                label: isTr ? 'Bugün' : 'Today',
                Icon: CalendarCheck,
              },
              {
                id: 'EXERCISES' as const,
                label: isTr ? 'Oyunlar' : 'Games',
                Icon: Gamepad2,
              },
              {
                id: 'RCI_CHART' as const,
                label: isTr ? 'Gelişim' : 'Progress',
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
                className={`flex flex-col items-center justify-center gap-1 rounded-2xl py-2 text-[12px] font-extrabold transition-all ${
                  active ? 'bg-accentSoft text-accent' : 'text-muted hover:text-ink'
                }`}
              >
                <IconComp className="h-5 w-5" />
                <span>{tab.label}</span>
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
