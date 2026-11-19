import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Crown,
  Gem,
  Headphones,
  Laptop,
  Lock,
  Moon,
  Pause,
  Play,
  Shield,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Sunset,
  Volume2,
  VolumeX,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  triggerLightClinicalHaptic,
  triggerSelectionHaptic,
} from '../services/hapticsService';
import {
  playHitChime,
  playVictoryChord,
  startFocusSoundscape,
  stopFocusSoundscape,
  type SoundscapeId,
} from '../services/soundService';
import {
  cancelFocusBlockCompletionNotification,
  computeOpalDailyMetrics,
  formatCompactDuration,
  formatCountdownClock,
  formatLongDailyAverage,
  hydrateOpalStateFromNativePreferences,
  isScheduleActiveNow,
  loadOpalState,
  saveOpalState,
  scheduleFocusBlockCompletionNotification,
  syncRoutineStartNotification,
} from './opalStorage';
import {
  BASELINE_CALIBRATION_PRESETS,
  CRYSTAL_GEMS_CATALOG,
  DISTRACTING_APPS_CATALOG,
  FOCUS_DURATION_OPTIONS,
  SOUNDSCAPE_OPTIONS,
  type ActiveFocusBlockSession,
  type CrystalGemId,
  type CrystalGemMeta,
  type DistractingAppId,
  type DistractingAppMeta,
  type FocusDurationMinutes,
  type OpalPersistedState,
  type OpalScheduleRoutine,
  type ProtectionDifficulty,
  type ScheduleDaysMode,
  type ScheduleIconKey,
  type SchedulePresetId,
} from './opalTypes';

export interface OpalFocusHubProps {
  locale: 'tr' | 'en';
  hasProEntitlement: boolean;
  onOpenPaywall: () => void;
  onAwardFocusXp?: (xp: number) => void;
}

/* ============================================================================
 * Crisp Custom Vector Badges for the 8 Distracting Apps
 * ========================================================================== */

const DistractingAppBadgeSvg: React.FC<{
  app: DistractingAppMeta;
  size?: 'sm' | 'lg';
}> = ({ app, size = 'sm' }) => {
  const gradId = useId();
  const dim = size === 'lg' ? 'h-16 w-16 rounded-2xl' : 'h-9 w-9 rounded-xl';
  const svgDim = size === 'lg' ? 'h-9 w-9' : 'h-5 w-5';

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center shadow-sm ${dim}`}
      style={{
        background: `linear-gradient(135deg, ${app.accentFrom} 0%, ${app.accentTo} 100%)`,
      }}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className={svgDim}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="24" y2="24">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#E2E8F0" />
          </linearGradient>
        </defs>
        {app.id === 'INSTAGRAM' && (
          <>
            <rect
              x="3.5"
              y="3.5"
              width="17"
              height="17"
              rx="5"
              stroke={`url(#${gradId})`}
              strokeWidth="2"
            />
            <circle
              cx="12"
              cy="12"
              r="3.8"
              stroke={`url(#${gradId})`}
              strokeWidth="2"
            />
            <circle cx="17.2" cy="6.8" r="1.2" fill="#FFFFFF" />
          </>
        )}
        {app.id === 'TIKTOK' && (
          <path
            d="M14.5 4v9.2a3.3 3.3 0 1 1-2.6-3.22V7.4a5.9 5.9 0 1 0 5.1 5.84V8.8c1.05.78 2.3 1.2 3.5 1.2V7.4c-1.85 0-3.5-1.45-3.5-3.4h-2.5Z"
            fill="#FFFFFF"
          />
        )}
        {app.id === 'YOUTUBE_SHORTS' && (
          <>
            <path
              d="M15.6 3.7 8.2 8.1a3.2 3.2 0 0 0 .3 5.65l1.5.75-1.8 1.1a3.2 3.2 0 0 0 3.3 5.48l7.3-4.4a3.2 3.2 0 0 0-.3-5.65l-1.5-.75 1.8-1.1a3.2 3.2 0 0 0-3.2-5.48Z"
              stroke="#FFFFFF"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <polygon points="10.6,9.5 15.2,12 10.6,14.5" fill="#FFFFFF" />
          </>
        )}
        {app.id === 'X_TWITTER' && (
          <path
            d="M4.5 4.5h3.9l3.8 5.2 4.5-5.2h2.6l-5.8 6.7 6.3 8.3h-3.9l-4.2-5.6-4.9 5.6H4.2l6.2-7.1-5.9-7.9Z"
            fill="#FFFFFF"
          />
        )}
        {app.id === 'REELS_EXPLORE' && (
          <>
            <rect
              x="3.5"
              y="4"
              width="17"
              height="16"
              rx="4"
              stroke="#FFFFFF"
              strokeWidth="1.9"
            />
            <path d="M3.8 9h16.4" stroke="#FFFFFF" strokeWidth="1.8" />
            <path d="M8.5 4.2 10.5 9M14 4.2 16 9" stroke="#FFFFFF" strokeWidth="1.8" />
            <polygon points="10.5,11.6 15,14.2 10.5,16.8" fill="#FFFFFF" />
          </>
        )}
        {app.id === 'SNAPCHAT' && (
          <path
            d="M12 4.2c-2.9 0-4.8 2-4.8 4.9 0 .9.2 1.8.3 2.3-.5.2-1.2.4-1.7.6-.4.2-.4.7.1.9.9.4 1.8.8 2.2 1.5.4.8-.6 1.8-2.1 2.3-.4.1-.4.7.1.8 1.2.3 2.3.5 3.1 1.2.6.5 1.4.9 2.8.9s2.2-.4 2.8-.9c.8-.7 1.9-.9 3.1-1.2.5-.1.5-.7.1-.8-1.5-.5-2.5-1.5-2.1-2.3.4-.7 1.3-1.1 2.2-1.5.5-.2.5-.7.1-.9-.5-.2-1.2-.4-1.7-.6.1-.5.3-1.4.3-2.3 0-2.9-1.9-4.9-4.8-4.9Z"
            stroke="#FFFFFF"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
        )}
        {app.id === 'REDDIT' && (
          <>
            <circle cx="12" cy="13.5" r="6.2" stroke="#FFFFFF" strokeWidth="1.9" />
            <circle cx="9.7" cy="12.6" r="1.1" fill="#FFFFFF" />
            <circle cx="14.3" cy="12.6" r="1.1" fill="#FFFFFF" />
            <path
              d="M9.5 15.8c.7.7 1.6 1 2.5 1s1.8-.3 2.5-1"
              stroke="#FFFFFF"
              strokeWidth="1.7"
              strokeLinecap="round"
            />
            <path
              d="M12 7.3 13.4 4.2l3 .7"
              stroke="#FFFFFF"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="17.5" cy="5.2" r="1.2" fill="#FFFFFF" />
          </>
        )}
        {app.id === 'MOBILE_GAMES' && (
          <>
            <rect
              x="3"
              y="7"
              width="18"
              height="10.5"
              rx="4.5"
              stroke="#FFFFFF"
              strokeWidth="1.9"
            />
            <path
              d="M8.2 10.4v3.8M6.3 12.3h3.8"
              stroke="#FFFFFF"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
            <circle cx="15.2" cy="11.2" r="1.1" fill="#FFFFFF" />
            <circle cx="17.4" cy="13.2" r="1.1" fill="#FFFFFF" />
          </>
        )}
      </svg>
    </div>
  );
};

/* ============================================================================
 * Collectible Geometric SVG Crystal Renderer (8 Distinct Cuts)
 * ========================================================================== */

