import type { SoundscapeId } from '../services/soundService';

export type { SoundscapeId };

export type DistractorCategory =
  | 'short_video'
  | 'social_feed'
  | 'video_stream'
  | 'news_feed'
  | 'messaging_ephemeral'
  | 'forum_feed';

export interface DistractorAppMeta {
  /** Canonical Android package ID and cross-platform distractor identifier. */
  id: string;
  label: string;
  category: DistractorCategory;
  isRecommendedDistractor: boolean;
  /** Optional regional alternate Android package IDs (e.g., TikTok). */
  alternatePackageIds?: readonly string[];
}

export const DISTRACTOR_APPS_CATALOG: readonly DistractorAppMeta[] = [
  {
    id: 'com.instagram.android',
    label: 'Instagram',
    category: 'social_feed',
    isRecommendedDistractor: true,
  },
  {
    id: 'com.zhiliaoapp.musically',
    label: 'TikTok',
    category: 'short_video',
    isRecommendedDistractor: true,
    alternatePackageIds: ['com.ss.android.ugc.trill'],
  },
  {
    id: 'com.google.android.youtube',
    label: 'YouTube',
    category: 'video_stream',
    isRecommendedDistractor: true,
  },
  {
    id: 'com.twitter.android',
    label: 'X (Twitter)',
    category: 'news_feed',
    isRecommendedDistractor: true,
  },
  {
    id: 'com.snapchat.android',
    label: 'Snapchat',
    category: 'messaging_ephemeral',
    isRecommendedDistractor: true,
  },
  {
    id: 'com.reddit.frontpage',
    label: 'Reddit',
    category: 'forum_feed',
    isRecommendedDistractor: true,
  },
  {
    id: 'com.facebook.katana',
    label: 'Facebook',
    category: 'social_feed',
    isRecommendedDistractor: true,
  },
  {
    id: 'com.pinterest',
    label: 'Pinterest',
    category: 'social_feed',
    isRecommendedDistractor: false,
  },
] as const;

export const DEFAULT_SELECTED_APP_IDS: readonly string[] = [
  'com.instagram.android',
  'com.zhiliaoapp.musically',
  'com.google.android.youtube',
];

export type FocusDurationMinutes = 15 | 25 | 45 | 60 | 90 | 120;

export const FOCUS_DURATION_OPTIONS: readonly {
  minutes: FocusDurationMinutes;
  labelTr: string;
  labelEn: string;
}[] = [
  { minutes: 15, labelTr: '15 dk', labelEn: '15m' },
  { minutes: 25, labelTr: '25 dk', labelEn: '25m' },
  { minutes: 45, labelTr: '45 dk', labelEn: '45m' },
  { minutes: 60, labelTr: '60 dk', labelEn: '60m' },
  { minutes: 90, labelTr: '90 dk', labelEn: '90m' },
  { minutes: 120, labelTr: '2 sa', labelEn: '2h' },
] as const;

export interface SoundscapeOptionMeta {
  id: SoundscapeId;
  labelTr: string;
  labelEn: string;
  sublabelTr: string;
  sublabelEn: string;
  proOnly: boolean;
}

export const FOCUS_SOUNDSCAPE_OPTIONS: readonly SoundscapeOptionMeta[] = [
  {
    id: 'OFF',
    labelTr: 'Sessiz',
    labelEn: 'Silent',
    sublabelTr: 'Ses atmosferi kapalı',
    sublabelEn: 'No ambient audio',
    proOnly: false,
  },
  {
    id: 'BROWN_NOISE',
    labelTr: 'Kahverengi Gürültü',
    labelEn: 'Brown Noise',
    sublabelTr: 'Akustik maskeleme',
    sublabelEn: 'Acoustic masking',
    proOnly: false,
  },
  {
    id: 'RAIN_VELVET',
    labelTr: 'Yağmur Dokusu',
    labelEn: 'Rainfall Texture',
    sublabelTr: 'Dengeli pembe/kahverengi ses',
    sublabelEn: 'Balanced pink/brown spectrum',
    proOnly: false,
  },
  {
    id: 'GAMMA_40HZ',
    labelTr: '40Hz Gamma Modülasyon',
    labelEn: '40Hz Gamma Modulation',
    sublabelTr: 'Bilişsel uyanıklık tonu',
    sublabelEn: 'Cognitive alertness tone',
    proOnly: true,
  },
  {
    id: 'ALPHA_CALM',
    labelTr: '10Hz Alfa Sakinlik',
    labelEn: '10Hz Alpha Calm',
    sublabelTr: 'Dingin dikkat akışı',
    sublabelEn: 'Calm sustained attention',
    proOnly: true,
  },
] as const;

