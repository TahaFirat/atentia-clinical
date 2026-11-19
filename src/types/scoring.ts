import type {
  ProspectiveMemoryResult,
  PvtMetrics,
  SartMetrics,
  TaskSwitchMetrics,
} from './battery';

export type AgeBracket = '18-24' | '25-34' | '35-44' | '45-54' | '55+';
export type AppLocale = 'tr' | 'en';
export type AppTheme = 'light' | 'dark';

export type CognitiveAxisKey =
  | 'IMPULSE_INHIBITION'
  | 'VIGILANCE_STABILITY'
  | 'COGNITIVE_FLEXIBILITY'
  | 'INTENTION_WORKING_MEMORY';

export interface ExGaussianResult {
  meanMs: number;
  sdMs: number;
  skewness: number;
  muMs: number;
  sigmaMs: number;
  tauMomMs: number | null;
  ips85_15Ms: number;
  tauEffectiveMs: number;
  usedWprFallback: boolean;
  validCount: number;
  cov: number;
}

export interface EzDiffusionResult {
  driftRateV: number;
  boundarySeparationA: number;
  nonDecisionTimeTerSec: number;
  adjustedAccuracyPc: number;
  rawAccuracyPc: number;
  trialCount: number;
}

export type PsychometricQuestionId =
  | 'Q1_CFQ'
  | 'Q2_MAAS'
  | 'Q3_MMI'
  | 'Q4_ASRS'
  | 'Q5_DISC'
  | 'Q6_RES';

export type LikertValue = 0 | 1 | 2 | 3 | 4;

export type PsychometricResponses = Record<PsychometricQuestionId, LikertValue>;

export interface PsychometricAxisScores {
  inhib: number;
  vigil: number;
  switchAxis: number;
  memory: number;
}

export type TelemetryCategoryKey =
  | 'algorithmic_short_video'
  | 'infinite_social_feed'
  | 'instant_messaging'
  | 'high_arousal_gaming'
  | 'passive_long_video'
  | 'utility_productivity';

export interface TelemetryInputData {
  dailyTotalMinutes: number;
  shortVideoMinutes: number;
  infiniteSocialMinutes: number;
  instantMessagingMinutes: number;
  highArousalGamingMinutes: number;
  passiveLongVideoMinutes: number;
  utilityProductivityMinutes: number;
  dailyPickups: number;
  post2300Minutes: number;
  autoAdjustedTotal: boolean;
}

export interface TelemetryComputedResult {
  vrr: number;
  scoreVrr: number;
  ucwMinutes: number;
  scoreUcw: number;
  nem: number;
  scoreTelemetry: number;
}

export interface TelemetryLogRecord {
  id: string;
  sessionId: string;
  createdAtEpochMs: number;
  source: 'VISION_OCR' | 'MANUAL_OFFLINE' | 'SKIPPED';
  detectedOs?: string;
  input: TelemetryInputData | null;
  computed: TelemetryComputedResult | null;
}

export type ClinicalBandKey =
  | 'HIGH_INTEGRITY'
  | 'MILD_FRICTION_LOSS'
  | 'SIGNIFICANT_FRAGMENTATION'
  | 'SEVERE_AUTOPILOT_DISPERSION';

export type RciClassification =
  | 'RELIABLE_RECOVERY'
  | 'POSITIVE_TREND'
  | 'STABLE_VARIANCE'
  | 'RELIABLE_FATIGUE';

export interface RciResult {
  rciScore: number;
  baselineCii: number;
  currentCii: number;
  practiceAdjustment: number;
  deltaAdjusted: number;
  classification: RciClassification;
}

export interface AxisBreakdownItem {
  key: CognitiveAxisKey;
  objectiveScore: number;
  psychometricScore: number;
  finalScore: number;
  isDeviated: boolean;
}

export interface CompositeReport {
  sessionId: string;
  referenceCode: string;
  createdAtIso: string;
  ageBracket: AgeBracket;
  compositeCii: number;
  agePercentile: number;
  clinicalBand: ClinicalBandKey;
  primaryWeakAxis: CognitiveAxisKey;
  axes: {
    inhib: AxisBreakdownItem;
    vigil: AxisBreakdownItem;
    switchAxis: AxisBreakdownItem;
    memory: AxisBreakdownItem;
  };
  sart: SartMetrics;
  pvt: PvtMetrics;
  taskSwitch: TaskSwitchMetrics;
  prospectiveMemory: ProspectiveMemoryResult;
  exGaussian: ExGaussianResult;
  ezDiffusion: EzDiffusionResult;
  psychometrics: PsychometricAxisScores;
  telemetry: TelemetryComputedResult | null;
  telemetryInput: TelemetryInputData | null;
  displayRefreshHz: number;
  rawMedianRtMs: number;
  rci: RciResult | null;
}

export interface AssessmentSessionRecord {
  sessionId: string;
  createdAtEpochMs: number;
  createdAtIso: string;
  weekIndex: number;
  retestIndex: number;
  ageBracket: AgeBracket;
  compositeCii: number;
  primaryWeakAxis: CognitiveAxisKey;
  telemetrySkipped: boolean;
  psychometricResponses: PsychometricResponses;
  report: CompositeReport;
}

export type UserFocusGoalKey =
  | 'STUDY_EXAM'
  | 'WORK_PRODUCTIVITY'
  | 'REDUCE_SCROLLING'
  | 'SHARP_MEMORY';

export interface UserProfileRecord {
  id: string;
  ageBracket: AgeBracket;
  locale: AppLocale;
  theme: AppTheme;
  notificationsEnabled: boolean;
  protocolStartedAtEpochMs: number | null;
  primaryWeakAxis: CognitiveAxisKey | null;
  baselineSessionId: string | null;
  latestSessionId: string | null;
  createdAtIso: string;
  displayName?: string;
  focusGoal?: UserFocusGoalKey;
  dailyTargetMinutes?: 5 | 10 | 15;
  soundEnabled?: boolean;
  hapticsEnabled?: boolean;
  totalXp?: number;
  currentStreak?: number;
  unlockedWorkoutDay?: number;
  lastCompletedWorkoutDay?: number;
  gameLevels?: Record<string, number>;
  gameHighScores?: Record<string, number>;
  socialMorning?: boolean;
  socialMidday?: boolean;
  socialAfternoon?: boolean;
  socialNight?: boolean;
}

export interface EntitlementCacheRecord {
  id: string;
  isActive: boolean;
  expirationDateIso: string | null;
  lastVerifiedEpochMs: number;
  source: 'REVENUECAT_LIVE' | 'STOREKIT2_DIRECT' | 'OFFLINE_GRACE_CACHE' | 'WEB_DEV_ONLY';
}