const CrystalGemSvg: React.FC<{
  gem: CrystalGemMeta;
  unlocked: boolean;
  size?: 'sm' | 'md' | 'xl';
}> = ({ gem, unlocked, size = 'md' }) => {
  const uid = useId();
  const bodyGradId = `gem-body-${uid}`;
  const facetGradId = `gem-facet-${uid}`;
  const sizeClass =
    size === 'xl'
      ? 'h-24 w-24'
      : size === 'sm'
        ? 'h-8 w-8'
        : 'h-12 w-12';

  const [stop0, stop1, stop2] = unlocked
    ? gem.gradientStops
    : ['#475569', '#1E293B', '#0F172A'];

  return (
    <div className={`relative inline-flex items-center justify-center ${sizeClass}`}>
      {unlocked && size !== 'sm' && (
        <div
          className="pointer-events-none absolute inset-1 rounded-full opacity-40 blur-md"
          style={{ backgroundColor: gem.glowHex }}
        />
      )}
      <svg
        viewBox="0 0 64 64"
        className={`relative z-10 h-full w-full ${unlocked ? '' : 'opacity-45 grayscale'}`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={bodyGradId} x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={stop0} />
            <stop offset="48%" stopColor={stop1} />
            <stop offset="100%" stopColor={stop2} />
          </linearGradient>
          <linearGradient id={facetGradId} x1="16" y1="8" x2="46" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity={unlocked ? '0.68' : '0.2'} />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {gem.id === 'QUARTZ_SPARK' && (
          <>
            <polygon points="32,5 50,17 50,45 32,59 14,45 14,17" fill={`url(#${bodyGradId})`} stroke="#E0F2FE" strokeOpacity="0.55" strokeWidth="1.4" />
            <polygon points="32,5 50,17 32,26 14,17" fill={`url(#${facetGradId})`} />
            <polygon points="32,26 50,17 42,46 32,59" fill="#0369A1" fillOpacity="0.28" />
            <line x1="32" y1="26" x2="32" y2="59" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1.1" />
          </>
        )}

        {gem.id === 'EMERALD_WILL' && (
          <>
            <polygon points="21,7 43,7 53,17 53,47 43,57 21,57 11,47 11,17" fill={`url(#${bodyGradId})`} stroke="#A7F3D0" strokeOpacity="0.55" strokeWidth="1.4" />
            <rect x="20" y="16" width="24" height="32" rx="2" fill={`url(#${facetGradId})`} stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1.1" />
            <line x1="11" y1="17" x2="20" y2="16" stroke="#FFFFFF" strokeOpacity="0.35" />
            <line x1="53" y1="17" x2="44" y2="16" stroke="#FFFFFF" strokeOpacity="0.35" />
            <line x1="11" y1="47" x2="20" y2="48" stroke="#FFFFFF" strokeOpacity="0.35" />
            <line x1="53" y1="47" x2="44" y2="48" stroke="#FFFFFF" strokeOpacity="0.35" />
          </>
        )}

        {gem.id === 'SAPPHIRE_DEPTH' && (
          <>
            <polygon points="32,4 54,32 32,60 10,32" fill={`url(#${bodyGradId})`} stroke="#BAE6FD" strokeOpacity="0.6" strokeWidth="1.4" />
            <polygon points="32,4 45,32 32,26 19,32" fill={`url(#${facetGradId})`} />
            <polygon points="19,32 32,26 45,32 32,60" fill="#1E3A8A" fillOpacity="0.3" />
            <line x1="10" y1="32" x2="54" y2="32" stroke="#FFFFFF" strokeOpacity="0.4" strokeWidth="1" />
          </>
        )}

        {gem.id === 'AMETHYST_BALANCE' && (
          <>
            <polygon points="32,7 56,49 32,57 8,49" fill={`url(#${bodyGradId})`} stroke="#E9D5FF" strokeOpacity="0.6" strokeWidth="1.4" />
            <polygon points="32,16 46,44 18,44" fill={`url(#${facetGradId})`} stroke="#FFFFFF" strokeOpacity="0.4" strokeWidth="1.1" />
            <line x1="32" y1="7" x2="32" y2="16" stroke="#FFFFFF" strokeOpacity="0.45" />
          </>
        )}

        {gem.id === 'OBSIDIAN_SHIELD' && (
          <>
            <polygon points="18,8 46,8 55,22 48,54 32,60 16,54 9,22" fill={`url(#${bodyGradId})`} stroke={unlocked ? '#22D3EE' : '#64748B'} strokeOpacity="0.75" strokeWidth="1.6" />
            <polygon points="22,14 42,14 47,26 32,48 17,26" fill={`url(#${facetGradId})`} />
            <circle cx="38" cy="21" r="2.2" fill={unlocked ? '#38BDF8' : '#94A3B8'} />
          </>
        )}

        {gem.id === 'RUBY_AGILITY' && (
          <>
            <polygon points="32,4 48,20 52,32 48,44 32,60 16,44 12,32 16,20" fill={`url(#${bodyGradId})`} stroke="#FECDD3" strokeOpacity="0.6" strokeWidth="1.4" />
            <polygon points="32,12 43,32 32,52 21,32" fill={`url(#${facetGradId})`} stroke="#FFFFFF" strokeOpacity="0.42" strokeWidth="1.1" />
          </>
        )}

        {gem.id === 'POLARIS_STAR' && (
          <>
            <polygon points="32,4 39,21 58,24 43,36 48,55 32,45 16,55 21,36 6,24 25,21" fill={`url(#${bodyGradId})`} stroke="#FEF08A" strokeOpacity="0.65" strokeWidth="1.3" />
            <polygon points="32,14 37,26 49,28 39,35 42,47 32,40 22,47 25,35 15,28 27,26" fill={`url(#${facetGradId})`} />
          </>
        )}

        {gem.id === 'DIAMOND_MIND' && (
          <>
            <polygon points="18,10 46,10 58,24 32,58 6,24" fill={`url(#${bodyGradId})`} stroke="#FFFFFF" strokeOpacity="0.8" strokeWidth="1.5" />
            <polygon points="18,10 46,10 40,24 24,24" fill={`url(#${facetGradId})`} />
            <line x1="6" y1="24" x2="58" y2="24" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="1.2" />
            <line x1="24" y1="24" x2="32" y2="58" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1.1" />
            <line x1="40" y1="24" x2="32" y2="58" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1.1" />
          </>
        )}
      </svg>
    </div>
  );
};

/* ============================================================================
 * Schedule Icon Helper
 * ========================================================================== */

const RoutineIconBadge: React.FC<{ iconKey: ScheduleIconKey; enabled: boolean }> = ({
  iconKey,
  enabled,
}) => {
  const baseClass = enabled
    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-400/30'
    : 'bg-slate-800/80 text-slate-400 border-slate-700/70';

  return (
    <div
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border ${baseClass}`}
    >
      {iconKey === 'SUN' && <Sun className="h-5 w-5" />}
      {iconKey === 'LAPTOP' && <Laptop className="h-5 w-5" />}
      {iconKey === 'SUNSET' && <Sunset className="h-5 w-5" />}
      {iconKey === 'MOON' && <Moon className="h-5 w-5" />}
    </div>
  );
};

/* ============================================================================
 * Mindful Intercept Modal ("Uygulama Engellendi / Kalkan Duvarı")
 * ========================================================================== */

interface MindfulInterceptModalProps {
  isOpen: boolean;
  locale: 'tr' | 'en';
  shieldedApps: DistractingAppId[];
  initialAppId: DistractingAppId;
  isDeepLockActive: boolean;
  hasActiveBlock: boolean;
  urgesResistedToday: number;
  onClose: () => void;
  onDefeatUrge: () => void;
  onGrantFiveMinPause: () => void;
  onEndBlockEarly: () => void;
}

const MindfulInterceptModal: React.FC<MindfulInterceptModalProps> = ({
  isOpen,
  locale,
  shieldedApps,
  initialAppId,
  isDeepLockActive,
  hasActiveBlock,
  urgesResistedToday,
  onClose,
  onDefeatUrge,
  onGrantFiveMinPause,
  onEndBlockEarly,
}) => {
  const isTr = locale === 'tr';
  const [targetAppId, setTargetAppId] = useState<DistractingAppId>(initialAppId);
  const [breathCountdown, setBreathCountdown] = useState<number | null>(null);
  const [snoozeUnlocked, setSnoozeUnlocked] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTargetAppId(initialAppId);
      setBreathCountdown(null);
      setSnoozeUnlocked(false);
    }
  }, [isOpen, initialAppId]);

  useEffect(() => {
    if (!isOpen || breathCountdown === null) return undefined;
    if (breathCountdown <= 0) {
      setSnoozeUnlocked(true);
      setBreathCountdown(null);
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setBreathCountdown((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [isOpen, breathCountdown]);

  if (!isOpen) return null;

  const targetApp =
    DISTRACTING_APPS_CATALOG.find((a) => a.id === targetAppId) ??
    DISTRACTING_APPS_CATALOG[0];
  const appName = isTr ? targetApp.nameTr : targetApp.nameEn;

  const selectableApps = DISTRACTING_APPS_CATALOG.filter((a) =>
    shieldedApps.includes(a.id)
  );
  const pillsList =
    selectableApps.length > 0 ? selectableApps : DISTRACTING_APPS_CATALOG.slice(0, 4);

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex flex-col justify-between overflow-y-auto bg-[#04070F]/95 px-5 py-6 text-white backdrop-blur-2xl"
    >
      {/* Ambient Radial Aura */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute left-1/2 top-1/4 h-72 w-72 -translate-x-1/2 rounded-full bg-emerald-500/15 blur-3xl" />
        <div className="absolute bottom-1/4 left-1/2 h-64 w-64 -translate-x-1/2 rounded-full bg-cyan-500/10 blur-3xl" />
      </div>

      {/* Top Bar + App Switcher Pills */}
      <div className="relative z-10 mx-auto w-full max-w-md">
        <div className="flex items-center justify-between">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{isTr ? 'Atentia Kalkan Duvarı' : 'Atentia Shield Wall'}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isTr ? 'Kapat' : 'Close'}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-slate-300 transition hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            {isTr ? 'Hangi uygulama dürtüsü geldi?' : 'Which app triggered the urge?'}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {pillsList.map((item) => {
              const active = item.id === targetApp.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    void triggerSelectionHaptic();
                    setTargetAppId(item.id);
                  }}
                  className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                    active
                      ? 'bg-white text-slate-950 shadow-sm'
                      : 'border border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {isTr ? item.nameTr : item.nameEn}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Centerpiece Blurred/Shielded App Emblem */}
      <div className="relative z-10 mx-auto my-6 flex max-w-md flex-col items-center text-center">
        <div className="relative flex h-32 w-32 items-center justify-center">
          <div className="absolute inset-0 rounded-3xl border border-cyan-400/25 bg-gradient-to-br from-slate-900/90 to-slate-950/90 shadow-2xl" />
          {/* Blurred underlying app icon */}
          <div className="scale-110 opacity-60 blur-[5px]">
            <DistractingAppBadgeSvg app={targetApp} size="lg" />
          </div>
          {/* Crisp frosted shield lock overlay */}
          <div className="absolute inset-2 flex flex-col items-center justify-center rounded-2xl border border-white/20 bg-slate-950/60 backdrop-blur-md">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400 to-emerald-400 text-slate-950 shadow-lg">
              <Shield className="h-6 w-6 stroke-[2.4]" />
            </div>
            <span className="mt-1.5 text-[10px] font-extrabold uppercase tracking-widest text-cyan-200">
              {isDeepLockActive
                ? isTr
                  ? 'DERİN KİLİT'
                  : 'DEEP LOCK'
                : isTr
                  ? 'KORUMADA'
                  : 'SHIELDED'}
            </span>
          </div>
        </div>

        <h2 className="mt-6 text-[23px] font-extrabold leading-tight tracking-tight text-white">
          {isTr
            ? `${appName} Atentia Kalkanı Altında`
            : `${appName} is Shielded by Atentia`}
        </h2>

        <p className="mt-3 max-w-xs text-[14.5px] font-medium leading-relaxed text-slate-300">
          {isTr
            ? 'Bu kuralı dün kendi hedeflerin için sen koydun. Geçmişteki sen haklıydı.'
            : 'You set this rule for your goals. Past you was right.'}
        </p>

        {/* Micro Telemetry Pill */}
        <div className="mt-5 inline-flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-xs font-bold text-slate-200">
          <span className="flex items-center gap-1.5 text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            {isTr
              ? `Bugün ${urgesResistedToday} dürtü savuşturuldu`
              : `${urgesResistedToday} urges deflected today`}
          </span>
          <span className="text-slate-600">•</span>
          <span className="text-cyan-300">+15 {isTr ? 'dk kazanım' : 'min saved'}</span>
        </div>
      </div>

      {/* Action Stack */}
      <div className="relative z-10 mx-auto w-full max-w-md space-y-3 pb-2">
        <button
          type="button"
          onClick={onDefeatUrge}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-400 px-5 py-4 text-[15px] font-extrabold text-slate-950 shadow-[0_12px_30px_-8px_rgba(16,185,129,0.65)] transition active:scale-[0.985]"
        >
          <ShieldCheck className="h-5 w-5 stroke-[2.5]" />
          <span>
            {isTr
              ? 'Dürtüyü Yendim — Odakta Kal (+40 XP & 💎)'
              : 'Urge Defeated — Stay Focused (+40 XP & 💎)'}
          </span>
        </button>

        {isDeepLockActive ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-amber-400/25 bg-amber-500/10 px-4 py-3.5 text-center text-[12.5px] font-bold text-amber-200">
            <Lock className="h-4 w-4 shrink-0 text-amber-300" />
            <span>
              {isTr
                ? 'Derin Kilit Modu Aktif — Süre bitene kadar mola seçeneği tamamen kilitli.'
                : 'Deep Focus Lock Active — Snooze is completely disabled until timer ends.'}
            </span>
          </div>
        ) : snoozeUnlocked ? (
          <div className="space-y-2 rounded-2xl border border-white/15 bg-white/[0.05] p-3">
            <p className="text-center text-xs font-bold text-slate-300">
              {isTr
                ? '10 saniyelik bilinçli nefes tamamlandı.'
                : '10-second mindful breath complete.'}
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={onGrantFiveMinPause}
                className="w-full rounded-xl border border-white/15 bg-white/10 py-2.5 text-xs font-extrabold text-slate-200 transition hover:bg-white/15"
              >
                {isTr ? '5 Dakika Bilinçli Mola Ver' : 'Take 5-Min Mindful Pause'}
              </button>
              {hasActiveBlock && (
                <button
                  type="button"
                  onClick={onEndBlockEarly}
                  className="w-full rounded-xl border border-rose-400/25 bg-rose-500/10 py-2.5 text-xs font-extrabold text-rose-300 transition hover:bg-rose-500/20"
                >
                  {isTr ? 'Odak Bloğunu Sonlandır' : 'End Focus Block Early'}
                </button>
              )}
            </div>
          </div>
        ) : breathCountdown !== null ? (
          <div className="flex items-center justify-between rounded-2xl border border-cyan-400/30 bg-cyan-500/10 px-4 py-3.5">
            <div className="flex items-center gap-2.5">
              <Wind className="h-5 w-5 animate-pulse text-cyan-300" />
              <div className="text-left">
                <p className="text-xs font-extrabold text-cyan-100">
                  {isTr
                    ? 'Yavaşça derin nefes al ve ver...'
                    : 'Inhale slowly and exhale...'}
                </p>
                <p className="text-[11px] font-medium text-cyan-200/80">
                  {isTr
                    ? 'Gerçekten açmak istiyor musun?'
                    : 'Do you truly want to break focus?'}
                </p>
              </div>
            </div>
            <span className="clinical-metric rounded-xl bg-slate-950/70 px-3 py-1.5 text-sm font-extrabold text-cyan-300">
              {breathCountdown}s
            </span>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              void triggerSelectionHaptic();
              setBreathCountdown(10);
            }}
            className="w-full rounded-2xl border border-white/10 bg-white/[0.03] py-3 text-xs font-bold text-slate-400 transition hover:bg-white/[0.07] hover:text-slate-200"
          >
            {isTr
              ? '5 dk Mola İste (10 sn Bilinçli Nefes Beklemesi)'
              : 'Request 5-Min Pause (10s Mindful Breath Wait)'}
          </button>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * Collectible Focus Crystals Vault Modal ("GemVaultModal")
 * ========================================================================== */

interface GemVaultModalProps {
  isOpen: boolean;
  locale: 'tr' | 'en';
  totalMilestones: number;
  urgesResistedTotal: number;
  completedBlocksCount: number;
  equippedGemId: CrystalGemId;
  onEquipGem: (gemId: CrystalGemId) => void;
  onClose: () => void;
}

const GemVaultModal: React.FC<GemVaultModalProps> = ({
  isOpen,
  locale,
  totalMilestones,
  urgesResistedTotal,
  completedBlocksCount,
  equippedGemId,
  onEquipGem,
  onClose,
}) => {
  const isTr = locale === 'tr';
  const [inspectedGemId, setInspectedGemId] = useState<CrystalGemId>(equippedGemId);

  useEffect(() => {
    if (isOpen) {
      setInspectedGemId(equippedGemId);
    }
  }, [isOpen, equippedGemId]);

  if (!isOpen) return null;

  const inspectedGem =
    CRYSTAL_GEMS_CATALOG.find((g) => g.id === inspectedGemId) ??
    CRYSTAL_GEMS_CATALOG[0];
  const inspectedUnlocked = totalMilestones >= inspectedGem.requiredMilestones;
  const unlockedCount = CRYSTAL_GEMS_CATALOG.filter(
    (g) => totalMilestones >= g.requiredMilestones
  ).length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#04070F]/90 p-0 text-white backdrop-blur-xl sm:items-center sm:p-5"
    >
      <div className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-white/15 bg-gradient-to-b from-[#090F1E] via-[#0D162B] to-[#070B14] shadow-2xl sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300">
              <Gem className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-[16px] font-extrabold text-white">
                {isTr ? 'Odak Kristalleri Kasası' : 'Focus Crystal Vault'}
              </h2>
              <p className="text-[11.5px] font-semibold text-slate-400">
                {isTr
                  ? `${unlockedCount} / ${CRYSTAL_GEMS_CATALOG.length} Koleksiyon Kristali Açıldı`
                  : `${unlockedCount} / ${CRYSTAL_GEMS_CATALOG.length} Collectible Crystals Unlocked`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isTr ? 'Kapat' : 'Close'}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-slate-300 hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className=" space-y-5 overflow-y-auto p-5">
          {/* Featured Crystal Pedestal */}
          <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-slate-900/90 via-[#0B1325] to-slate-950 p-5 text-center">
            <div className="mx-auto flex justify-center">
              <CrystalGemSvg
                gem={inspectedGem}
                unlocked={inspectedUnlocked}
                size="xl"
              />
            </div>
            <span className="mt-2 inline-block rounded-full border border-white/10 bg-white/5 px-3 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wider text-cyan-300">
              {isTr ? inspectedGem.tierLabelTr : inspectedGem.tierLabelEn}
            </span>
            <h3 className="mt-1.5 text-[19px] font-extrabold text-white">
              {isTr ? inspectedGem.nameTr : inspectedGem.nameEn}
            </h3>
            <p className="mx-auto mt-1.5 max-w-sm text-[12.5px] font-medium leading-relaxed text-slate-300">
              {isTr ? inspectedGem.loreTr : inspectedGem.loreEn}
            </p>

            <div className="mt-4 flex items-center justify-center gap-2">
              {inspectedUnlocked ? (
                equippedGemId === inspectedGem.id ? (
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-4 py-2 text-xs font-extrabold text-emerald-300">
                    <Check className="h-4 w-4" />
                    {isTr ? 'Aktif Vitrin Kristali' : 'Equipped Showcase Crystal'}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      void triggerSelectionHaptic();
                      playHitChime(3);
                      onEquipGem(inspectedGem.id);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-extrabold text-slate-950 transition active:scale-95"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {isTr ? 'Vitrin Kristali Yap' : 'Equip as Showcase Crystal'}
                  </button>
                )
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-bold text-slate-300">
                  <Lock className="h-3.5 w-3.5 text-slate-400" />
                  {isTr
                    ? `Açmak için ${Math.max(1, inspectedGem.requiredMilestones - totalMilestones)} odak adımı kaldı`
                    : `${Math.max(1, inspectedGem.requiredMilestones - totalMilestones)} more focus milestones to unlock`}
                </span>
              )}
            </div>
          </div>

          {/* Milestone Breakdown Pill */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
              <p className="text-[11px] font-bold text-slate-400">
                {isTr ? 'Savuşturulan Dürtü' : 'Urges Resisted'}
              </p>
              <p className="clinical-metric mt-0.5 text-[18px] font-extrabold text-emerald-300">
                {urgesResistedTotal}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
              <p className="text-[11px] font-bold text-slate-400">
                {isTr ? 'Tamamlanan Odak Bloğu' : 'Focus Blocks Done'}
              </p>
              <p className="clinical-metric mt-0.5 text-[18px] font-extrabold text-cyan-300">
                {completedBlocksCount}
              </p>
            </div>
          </div>

          {/* 8 Crystal Grid */}
          <div className="grid grid-cols-2 gap-2.5">
            {CRYSTAL_GEMS_CATALOG.map((gem) => {
              const unlocked = totalMilestones >= gem.requiredMilestones;
              const progressPct = Math.min(
                100,
                Math.round((totalMilestones / gem.requiredMilestones) * 100)
              );
              const selected = gem.id === inspectedGem.id;

              return (
                <button
                  key={gem.id}
                  type="button"
                  onClick={() => {
                    void triggerSelectionHaptic();
                    setInspectedGemId(gem.id);
                  }}
                  className={`flex flex-col items-start rounded-2xl border p-3.5 text-left transition ${
                    selected
                      ? 'border-cyan-400/60 bg-cyan-500/10'
                      : unlocked
                        ? 'border-white/12 bg-white/[0.04] hover:bg-white/[0.07]'
                        : 'border-white/8 bg-white/[0.02] hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <CrystalGemSvg gem={gem} unlocked={unlocked} size="md" />
                    {unlocked ? (
                      <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-extrabold text-emerald-300">
                        {equippedGemId === gem.id
                          ? isTr
                            ? 'AKTİF'
                            : 'ACTIVE'
                          : isTr
                            ? 'AÇIK'
                            : 'OWNED'}
                      </span>
                    ) : (
                      <Lock className="h-3.5 w-3.5 text-slate-500" />
                    )}
                  </div>

                  <p className="mt-2.5 text-[13.5px] font-extrabold text-white">
                    {isTr ? gem.nameTr : gem.nameEn}
                  </p>
                  <p className="mt-0.5 text-[11px] font-semibold text-slate-400">
                    {Math.min(totalMilestones, gem.requiredMilestones)} /{' '}
                    {gem.requiredMilestones}{' '}
                    {isTr ? 'Odak Adımı' : 'Milestones'}
                  </p>

                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all ${
                        unlocked
                          ? 'bg-gradient-to-r from-cyan-400 to-emerald-400'
                          : 'bg-slate-500'
                      }`}
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * Main Export: OpalFocusHub
 * ========================================================================== */

export const OpalFocusHub: React.FC<OpalFocusHubProps> = ({
  locale,
  hasProEntitlement,
  onOpenPaywall,
  onAwardFocusXp,
}) => {
  const isTr = locale === 'tr';
  const ringGradId = useId();
  const ringGlowId = useId();

  const [state, setState] = useState<OpalPersistedState>(() => loadOpalState());
  const [nowEpochMs, setNowEpochMs] = useState<number>(() => Date.now());
  const [calibrateOpen, setCalibrateOpen] = useState(false);
  const [interceptOpen, setInterceptOpen] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [editingScheduleId, setEditingScheduleId] =
    useState<SchedulePresetId | null>(null);
  const [ambientPreviewPlaying, setAmbientPreviewPlaying] = useState(false);
  const [rewardBanner, setRewardBanner] = useState<string | null>(null);

  const ambientPreviewRef = useRef(false);
  ambientPreviewRef.current = ambientPreviewPlaying;
  const activeSessionRef = useRef<ActiveFocusBlockSession | null>(
    state.activeSession
  );
  activeSessionRef.current = state.activeSession;

  const commitState = useCallback(
    (updater: (prev: OpalPersistedState) => OpalPersistedState) => {
      setState((prev) => {
        const next = updater(prev);
        saveOpalState(next);
        return next;
      });
    },
    []
  );

  // Hydrate from native Capacitor Preferences on mount if running on iOS/Android
  useEffect(() => {
    let mounted = true;
    void (async () => {
      const hydrated = await hydrateOpalStateFromNativePreferences();
      if (mounted && hydrated) {
        setState(hydrated);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Stop standalone preview audio on unmount if no active session owns it
  useEffect(() => {
    return () => {
      if (ambientPreviewRef.current && !activeSessionRef.current) {
        stopFocusSoundscape();
      }
    };
  }, []);

  // Auto-dismiss celebration banner
  useEffect(() => {
    if (!rewardBanner) return undefined;
    const id = window.setTimeout(() => setRewardBanner(null), 4200);
    return () => window.clearTimeout(id);
  }, [rewardBanner]);

  // 1-second heartbeat for active focus session, pause resume, and schedule badges
  useEffect(() => {
    const interval = window.setInterval(() => {
      const tickNow = Date.now();
      setNowEpochMs(tickNow);

      setState((prev) => {
        if (!prev.activeSession) return prev;

        // Resume soundscape automatically if 5-min pause expired
        if (
          prev.activeSession.pausedUntilEpochMs &&
          prev.activeSession.pausedUntilEpochMs <= tickNow
        ) {
          if (prev.activeSession.soundscapeId !== 'OFF') {
            startFocusSoundscape(prev.activeSession.soundscapeId);
          }
          const resumed: OpalPersistedState = {
            ...prev,
            activeSession: {
              ...prev.activeSession,
              pausedUntilEpochMs: null,
            },
          };
          saveOpalState(resumed);
          return resumed;
        }

        // Check natural completion of active Focus Shield block
        if (prev.activeSession.endsAtEpochMs <= tickNow) {
          const completedMin = prev.activeSession.durationMinutes;
          const xpEarned = Math.max(50, completedMin * 2);
          stopFocusSoundscape();
          playVictoryChord();
          void triggerLightClinicalHaptic();
          onAwardFocusXp?.(xpEarned);

          const prevMilestones =
            prev.urgesResistedTotal + prev.completedBlocksCount;
          const nextMilestones = prevMilestones + 1;
          const newlyUnlockedGem = CRYSTAL_GEMS_CATALOG.find(
            (g) =>
              g.requiredMilestones > prevMilestones &&
              g.requiredMilestones <= nextMilestones
          );

          setRewardBanner(
            newlyUnlockedGem
              ? isTr
                ? `Odak Bloğu Tamamlandı! +${xpEarned} XP ve yeni kristal açıldı: ${newlyUnlockedGem.nameTr} 💎`
                : `Focus Block Complete! +${xpEarned} XP & new crystal unlocked: ${newlyUnlockedGem.nameEn} 💎`
              : isTr
                ? `${completedMin} dk Odak Kalkanı Tamamlandı! +${xpEarned} XP kazanıldı 🎯`
                : `${completedMin}m Focus Shield Complete! +${xpEarned} XP earned 🎯`
          );

          const finished: OpalPersistedState = {
            ...prev,
            reclaimedMinutesToday: prev.reclaimedMinutesToday + completedMin,
            totalReclaimedMinutes: prev.totalReclaimedMinutes + completedMin,
            completedBlocksToday: prev.completedBlocksToday + 1,
            completedBlocksCount: prev.completedBlocksCount + 1,
            equippedGemId: newlyUnlockedGem
              ? newlyUnlockedGem.id
              : prev.equippedGemId,
            activeSession: null,
          };
          saveOpalState(finished);
          return finished;
        }

        return prev;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [isTr, onAwardFocusXp]);

  const metrics = useMemo(() => computeOpalDailyMetrics(state), [state]);

  const equippedGem = useMemo(
    () =>
      CRYSTAL_GEMS_CATALOG.find((g) => g.id === state.equippedGemId) ??
      CRYSTAL_GEMS_CATALOG[0],
    [state.equippedGemId]
  );

  const activeSession = state.activeSession;
  const isSessionPaused = Boolean(
    activeSession?.pausedUntilEpochMs &&
      activeSession.pausedUntilEpochMs > nowEpochMs
  );
  const remainingBlockSec = activeSession
    ? Math.max(0, Math.ceil((activeSession.endsAtEpochMs - nowEpochMs) / 1000))
    : 0;
  const pauseRemainingSec =
    activeSession?.pausedUntilEpochMs &&
    activeSession.pausedUntilEpochMs > nowEpochMs
      ? Math.max(
          0,
          Math.ceil((activeSession.pausedUntilEpochMs - nowEpochMs) / 1000)
        )
      : 0;

  // Toggle app chip in Shield Selector
  const handleToggleApp = (appId: DistractingAppId) => {
    void triggerSelectionHaptic();
    commitState((prev) => {
      const exists = prev.selectedApps.includes(appId);
      if (exists && prev.selectedApps.length <= 1) {
        return prev;
      }
      const nextApps = exists
        ? prev.selectedApps.filter((id) => id !== appId)
        : [...prev.selectedApps, appId];
      return { ...prev, selectedApps: nextApps };
    });
  };

  // Select protection difficulty (Deep Lock gated on Pro when !hasProEntitlement)
  const handleSelectDifficulty = (diff: ProtectionDifficulty) => {
    void triggerSelectionHaptic();
    if (diff === 'DEEP_LOCK' && !hasProEntitlement) {
      onOpenPaywall();
      return;
    }
    commitState((prev) => ({ ...prev, selectedDifficulty: diff }));
  };

  // Select soundscape option
  const handleSelectSoundscape = (scOptionId: SoundscapeId, proOnly: boolean) => {
    void triggerSelectionHaptic();
    if (proOnly && !hasProEntitlement) {
      onOpenPaywall();
      return;
    }

    commitState((prev) => {
      if (prev.activeSession) {
        if (scOptionId === 'OFF') {
          stopFocusSoundscape();
        } else if (!isSessionPaused) {
          startFocusSoundscape(scOptionId);
        }
        return {
          ...prev,
          selectedSoundscape: scOptionId,
          activeSession: {
            ...prev.activeSession,
            soundscapeId: scOptionId,
          },
        };
      }

      if (scOptionId === 'OFF') {
        stopFocusSoundscape();
        setAmbientPreviewPlaying(false);
      } else if (ambientPreviewPlaying) {
        startFocusSoundscape(scOptionId);
      }

      return { ...prev, selectedSoundscape: scOptionId };
    });
  };

  // Toggle standalone live ambient preview when no timer is active
  const handleToggleAmbientPreview = () => {
    void triggerSelectionHaptic();
    if (ambientPreviewPlaying) {
      stopFocusSoundscape();
      setAmbientPreviewPlaying(false);
      return;
    }
    const targetSound: SoundscapeId =
      state.selectedSoundscape === 'OFF'
        ? 'BROWN_NOISE'
        : state.selectedSoundscape;
    startFocusSoundscape(targetSound);
    setAmbientPreviewPlaying(true);
    if (state.selectedSoundscape === 'OFF') {
      commitState((prev) => ({ ...prev, selectedSoundscape: 'BROWN_NOISE' }));
    }
  };

  // Start Focus Shield Block
  const handleStartFocusBlock = () => {
    void triggerLightClinicalHaptic();
    playHitChime(2);
    const startMs = Date.now();
    const endMs = startMs + state.selectedDuration * 60 * 1000;
    const newSession: ActiveFocusBlockSession = {
      sessionId: `shield-${startMs.toString(36)}`,
      startedAtEpochMs: startMs,
      endsAtEpochMs: endMs,
      pausedUntilEpochMs: null,
      durationMinutes: state.selectedDuration,
      difficulty: state.selectedDifficulty,
      shieldedApps: [...state.selectedApps],
      soundscapeId: state.selectedSoundscape,
    };

    setAmbientPreviewPlaying(false);
    if (state.selectedSoundscape !== 'OFF') {
      startFocusSoundscape(state.selectedSoundscape);
    } else {
      stopFocusSoundscape();
    }

    void scheduleFocusBlockCompletionNotification(
      state.selectedDuration,
      locale
    );

    commitState((prev) => ({
      ...prev,
      activeSession: newSession,
    }));
    setNowEpochMs(startMs);
  };

  // Defeat Urge inside MindfulInterceptModal (+40 XP, +15m reclaimed, +1 urge resisted)
  const handleDefeatUrge = () => {
    void triggerLightClinicalHaptic();
    playVictoryChord();
    onAwardFocusXp?.(40);

    const prevMilestones =
      state.urgesResistedTotal + state.completedBlocksCount;
    const nextMilestones = prevMilestones + 1;
    const newlyUnlockedGem = CRYSTAL_GEMS_CATALOG.find(
      (g) =>
        g.requiredMilestones > prevMilestones &&
        g.requiredMilestones <= nextMilestones
    );

    commitState((prev) => ({
      ...prev,
      urgesResistedToday: prev.urgesResistedToday + 1,
      urgesResistedTotal: prev.urgesResistedTotal + 1,
      reclaimedMinutesToday: prev.reclaimedMinutesToday + 15,
      totalReclaimedMinutes: prev.totalReclaimedMinutes + 15,
      equippedGemId: newlyUnlockedGem
        ? newlyUnlockedGem.id
        : prev.equippedGemId,
    }));

    setInterceptOpen(false);
    setRewardBanner(
      newlyUnlockedGem
        ? isTr
          ? `Dürtü Savuşturuldu! +40 XP, +15 dk kazanım ve yeni kristal: ${newlyUnlockedGem.nameTr} 💎`
          : `Urge Defeated! +40 XP, +15m reclaimed & new crystal: ${newlyUnlockedGem.nameEn} 💎`
        : isTr
          ? 'Harika İrade! +40 XP & +15 dk odak süresi geri kazanıldı 💎'
          : 'Strong Willpower! +40 XP & +15m focus time reclaimed 💎'
    );
  };

  // Grant 5-minute pause after 10s mindful breath
  const handleGrantFiveMinPause = () => {
    void triggerSelectionHaptic();
    stopFocusSoundscape();
    if (activeSession) {
      const pauseEnd = Date.now() + 5 * 60 * 1000;
      commitState((prev) =>
        prev.activeSession
          ? {
              ...prev,
              activeSession: {
                ...prev.activeSession,
                pausedUntilEpochMs: pauseEnd,
                endsAtEpochMs: prev.activeSession.endsAtEpochMs + 5 * 60 * 1000,
              },
            }
          : prev
      );
    }
    setInterceptOpen(false);
  };

  // Resume early from 5-min pause
  const handleResumeFromPause = () => {
    void triggerSelectionHaptic();
    if (activeSession && activeSession.soundscapeId !== 'OFF') {
      startFocusSoundscape(activeSession.soundscapeId);
    }
    commitState((prev) =>
      prev.activeSession
        ? {
            ...prev,
            activeSession: {
              ...prev.activeSession,
              pausedUntilEpochMs: null,
            },
          }
        : prev
    );
  };

  // End active block early (only available in Normal Shield after 10s breath)
  const handleEndBlockEarly = () => {
    void triggerSelectionHaptic();
    stopFocusSoundscape();
    void cancelFocusBlockCompletionNotification();
    commitState((prev) => ({
      ...prev,
      activeSession: null,
    }));
    setInterceptOpen(false);
  };

  // Update schedule routine
  const handleUpdateRoutine = (
    routineId: SchedulePresetId,
    patch: Partial<OpalScheduleRoutine>
  ) => {
    void triggerSelectionHaptic();
    if (patch.difficulty === 'DEEP_LOCK' && !hasProEntitlement) {
      onOpenPaywall();
      return;
    }

    commitState((prev) => {
      const nextSchedules = prev.schedules.map((item) => {
        if (item.id !== routineId) return item;
        const updated = { ...item, ...patch };
        void syncRoutineStartNotification(updated, locale);
        return updated;
      });
      return { ...prev, schedules: nextSchedules };
    });
  };

  // Circular SVG Ring Geometry
  const ringRadius = 68;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset =
    ringCircumference * (1 - Math.min(1, Math.max(0.08, metrics.ringProgressRatio)));

  const activeTotalSec = activeSession ? activeSession.durationMinutes * 60 : 1;
  const activeBlockProgressPct = activeSession
    ? Math.min(
        100,
        Math.max(
          3,
          Math.round(((activeTotalSec - remainingBlockSec) / activeTotalSec) * 100)
        )
      )
    : 0;

  const firstShieldedAppId: DistractingAppId =
    (activeSession ? activeSession.shieldedApps[0] : state.selectedApps[0]) ??
    'INSTAGRAM';

  const nowDate = useMemo(() => new Date(nowEpochMs), [nowEpochMs]);

  return (
    <div className="space-y-4 pb-6">
      {/* Celebration Toast Banner */}
      {rewardBanner && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-400/40 bg-gradient-to-r from-emerald-950/95 via-slate-900/95 to-teal-950/95 px-4 py-3 text-xs font-extrabold text-emerald-200 shadow-lg">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{rewardBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setRewardBanner(null)}
            className="text-slate-400 hover:text-white"
            aria-label={isTr ? 'Kapat' : 'Dismiss'}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* =====================================================================
          1. OPAL-STYLE OBSIDIAN NEON TIME-SAVED HERO CARD
         ===================================================================== */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-800/90 bg-gradient-to-br from-[#070A12] via-[#0F172A] to-[#111C2D] p-5 text-white shadow-[0_18px_40px_-14px_rgba(7,10,18,0.75)]">
        {/* Subtle luminous ambient glow */}
        <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-cyan-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-14 -left-10 h-48 w-48 rounded-full bg-emerald-500/15 blur-3xl" />

        {/* Top Status & Score Row */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-3 py-1 text-[11px] font-extrabold text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34D399]" />
            <span>
              {activeSession
                ? isTr
                  ? 'Odak Kalkanı Devrede'
                  : 'Focus Shield Active'
                : isTr
                  ? 'Atentia Ekran Kalkanı'
                  : 'Atentia Screen Shield'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1 rounded-full border border-cyan-400/25 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-extrabold text-cyan-200">
              <Zap className="h-3.5 w-3.5 text-cyan-300" />
              <span>
                {isTr
                  ? `Odak Skoru %${metrics.focusScorePercent}`
                  : `Focus Score ${metrics.focusScorePercent}%`}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                void triggerSelectionHaptic();
                setVaultOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-extrabold text-white transition hover:bg-white/15 active:scale-95"
            >
              <span>💎</span>
              <span className="clinical-metric">
                {metrics.unlockedGemsCount}/{CRYSTAL_GEMS_CATALOG.length}
              </span>
            </button>
          </div>
        </div>

        {/* Center Ring + Screen Time Comparison Grid */}
        <div className="relative z-10 mt-5 grid grid-cols-1 items-center gap-5 sm:grid-cols-12">
          {/* Luminous Circular SVG Ring */}
          <div className="flex flex-col items-center justify-center sm:col-span-5">
            <div className="relative flex h-44 w-44 items-center justify-center">
              <svg
                viewBox="0 0 168 168"
                className="h-full w-full -rotate-90"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id={ringGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#38BDF8" />
                    <stop offset="52%" stopColor="#2DD4BF" />
                    <stop offset="100%" stopColor="#34D399" />
                  </linearGradient>
                  <filter id={ringGlowId} x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="3.2" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                {/* Track circle */}
                <circle
                  cx="84"
                  cy="84"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(255, 255, 255, 0.09)"
                  strokeWidth="12"
                />

                {/* Subtle inner precision ring */}
                <circle
                  cx="84"
                  cy="84"
                  r={ringRadius - 12}
                  fill="none"
                  stroke="rgba(148, 163, 184, 0.14)"
                  strokeWidth="1"
                  strokeDasharray="3 5"
                />

                {/* Active luminous progress arc */}
                <circle
                  cx="84"
                  cy="84"
                  r={ringRadius}
                  fill="none"
                  stroke={`url(#${ringGradId})`}
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashOffset}
                  filter={`url(#${ringGlowId})`}
                  className="transition-all duration-500"
                />
              </svg>

              {/* Center Metric Readout */}
              <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
                <span className="text-[10px] font-extrabold uppercase tracking-widest text-cyan-300">
                  {isTr ? 'GÜNLÜK KAZANIM' : 'TIME SAVED'}
                </span>
                <span className="clinical-metric mt-0.5 text-[27px] font-extrabold leading-none tracking-tight text-white">
                  {formatCompactDuration(metrics.savedMinutesToday, locale)}
                </span>
                <span className="mt-1.5 text-[10.5px] font-semibold leading-tight text-slate-300">
                  {isTr ? 'Her gün geri kazanılan süre' : 'Reclaimed every day'}
                </span>
              </div>
            </div>
          </div>

          {/* Before vs With Atentia Shield Comparison */}
          <div className="space-y-2.5 sm:col-span-7">
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 py-3">
              <div className="flex items-center justify-between">
                <span className="text-[11.5px] font-bold text-slate-400">
                  {isTr ? 'Önceki Ortalaman' : 'Previous Baseline'}
                </span>
                <span className="rounded-md bg-rose-500/15 px-2 py-0.5 text-[10px] font-extrabold text-rose-300">
                  {isTr ? 'Kalkansız' : 'Unshielded'}
                </span>
              </div>
              <p className="clinical-metric mt-1 text-[16px] font-extrabold text-slate-200">
                {formatLongDailyAverage(metrics.baselineMinutes, locale)}
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-400/30 bg-gradient-to-r from-emerald-500/15 via-teal-500/10 to-cyan-500/10 px-3.5 py-3">
              <div className="flex items-center justify-between">
                <span className="text-[11.5px] font-extrabold text-emerald-300">
                  {isTr ? 'Atentia Kalkanıyla' : 'With Atentia Shield'}
                </span>
                <span className="clinical-metric rounded-md bg-emerald-400/20 px-2 py-0.5 text-[10.5px] font-extrabold text-emerald-200">
                  -%{metrics.reductionPercent}
                </span>
              </div>
              <p className="clinical-metric mt-1 text-[17px] font-extrabold text-white">
                {formatLongDailyAverage(metrics.withShieldMinutes, locale)}
              </p>
            </div>

            {/* Quick-Calibrate Pill + Crystal Badge */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  void triggerSelectionHaptic();
                  setCalibrateOpen((prev) => !prev);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.07] px-3 py-1.5 text-[11.5px] font-extrabold text-slate-200 transition hover:bg-white/15"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-cyan-300" />
                <span>
                  {isTr ? 'Ortalamamı Kalibre Et' : 'Calibrate Baseline'}
                </span>
                {calibrateOpen ? (
                  <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  void triggerSelectionHaptic();
                  setVaultOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/25 bg-slate-900/80 px-2.5 py-1 text-[11px] font-bold text-cyan-200 hover:border-cyan-400/50"
              >
                <CrystalGemSvg gem={equippedGem} unlocked size="sm" />
                <span>{isTr ? equippedGem.nameTr : equippedGem.nameEn}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Inline Baseline Calibration Tray */}
        {calibrateOpen && (
          <div className="relative z-10 mt-4 rounded-2xl border border-white/15 bg-slate-950/75 p-4 backdrop-blur-md">
            <div className="flex items-center justify-between">
              <p className="text-xs font-extrabold text-white">
                {isTr
                  ? 'Günlük Normal Ekran Süresi Ortalaman'
                  : 'Your Usual Daily Screen Time Baseline'}
              </p>
              <span className="clinical-metric text-xs font-extrabold text-cyan-300">
                {formatLongDailyAverage(state.baselineDailyMinutes, locale)}
              </span>
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {BASELINE_CALIBRATION_PRESETS.map((preset) => {
                const active = state.baselineDailyMinutes === preset.minutes;
                return (
                  <button
                    key={preset.minutes}
                    type="button"
                    onClick={() => {
                      void triggerSelectionHaptic();
                      commitState((prev) => ({
                        ...prev,
                        baselineDailyMinutes: preset.minutes,
                      }));
                    }}
                    className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                      active
                        ? 'bg-gradient-to-r from-cyan-400 to-emerald-400 text-slate-950'
                        : 'border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {isTr ? preset.labelTr : preset.labelEn}
                  </button>
                );
              })}

              <div className="ml-auto inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    void triggerSelectionHaptic();
                    commitState((prev) => ({
                      ...prev,
                      baselineDailyMinutes: Math.max(
                        60,
                        prev.baselineDailyMinutes - 15
                      ),
                    }));
                  }}
                  className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-extrabold text-slate-200 hover:bg-white/10"
                >
                  -15m
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void triggerSelectionHaptic();
                    commitState((prev) => ({
                      ...prev,
                      baselineDailyMinutes: Math.min(
                        660,
                        prev.baselineDailyMinutes + 15
                      ),
                    }));
                  }}
                  className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-extrabold text-slate-200 hover:bg-white/10"
                >
                  +15m
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* =====================================================================
          2. MINDFUL INTERCEPT / URGE DEFLECTOR QUICK TRIGGER
         ===================================================================== */}
      <button
        type="button"
        onClick={() => {
          void triggerSelectionHaptic();
          setInterceptOpen(true);
        }}
        className="group flex w-full items-center justify-between gap-3 rounded-2xl border border-emerald-500/35 bg-gradient-to-r from-[#091526] via-[#0D2130] to-[#0A2622] px-4 py-3.5 text-left text-white shadow-sm transition active:scale-[0.99]"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/30">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[13.5px] font-extrabold leading-snug text-white">
              {isTr
                ? 'Sosyal Medya Açma Dürtüsü Geldi (Kalkanı Test Et / Dürtü Savuştur)'
                : 'Urge to Open Social Media (Test Shield / Deflect Urge)'}
            </p>
            <p className="mt-0.5 text-[11.5px] font-medium text-emerald-200/80">
              {isTr
                ? 'Kalkan duvarını aç, dürtüyü bilinçli savuştur • +15 dk süre & +40 XP kazan'
                : 'Open the shield wall, deflect the urge • Reclaim +15m & earn +40 XP'}
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded-xl bg-emerald-400/20 px-2.5 py-1 text-[11px] font-extrabold text-emerald-300">
          +40 XP
        </span>
      </button>

      {/* =====================================================================
          3. APP SHIELD SELECTOR & FOCUS BLOCK LAUNCHER (OR ACTIVE CONSOLE)
         ===================================================================== */}
      {activeSession ? (
        <section className="rounded-3xl border border-emerald-400/35 bg-gradient-to-br from-[#06101B] via-[#0B192C] to-[#07211D] p-5 text-white shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
              {activeSession.difficulty === 'DEEP_LOCK' ? (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  <span>
                    {isTr ? 'Derin Kilit Aktif' : 'Deep Focus Lock Active'}
                  </span>
                </>
              ) : isSessionPaused ? (
                <>
                  <Pause className="h-3.5 w-3.5 text-amber-300" />
                  <span className="text-amber-200">
                    {isTr ? '5 dk Bilinçli Mola' : '5-Min Mindful Pause'}
                  </span>
                </>
              ) : (
                <>
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>{isTr ? 'Normal Kalkan Aktif' : 'Focus Shield Active'}</span>
                </>
              )}
            </div>

            <span className="text-xs font-bold text-slate-300">
              {isTr
                ? `${activeSession.shieldedApps.length} uygulama kilitli`
                : `${activeSession.shieldedApps.length} apps shielded`}
            </span>
          </div>

          {/* Giant Live Countdown */}
          <div className="mt-5 text-center">
            <p className="text-[11px] font-extrabold uppercase tracking-widest text-cyan-300">
              {isSessionPaused
                ? isTr
                  ? 'MOLA BİTİMİNE KALAN'
                  : 'PAUSE REMAINING'
                : isTr
                  ? 'KALAN KESİNTİSİZ ODAK SÜRESİ'
                  : 'REMAINING UNINTERRUPTED FOCUS'}
            </p>
            <p className="clinical-metric mt-1 text-[44px] font-extrabold leading-none tracking-tight text-white">
              {isSessionPaused
                ? formatCountdownClock(pauseRemainingSec)
                : formatCountdownClock(remainingBlockSec)}
            </p>

            {/* Progress bar */}
            <div className="mx-auto mt-4 h-2 max-w-sm overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-teal-400 to-emerald-400 transition-all duration-500"
                style={{ width: `${activeBlockProgressPct}%` }}
              />
            </div>
          </div>

          {/* Shielded Apps Strip */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            {DISTRACTING_APPS_CATALOG.filter((a) =>
              activeSession.shieldedApps.includes(a.id)
            ).map((app) => (
              <div
                key={app.id}
                className="inline-flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.06] px-2.5 py-1.5 text-xs font-bold text-slate-200"
              >
                <DistractingAppBadgeSvg app={app} size="sm" />
                <span>{isTr ? app.nameTr : app.nameEn}</span>
                <Lock className="h-3 w-3 text-emerald-300" />
              </div>
            ))}
          </div>

          {/* Live Soundscape Equalizer & Switcher */}
          <div className="mt-5 rounded-2xl border border-white/10 bg-slate-950/60 p-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Headphones className="h-4 w-4 text-cyan-300" />
                <span className="text-xs font-extrabold text-white">
                  {isTr ? 'Canlı Odak Ses Atmosferi' : 'Live Focus Soundscape'}
                </span>
              </div>

              {activeSession.soundscapeId !== 'OFF' && !isSessionPaused ? (
                <div className="flex items-end gap-0.5" aria-label="Equalizer active">
                  <span className="h-2.5 w-1 animate-pulse rounded-full bg-emerald-400" />
                  <span className="h-4 w-1 animate-bounce rounded-full bg-cyan-400" />
                  <span className="h-3 w-1 animate-pulse rounded-full bg-emerald-300" />
                  <span className="h-3.5 w-1 animate-bounce rounded-full bg-cyan-300" />
                </div>
              ) : (
                <span className="text-[11px] font-bold text-slate-400">
                  {isTr ? 'Sessiz Mod' : 'Muted'}
                </span>
              )}
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {SOUNDSCAPE_OPTIONS.map((sc) => {
                const selected = activeSession.soundscapeId === sc.id;
                const lockedPro = sc.proOnly && !hasProEntitlement;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => handleSelectSoundscape(sc.id, sc.proOnly)}
                    className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11.5px] font-extrabold transition ${
                      selected
                        ? 'bg-cyan-400 text-slate-950'
                        : 'border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <span>{isTr ? sc.labelTr : sc.labelEn}</span>
                    {lockedPro && <Crown className="h-3 w-3 text-amber-400" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Session Controls */}
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {isSessionPaused ? (
              <button
                type="button"
                onClick={handleResumeFromPause}
                className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-400 py-3.5 text-xs font-extrabold text-slate-950 shadow-md sm:col-span-2"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>
                  {isTr
                    ? 'Molayı Bitir — Odak Kalkanına Dön'
                    : 'End Pause — Resume Focus Shield'}
                </span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    void triggerSelectionHaptic();
                    setInterceptOpen(true);
                  }}
                  className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-400 py-3.5 text-xs font-extrabold text-slate-950 shadow-sm transition active:scale-95"
                >
                  <ShieldCheck className="h-4 w-4 stroke-[2.4]" />
                  <span>
                    {isTr
                      ? 'Dürtü Savuştur (+40 XP)'
                      : 'Deflect Urge (+40 XP)'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void triggerSelectionHaptic();
                    setInterceptOpen(true);
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/[0.06] py-3.5 text-xs font-extrabold text-slate-200 transition hover:bg-white/10"
                >
                  {activeSession.difficulty === 'DEEP_LOCK' ? (
                    <>
                      <Lock className="h-3.5 w-3.5 text-amber-300" />
                      <span>
                        {isTr
                          ? 'Derin Kilit: Süre Bitene Dek Kilitli'
                          : 'Deep Lock: Unbreakable Until Done'}
                      </span>
                    </>
                  ) : (
                    <>
                      <Pause className="h-3.5 w-3.5" />
                      <span>
                        {isTr
                          ? 'Mola İste (10 sn Nefes)'
                          : 'Request Pause (10s Breath)'}
                      </span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </section>
      ) : (
        <section className="app-card space-y-5 p-5">
          {/* Header */}
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-accent" />
                <h2 className="text-[16px] font-extrabold text-ink">
                  {isTr
                    ? 'Korumaya Alınan Uygulamalar & Odak Bloğu'
                    : 'Shielded Apps & Focus Block Launcher'}
                </h2>
              </div>
              <p className="mt-1 text-[12.5px] font-medium text-muted">
                {isTr
                  ? 'Dikkatini bölen uygulamaları seç, koruma seviyesini ve odak atmosferini belirle.'
                  : 'Select distracting apps, choose your protection lock level, and launch a focus block.'}
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-accentSoft px-2.5 py-1 text-[11px] font-extrabold text-accent">
              {state.selectedApps.length} / {DISTRACTING_APPS_CATALOG.length}{' '}
              {isTr ? 'Seçili' : 'Selected'}
            </span>
          </div>

          {/* 8 Selectable App Chips */}
          <div className="grid grid-cols-2 gap-2">
            {DISTRACTING_APPS_CATALOG.map((app) => {
              const selected = state.selectedApps.includes(app.id);
              return (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => handleToggleApp(app.id)}
                  className={`flex items-center justify-between gap-2 rounded-2xl border p-2.5 text-left transition active:scale-[0.985] ${
                    selected
                      ? 'border-accent bg-accentSoft/70 shadow-sm'
                      : 'border-hairline bg-surface/60 opacity-75 hover:opacity-100'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <DistractingAppBadgeSvg app={app} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-extrabold text-ink">
                        {isTr ? app.nameTr : app.nameEn}
                      </p>
                      <p className="truncate text-[10.5px] font-semibold text-muted">
                        ~{app.avgDrainMinPerDay} {isTr ? 'dk/gün' : 'm/day'}
                      </p>
                    </div>
                  </div>
                  <div
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      selected
                        ? 'border-accent bg-accent text-white'
                        : 'border-hairline bg-card text-transparent'
                    }`}
                  >
                    <Check className="h-3 w-3 stroke-[3]" />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Protection Difficulty Selector */}
          <div>
            <p className="text-[12px] font-extrabold uppercase tracking-wider text-muted">
              {isTr ? 'Koruma Seviyesi' : 'Protection Difficulty'}
            </p>
            <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => handleSelectDifficulty('NORMAL')}
                className={`rounded-2xl border p-3.5 text-left transition ${
                  state.selectedDifficulty === 'NORMAL'
                    ? 'border-optimal bg-optimalSoft/70'
                    : 'border-hairline bg-surface/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[13.5px] font-extrabold text-ink">
                    <ShieldCheck className="h-4 w-4 text-optimal" />
                    {isTr ? 'Normal Kalkan' : 'Standard Shield'}
                  </span>
                  {state.selectedDifficulty === 'NORMAL' && (
                    <Check className="h-4 w-4 text-optimal" />
                  )}
                </div>
                <p className="mt-1 text-[11.5px] font-medium leading-snug text-muted">
                  {isTr
                    ? '10 sn bilinçli nefes beklemesiyle mola alınabilir.'
                    : 'Allows a 5-min pause after a 10s mindful breath.'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleSelectDifficulty('DEEP_LOCK')}
                className={`rounded-2xl border p-3.5 text-left transition ${
                  state.selectedDifficulty === 'DEEP_LOCK'
                    ? 'border-accent bg-accentSoft/80'
                    : 'border-hairline bg-surface/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[13.5px] font-extrabold text-ink">
                    <Lock className="h-4 w-4 text-accent" />
                    {isTr ? 'Derin Kilit (Deep Focus)' : 'Deep Focus Lock'}
                  </span>
                  {!hasProEntitlement ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-extrabold text-white">
                      <Crown className="h-2.5 w-2.5" />
                      PRO
                    </span>
                  ) : (
                    state.selectedDifficulty === 'DEEP_LOCK' && (
                      <Check className="h-4 w-4 text-accent" />
                    )
                  )}
                </div>
                <p className="mt-1 text-[11.5px] font-medium leading-snug text-muted">
                  {isTr
                    ? 'Süre bitene kadar kalkan açılamaz — tam irade kilidi!'
                    : 'Cannot unshield until timer ends — total willpower lock!'}
                </p>
              </button>
            </div>
          </div>

          {/* Duration Selector Pills */}
          <div>
            <div className="flex items-center justify-between">
              <p className="text-[12px] font-extrabold uppercase tracking-wider text-muted">
                {isTr ? 'Odak Bloğu Süresi' : 'Focus Block Duration'}
              </p>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-accent">
                <Clock className="h-3.5 w-3.5" />
                {
                  FOCUS_DURATION_OPTIONS.find(
                    (d) => d.minutes === state.selectedDuration
                  )?.[isTr ? 'labelTr' : 'labelEn']
                }
              </span>
            </div>
            <div className="mt-2 grid grid-cols-5 gap-1.5">
              {FOCUS_DURATION_OPTIONS.map((opt) => {
                const active = state.selectedDuration === opt.minutes;
                const handleSelect = (mins: FocusDurationMinutes) => {
                  void triggerSelectionHaptic();
                  commitState((prev) => ({ ...prev, selectedDuration: mins }));
                };
                return (
                  <button
                    key={opt.minutes}
                    type="button"
                    onClick={() => handleSelect(opt.minutes)}
                    className={`rounded-xl py-2.5 text-xs font-extrabold transition active:scale-95 ${
                      active
                        ? 'bg-accent text-white shadow-sm'
                        : 'border border-hairline bg-surface text-ink hover:bg-elevated'
                    }`}
                  >
                    {isTr ? opt.labelTr : opt.labelEn}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Ambient Soundscape Bar */}
          <div className="rounded-2xl border border-hairline bg-surface/70 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Headphones className="h-4 w-4 text-accent" />
                <span className="text-[12.5px] font-extrabold text-ink">
                  {isTr ? 'Odak Ses Atmosferi' : 'Ambient Focus Soundscape'}
                </span>
              </div>

              <button
                type="button"
                onClick={handleToggleAmbientPreview}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-extrabold transition ${
                  ambientPreviewPlaying
                    ? 'bg-optimal text-white'
                    : 'border border-hairline bg-card text-muted hover:text-ink'
                }`}
              >
                {ambientPreviewPlaying ? (
                  <>
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>{isTr ? 'Dinleniyor' : 'Playing'}</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="h-3.5 w-3.5" />
                    <span>{isTr ? 'Ses Önizle' : 'Preview Audio'}</span>
                  </>
                )}
              </button>
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {SOUNDSCAPE_OPTIONS.map((sc) => {
                const active = state.selectedSoundscape === sc.id;
                const lockedPro = sc.proOnly && !hasProEntitlement;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => handleSelectSoundscape(sc.id, sc.proOnly)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition active:scale-95 ${
                      active
                        ? 'bg-ink text-surface shadow-sm'
                        : 'border border-hairline bg-card text-ink hover:bg-elevated'
                    }`}
                  >
                    <span>{isTr ? sc.labelTr : sc.labelEn}</span>
                    {lockedPro && <Crown className="h-3 w-3 text-amber-500" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Big Luminous CTA */}
          <button
            type="button"
            onClick={handleStartFocusBlock}
            className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-[#059669] via-[#0D9488] to-[#0284C7] px-5 py-4 text-[15.5px] font-extrabold text-white shadow-[0_12px_28px_-6px_rgba(13,148,136,0.5)] transition active:scale-[0.985]"
          >
            <ShieldCheck className="h-5 w-5 stroke-[2.4]" />
            <span>
              {isTr ? 'Odak Kalkanını Başlat' : 'Start Focus Shield'}
            </span>
          </button>
        </section>
      )}

      {/* =====================================================================
          4. AUTOMATED DAILY FOCUS ROUTINES ("Otomatik Günlük Odak Rutinleri")
         ===================================================================== */}
      <section className="app-card space-y-3.5 p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[16px] font-extrabold text-ink">
              {isTr
                ? 'Otomatik Günlük Odak Rutinleri'
                : 'Automated Daily Focus Schedules'}
            </h2>
            <p className="mt-0.5 text-[12.5px] font-medium text-muted">
              {isTr
                ? 'Günün kritik saatlerinde sosyal akışı otomatik olarak kalkan altına al.'
                : 'Automatically shield distracting feeds during critical hours of your day.'}
            </p>
          </div>
          <span className="rounded-full bg-optimalSoft px-2.5 py-1 text-[11px] font-extrabold text-optimal">
            {state.schedules.filter((s) => s.enabled).length}/4{' '}
            {isTr ? 'Aktif' : 'On'}
          </span>
        </div>

        <div className="space-y-2.5">
          {state.schedules.map((routine) => {
            const activeRightNow = isScheduleActiveNow(routine, nowDate);
            const isEditing = editingScheduleId === routine.id;

            return (
              <div
                key={routine.id}
                className={`rounded-2xl border p-3.5 transition ${
                  routine.enabled
                    ? 'border-optimal/40 bg-optimalSoft/25'
                    : 'border-hairline bg-surface/50'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <RoutineIconBadge
                      iconKey={routine.iconKey}
                      enabled={routine.enabled}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-[14px] font-extrabold text-ink">
                          {isTr ? routine.titleTr : routine.titleEn}
                        </h3>
                        {activeRightNow && (
                          <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wider text-white">
                            {isTr ? 'ŞU AN AKTİF' : 'ACTIVE NOW'}
                          </span>
                        )}
                      </div>

                      <p className="mt-0.5 text-[12px] font-medium text-muted">
                        {isTr ? routine.subtitleTr : routine.subtitleEn}
                      </p>

                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span className="clinical-metric rounded-lg border border-hairline bg-card px-2 py-0.5 text-[11px] font-extrabold text-ink">
                          {routine.startTime} – {routine.endTime}
                        </span>
                        <span className="rounded-lg bg-accentSoft px-2 py-0.5 text-[10.5px] font-bold text-accent">
                          {routine.difficulty === 'DEEP_LOCK'
                            ? isTr
                              ? 'Derin Kilit'
                              : 'Deep Lock'
                            : isTr
                              ? 'Normal Kalkan'
                              : 'Standard'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            void triggerSelectionHaptic();
                            setEditingScheduleId(
                              isEditing ? null : routine.id
                            );
                          }}
                          className="text-[11px] font-extrabold text-accent underline-offset-2 hover:underline"
                        >
                          {isEditing
                            ? isTr
                              ? 'Kapat'
                              : 'Done'
                            : isTr
                              ? 'Saatleri Düzenle'
                              : 'Customize'}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Toggle Switch */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={routine.enabled}
                    onClick={() =>
                      handleUpdateRoutine(routine.id, {
                        enabled: !routine.enabled,
                      })
                    }
                    className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                      routine.enabled ? 'bg-optimal' : 'bg-slate-400/50'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${
                        routine.enabled ? 'left-[22px]' : 'left-0.5'
                      }`}
                    />
                  </button>
                </div>

                {/* Inline Customization Controls */}
                {isEditing && (
                  <div className="mt-3 space-y-2.5 border-t border-hairline pt-3">
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="block">
                        <span className="text-[11px] font-bold text-muted">
                          {isTr ? 'Başlangıç Saati' : 'Start Time'}
                        </span>
                        <input
                          type="time"
                          value={routine.startTime}
                          onChange={(e) =>
                            handleUpdateRoutine(routine.id, {
                              startTime: e.target.value,
                            })
                          }
                          className="clinical-metric mt-1 w-full rounded-xl border border-hairline bg-card px-3 py-1.5 text-xs font-extrabold text-ink"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[11px] font-bold text-muted">
                          {isTr ? 'Bitiş Saati' : 'End Time'}
                        </span>
                        <input
                          type="time"
                          value={routine.endTime}
                          onChange={(e) =>
                            handleUpdateRoutine(routine.id, {
                              endTime: e.target.value,
                            })
                          }
                          className="clinical-metric mt-1 w-full rounded-xl border border-hairline bg-card px-3 py-1.5 text-xs font-extrabold text-ink"
                        />
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex rounded-xl border border-hairline bg-card p-0.5">
                        {(['DAILY', 'WEEKDAYS'] as ScheduleDaysMode[]).map(
                          (dm) => (
                            <button
                              key={dm}
                              type="button"
                              onClick={() =>
                                handleUpdateRoutine(routine.id, {
                                  daysMode: dm,
                                })
                              }
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
                                routine.daysMode === dm
                                  ? 'bg-accent text-white'
                                  : 'text-muted'
                              }`}
                            >
                              {dm === 'DAILY'
                                ? isTr
                                  ? 'Her Gün'
                                  : 'Every Day'
                                : isTr
                                  ? 'Hafta İçi'
                                  : 'Weekdays'}
                            </button>
                          )
                        )}
                      </div>

                      <div className="inline-flex rounded-xl border border-hairline bg-card p-0.5">
                        {(['NORMAL', 'DEEP_LOCK'] as ProtectionDifficulty[]).map(
                          (diff) => (
                            <button
                              key={diff}
                              type="button"
                              onClick={() =>
                                handleUpdateRoutine(routine.id, {
                                  difficulty: diff,
                                })
                              }
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
                                routine.difficulty === diff
                                  ? 'bg-ink text-surface'
                                  : 'text-muted'
                              }`}
                            >
                              <span>
                                {diff === 'DEEP_LOCK'
                                  ? isTr
                                    ? 'Derin Kilit'
                                    : 'Deep Lock'
                                  : isTr
                                    ? 'Normal'
                                    : 'Standard'}
                              </span>
                              {diff === 'DEEP_LOCK' && !hasProEntitlement && (
                                <Crown className="h-3 w-3 text-amber-500" />
                              )}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* =====================================================================
          5. COLLECTIBLE FOCUS CRYSTALS VAULT PREVIEW CARD
         ===================================================================== */}
      <section className="rounded-3xl border border-slate-800 bg-gradient-to-br from-[#090D1A] via-[#111930] to-[#0B1324] p-5 text-white shadow-md">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-300">
              <Gem className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-[15.5px] font-extrabold text-white">
                {isTr
                  ? 'Koleksiyonluk Odak Kristalleri Kasası'
                  : 'Collectible Focus Crystal Vault'}
              </h2>
              <p className="text-[11.5px] font-medium text-slate-300">
                {metrics.nextGem
                  ? isTr
                    ? `Sıradaki kristal: ${metrics.nextGem.nameTr} (${metrics.totalMilestones}/${metrics.nextGem.requiredMilestones})`
                    : `Next crystal: ${metrics.nextGem.nameEn} (${metrics.totalMilestones}/${metrics.nextGem.requiredMilestones})`
                  : isTr
                    ? 'Tüm 8 efsanevi odak kristalini açtın!'
                    : 'All 8 apex focus crystals unlocked!'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              void triggerSelectionHaptic();
              setVaultOpen(true);
            }}
            className="shrink-0 rounded-xl bg-white/10 px-3 py-2 text-xs font-extrabold text-cyan-200 transition hover:bg-white/15 active:scale-95"
          >
            {isTr ? 'Kasayı Aç' : 'Open Vault'}
          </button>
        </div>

        {/* 8 Geometric Crystals Strip */}
        <div className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-8">
          {CRYSTAL_GEMS_CATALOG.map((gem) => {
            const unlocked = metrics.totalMilestones >= gem.requiredMilestones;
            return (
              <button
                key={gem.id}
                type="button"
                onClick={() => {
                  void triggerSelectionHaptic();
                  setVaultOpen(true);
                }}
                className={`flex flex-col items-center rounded-2xl border p-2 transition ${
                  unlocked
                    ? 'border-cyan-400/30 bg-white/[0.06]'
                    : 'border-white/5 bg-white/[0.02]'
                }`}
              >
                <CrystalGemSvg gem={gem} unlocked={unlocked} size="sm" />
                <span className="mt-1 w-full truncate text-center text-[9.5px] font-bold text-slate-300">
                  {isTr ? gem.nameTr.split(' ')[0] : gem.nameEn.split(' ')[0]}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Fullscreen Opal Shield Wall Modal */}
      <MindfulInterceptModal
        isOpen={interceptOpen}
        locale={locale}
        shieldedApps={
          activeSession ? activeSession.shieldedApps : state.selectedApps
        }
        initialAppId={firstShieldedAppId}
        isDeepLockActive={
          activeSession
            ? activeSession.difficulty === 'DEEP_LOCK'
            : state.selectedDifficulty === 'DEEP_LOCK'
        }
        hasActiveBlock={Boolean(activeSession)}
        urgesResistedToday={state.urgesResistedToday}
        onClose={() => setInterceptOpen(false)}
        onDefeatUrge={handleDefeatUrge}
        onGrantFiveMinPause={handleGrantFiveMinPause}
        onEndBlockEarly={handleEndBlockEarly}
      />

      {/* Collectible Gem Vault Modal */}
      <GemVaultModal
        isOpen={vaultOpen}
        locale={locale}
        totalMilestones={metrics.totalMilestones}
        urgesResistedTotal={state.urgesResistedTotal}
        completedBlocksCount={state.completedBlocksCount}
        equippedGemId={state.equippedGemId}
        onEquipGem={(gemId) =>
          commitState((prev) => ({ ...prev, equippedGemId: gemId }))
        }
        onClose={() => setVaultOpen(false)}
      />
    </div>
  );
};