export type FocusSessionStatus =
  | 'active'
  | 'paused'
  | 'completed'
  | 'cancelled'
  | 'interrupted';

export interface FocusSessionRecord {
  sessionId: string;
  label?: string;
  startTimestampMs: number;
  plannedEndTimestampMs: number;
  endTimestampMs: number | null;
  plannedMin: number;
  verifiedFocusSeconds: number;
  pausedAccumulatedMs: number;
  pauseStartedAtMs: number | null;
  pausedUntilMs: number | null;
  strictMode: boolean;
  blockedAppIds: string[];
  soundscapeId: SoundscapeId;
  osEnforced: boolean;
  fallbackReason?: string;
  blockedAttemptCount: number;
  lastBlockedTimestampMs: number | null;
  status: FocusSessionStatus;
}

/**
 * Scheduled focus block matching `AtentiaShieldPlugin.syncSchedules`.
 * `daysOfWeek` uses JS `Date.getDay()` convention: `0 = Sunday .. 6 = Saturday`.
 */
export interface FocusSchedule {
  id: string;
  label: string;
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
  /** 0 = Sunday .. 6 = Saturday */
  daysOfWeek: number[];
  enabled: boolean;
  strictMode: boolean;
  blockedAppIds: string[];
}

export const DEFAULT_FOCUS_SCHEDULES: readonly FocusSchedule[] = [
  {
    id: 'morning_focus',
    label: 'Morning Focus Block',
    startHour: 7,
    startMinute: 0,
    endHour: 9,
    endMinute: 30,
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    enabled: false,
    strictMode: false,
    blockedAppIds: [],
  },
  {
    id: 'deep_work',
    label: 'Deep Work Protocol',
    startHour: 13,
    startMinute: 30,
    endHour: 15,
    endMinute: 30,
    daysOfWeek: [1, 2, 3, 4, 5],
    enabled: false,
    strictMode: true,
    blockedAppIds: [],
  },
  {
    id: 'sleep_hygiene',
    label: 'Evening Sleep Hygiene',
    startHour: 22,
    startMinute: 30,
    endHour: 7,
    endMinute: 0,
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    enabled: false,
    strictMode: true,
    blockedAppIds: [],
  },
] as const;

export interface IosAppSelectionMeta {
  selectionToken: string | null;
  selectionCount: number;
  selectedApps: Array<{ id: string; label: string; category?: string }>;
}

export interface FocusShieldState {
  version: 1;
  selectedAppIds: string[];
  iosSelection: IosAppSelectionMeta;
  selectedDurationMin: number;
  strictMode: boolean;
  selectedSoundscape: SoundscapeId;
  schedules: FocusSchedule[];
  activeSession: FocusSessionRecord | null;
  sessions: FocusSessionRecord[];
  updatedAtMs: number;
}

export interface FocusMetricsSummary {
  verifiedFocusSecondsToday: number;
  verifiedFocusSeconds7d: number;
  verifiedFocusSecondsTotal: number;
  completedSessionsToday: number;
  completedSessionsTotal: number;
  cancelledSessionsTotal: number;
  interruptedSessionsTotal: number;
  completionRatePercent: number | null;
  osEnforcedSessionsTotal: number;
  blockedAttemptsToday: number;
  blockedAttemptsTotal: number;
  activeScheduleCount: number;
}
