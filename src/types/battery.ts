export type BatteryModuleType = 'CALIBRATION' | 'SART' | 'PVT_B' | 'TASK_SWITCH';

export type TrialConditionType =
  | 'WARMUP'
  | 'SART_GO'
  | 'SART_NOGO'
  | 'PVT_STANDARD'
  | 'SWITCH_REPEAT_CONGRUENT'
  | 'SWITCH_REPEAT_INCONGRUENT'
  | 'SWITCH_CHANGE_CONGRUENT'
  | 'SWITCH_CHANGE_INCONGRUENT';

export type TaskSwitchRule = 'MAGNITUDE' | 'PARITY';

export interface RawTrialRecord {
  id?: number;
  sessionId: string;
  module: BatteryModuleType;
  trialIndex: number;
  isCalibration: boolean;
  stimulusValue: string;
  stimulusFontSizePx?: number;
  trialCondition: TrialConditionType;
  activeRule?: TaskSwitchRule;
  expectedResponse: 'TAP' | 'WITHHOLD' | 'LEFT' | 'RIGHT';
  actualResponse: 'TAP' | 'NONE' | 'LEFT' | 'RIGHT' | 'FALSE_START';
  isCorrect: boolean;
  tOnsetPerfMs: number;
  tTouchPerfMs: number | null;
  rtMs: number | null;
  isiMs?: number;
  isAnticipatory: boolean;
  isMicroLapse: boolean;
  isOutlierTimeout: boolean;
  displayRefreshHz: number;
}

export type ProspectiveMemoryStatus =
  | 'PASS_DIRECT'
  | 'PASS_HESITANT'
  | 'FAIL_SELF_CORRECTED'
  | 'FAIL_DECOY'
  | 'FAIL_TIMEOUT';

export interface ProspectiveMemoryResult {
  encodingDurationMs: number;
  gateOnsetPerfMs: number;
  firstTapTarget: 'SEAL' | 'DECOY' | 'TIMEOUT';
  selfCorrectedToSeal: boolean;
  decisionLatencyMs: number;
  status: ProspectiveMemoryStatus;
  score: number;
}

export interface SartMetrics {
  totalTrials: number;
  goTrials: number;
  noGoTrials: number;
  commissionErrors: number;
  commissionErrorPercent: number;
  omissionErrors: number;
  omissionErrorPercent: number;
  anticipatoryTapCount: number;
  preErrorSlopeMsPerTrial: number;
  postErrorSlowingMs: number;
  pesStatus: 'OPTIMAL_NO_ERROR' | 'COMPENSATED' | 'UNAWARE_AUTOPILOT';
  medianGoRtMs: number;
}

export interface PvtMetrics {
  validTrialCount: number;
  falseStartCount: number;
  microLapseCount: number;
  timeoutCount: number;
  medianRtMs: number;
  meanReciprocalSpeedPerSec: number;
  validRtsMs: number[];
}

export interface TaskSwitchMetrics {
  totalCompletedTrials: number;
  medianRepeatRtMs: number;
  medianSwitchRtMs: number;
  rawSwitchDiffMs: number;
  netSwitchCostMs: number;
  proportionalSwitchCostPercent: number;
  switchErrorCostPercent: number;
  incongruencyCostMs: number;
  overallAccuracyPercent: number;
}
