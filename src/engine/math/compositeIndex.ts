import type {
  ProspectiveMemoryResult,
  PvtMetrics,
  RawTrialRecord,
  SartMetrics,
  TaskSwitchMetrics,
} from '../../types/battery';
import type {
  AgeBracket,
  ClinicalBandKey,
  CognitiveAxisKey,
  CompositeReport,
  ExGaussianResult,
  EzDiffusionResult,
  PsychometricAxisScores,
  RciClassification,
  RciResult,
  TelemetryComputedResult,
  TelemetryInputData,
} from '../../types/scoring';
import { computeExGaussian, computeMedian } from './exGaussian';
import { computeEzDiffusion } from './ezDiffusion';
import {
  computePvtMetrics,
  computeSartMetrics,
  computeTaskSwitchMetrics,
} from './batteryMetrics';

interface NormBracketParams {
  sartCommMean: number;
  sartCommSd: number;
  ezDriftMean: number;
  ezDriftSd: number;
  pvtTauMean: number;
  pvtTauSd: number;
  switchCostMean: number;
  switchCostSd: number;
}

export const AGE_NORMATIVE_TABLE: Readonly<Record<AgeBracket, NormBracketParams>> = {
  '18-24': {
    sartCommMean: 24.0,
    sartCommSd: 18.0,
    ezDriftMean: 0.24,
    ezDriftSd: 0.07,
    pvtTauMean: 58.0,
    pvtTauSd: 26.0,
    switchCostMean: 135.0,
    switchCostSd: 55.0,
  },
  '25-34': {
    sartCommMean: 21.0,
    sartCommSd: 17.0,
    ezDriftMean: 0.25,
    ezDriftSd: 0.07,
    pvtTauMean: 62.0,
    pvtTauSd: 27.0,
    switchCostMean: 142.0,
    switchCostSd: 58.0,
  },
  '35-44': {
    sartCommMean: 19.0,
    sartCommSd: 16.0,
    ezDriftMean: 0.23,
    ezDriftSd: 0.07,
    pvtTauMean: 68.0,
    pvtTauSd: 29.0,
    switchCostMean: 155.0,
    switchCostSd: 62.0,
  },
  '45-54': {
    sartCommMean: 18.0,
    sartCommSd: 16.0,
    ezDriftMean: 0.21,
    ezDriftSd: 0.06,
    pvtTauMean: 75.0,
    pvtTauSd: 31.0,
    switchCostMean: 170.0,
    switchCostSd: 66.0,
  },
  '55+': {
    sartCommMean: 17.0,
    sartCommSd: 16.0,
    ezDriftMean: 0.19,
    ezDriftSd: 0.06,
    pvtTauMean: 84.0,
    pvtTauSd: 34.0,
    switchCostMean: 188.0,
    switchCostSd: 72.0,
  },
};

function clamp(min: number, max: number, value: number): number {
  if (Number.isNaN(value)) return (min + max) / 2;
  if (value === -Infinity) return min;
  if (value === Infinity) return max;
  return Math.max(min, Math.min(max, value));
}

/**
 * Standard Normal Cumulative Distribution Function Phi(Z)
 * Abramowitz & Stegun (1964) Formula 7.1.26 polynomial approximation (max error < 1.5e-7).
 */
export function normalCdf(z: number): number {
  if (Number.isNaN(z)) return 0.5;
  if (z === Infinity) return 1;
  if (z === -Infinity) return 0;
  const isNegative = z < 0;
  const absZ = Math.abs(z);

  const p = 0.2316419;
  const b1 = 0.31938153;
  const b2 = -0.356563782;
  const b3 = 1.781477937;
  const b4 = -1.821255978;
  const b5 = 1.330274429;

  const t = 1 / (1 + p * absZ);
  const poly = ((((b5 * t + b4) * t + b3) * t + b2) * t + b1) * t;
  const pdf = Math.exp(-0.5 * absZ * absZ) / Math.sqrt(2 * Math.PI);
  const tail = pdf * poly;

  return isNegative ? tail : 1 - tail;
}

/**
 * Rational inverse standard normal CDF (Acklam's algorithm) for d' signal detection.
 */
export function normalInverseCdf(pRaw: number): number {
  const p = clamp(0.001, 0.999, pRaw);
  const a = [
    -3.969683028665376e1,
    2.209460984245205e2,
    -2.759285104469687e2,
    1.38357751867269e2,
    -3.066479806614716e1,
    2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1,
    1.615858368580409e2,
    -1.556989798598866e2,
    6.680131188771972e1,
    -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3,
    -3.223964580411365e-1,
    -2.400758277161838,
    -2.549732539343734,
    4.374664141464968,
    2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3,
    3.224671290700398e-1,
    2.445134137142996,
    3.754408661907416,
  ];

  const pLow = 0.02425;
  const pHigh = 1 - pLow;

  if (p < pLow) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (
      (((((c[0]! * q + c[1]!) * q + c[2]!) * q + c[3]!) * q + c[4]!) * q + c[5]!) /
      ((((d[0]! * q + d[1]!) * q + d[2]!) * q + d[3]!) * q + 1)
    );
  }
  if (p <= pHigh) {
    const q = p - 0.5;
    const r = q * q;
    return (
      ((((((a[0]! * r + a[1]!) * r + a[2]!) * r + a[3]!) * r + a[4]!) * r + a[5]!) * q) /
      (((((b[0]! * r + b[1]!) * r + b[2]!) * r + b[3]!) * r + b[4]!) * r + 1)
    );
  }
  const q = Math.sqrt(-2 * Math.log(1 - p));
  return -(
    (((((c[0]! * q + c[1]!) * q + c[2]!) * q + c[3]!) * q + c[4]!) * q + c[5]!) /
    ((((d[0]! * q + d[1]!) * q + d[2]!) * q + d[3]!) * q + 1)
  );
}

function zToChronoScore(z: number): number {
  const clampedZ = clamp(-3.0, 3.0, z);
  return clamp(5, 98, 50 + 16.5 * clampedZ);
}

export function classifyClinicalBand(cii: number): ClinicalBandKey {
  if (cii >= 75) return 'HIGH_INTEGRITY';
  if (cii >= 55) return 'MILD_FRICTION_LOSS';
  if (cii >= 35) return 'SIGNIFICANT_FRAGMENTATION';
  return 'SEVERE_AUTOPILOT_DISPERSION';
}

/**
 * Jacobson & Truax (1991) Reliable Change Index (RCI)
 * SD_norm = 14.2, r_xx = 0.84 => SE_m = 5.68 => S_diff = 8.03
 */
export function computeRci(
  baselineCii: number,
  currentCii: number,
  retestIndex: number
): RciResult {
  const practiceAdjustment = retestIndex <= 1 ? 1.5 : 2.0;
  const deltaAdjusted = currentCii - practiceAdjustment - baselineCii;
  const rawRci = deltaAdjusted / 8.03;
  const rciScore = Number(rawRci.toFixed(2));

  let classification: RciClassification;
  if (rciScore >= 1.96) {
    classification = 'RELIABLE_RECOVERY';
  } else if (rciScore >= 1.0) {
    classification = 'POSITIVE_TREND';
  } else if (rciScore <= -1.96) {
    classification = 'RELIABLE_FATIGUE';
  } else {
    classification = 'STABLE_VARIANCE';
  }

  return {
    rciScore,
    baselineCii,
    currentCii,
    practiceAdjustment,
    deltaAdjusted: Number(deltaAdjusted.toFixed(2)),
    classification,
  };
}

export function synthesizeFromComponentMetrics(params: {
  sessionId: string;
  createdAtIso: string;
  ageBracket: AgeBracket;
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
  baselineCiiForRci: number | null;
  retestIndex: number;
}): CompositeReport {
  const norms = AGE_NORMATIVE_TABLE[params.ageBracket] ?? AGE_NORMATIVE_TABLE['25-34'];

  const hasSartTrials = params.sart.goTrials > 0 || params.sart.noGoTrials > 0;

  // Directed Z-scores (positive Z = superior cognitive integrity)
  const zSartComm = (norms.sartCommMean - params.sart.commissionErrorPercent) / norms.sartCommSd;
  const cSartComm = hasSartTrials ? zToChronoScore(zSartComm) : 50;

  // Boundary separation 'a' optimal balance around 0.13 (impulsivity < 0.09)
  const zBoundaryA = (params.ezDiffusion.boundarySeparationA - 0.125) / 0.035;
  const cBoundaryA = zToChronoScore(zBoundaryA);

  let cPesBalance = 55;
  if (!hasSartTrials) {
    cPesBalance = 50;
  } else if (params.sart.pesStatus === 'OPTIMAL_NO_ERROR') {
    cPesBalance = 84;
  } else if (params.sart.postErrorSlowingMs >= 25 && params.sart.postErrorSlowingMs <= 115) {
    cPesBalance = 78;
  } else if (params.sart.postErrorSlowingMs < 10) {
    cPesBalance = 20;
  } else if (params.sart.postErrorSlowingMs > 115) {
    cPesBalance = 62;
  }

  const zPvtTau = (norms.pvtTauMean - params.exGaussian.tauEffectiveMs) / norms.pvtTauSd;
  const cPvtTau = zToChronoScore(zPvtTau);

  const zEzDrift = (params.ezDiffusion.driftRateV - norms.ezDriftMean) / norms.ezDriftSd;
  const cEzDrift = zToChronoScore(zEzDrift);

  const cPvtLapseFree =
    params.pvt.validTrialCount > 0
      ? clamp(
          5,
          98,
          94 - (params.pvt.microLapseCount / params.pvt.validTrialCount) * 95
        )
      : 50;

  const zSwitchCost =
    (norms.switchCostMean - params.taskSwitch.netSwitchCostMs) / norms.switchCostSd;
  const cSwitchCost = zToChronoScore(zSwitchCost);
  const cSwitchAcc = clamp(5, 98, params.taskSwitch.overallAccuracyPercent);

  const cSartOmissionFree = hasSartTrials
    ? clamp(5, 98, 95 - params.sart.omissionErrorPercent * 2.2)
    : 50;

  // 1. Objective Chronometric Domain Scores
  const objInhib = 0.55 * cSartComm + 0.25 * cBoundaryA + 0.2 * cPesBalance;
  const objVigil = 0.5 * cPvtTau + 0.3 * cEzDrift + 0.2 * cPvtLapseFree;
  const objSwitch = 0.7 * cSwitchCost + 0.3 * cSwitchAcc;
  const objMemory = 0.75 * params.prospectiveMemory.score + 0.25 * cSartOmissionFree;

  // 2. Three-Layer Synthesis
  const fuseAxis = (obj: number, psycho: number): number => {
    if (params.telemetry !== null) {
      return 0.7 * obj + 0.18 * psycho + 0.12 * params.telemetry.scoreTelemetry;
    }
    return 0.78 * obj + 0.22 * psycho;
  };

  const eInhib = clamp(0, 100, fuseAxis(objInhib, params.psychometrics.inhib));
  const eVigil = clamp(0, 100, fuseAxis(objVigil, params.psychometrics.vigil));
  const eSwitch = clamp(0, 100, fuseAxis(objSwitch, params.psychometrics.switchAxis));
  const eMemory = clamp(0, 100, fuseAxis(objMemory, params.psychometrics.memory));

  const compositeCii = clamp(
    0,
    100,
    Math.round(0.28 * eInhib + 0.27 * eVigil + 0.25 * eSwitch + 0.2 * eMemory)
  );

  // Age-bracket normative percentile via Phi(Z).
  // Note: `compositeCii` is already age-standardized because `zSartComm`, `zPvtTau`,
  // `zEzDrift`, and `zSwitchCost` are Z-scored against `AGE_NORMATIVE_TABLE[ageBracket]`
  // (~38.15% net weight with telemetry / ~42.51% without). No second age-bracket offset
  // is subtracted here so age is never double-counted. The normative center `56` accounts
  // for the upward baseline of percentage/pass-scaled non-Z sub-metrics (`cSwitchAcc`,
  // `cSartOmissionFree`, `cPvtLapseFree`, `cPesBalance`, `prospectiveMemory`), and `14.2`
  // matches `SD_norm` in `computeRci`.
  const compositeZ = (compositeCii - 56) / 14.2;
  const agePercentile = clamp(1, 99, Math.round(100 * normalCdf(compositeZ)));

  const axisEntries: Array<{ key: CognitiveAxisKey; score: number }> = [
    { key: 'IMPULSE_INHIBITION', score: eInhib },
    { key: 'VIGILANCE_STABILITY', score: eVigil },
    { key: 'COGNITIVE_FLEXIBILITY', score: eSwitch },
    { key: 'INTENTION_WORKING_MEMORY', score: eMemory },
  ];
  axisEntries.sort((a, b) => a.score - b.score);
  const primaryWeakAxis = axisEntries[0]!.key;

  const rci =
    params.baselineCiiForRci !== null && params.retestIndex >= 1
      ? computeRci(params.baselineCiiForRci, compositeCii, params.retestIndex)
      : null;

  const shortRef = `REF-${params.sessionId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase() || 'CH01'}`;

  const finalInhib = Math.round(eInhib);
  const finalVigil = Math.round(eVigil);
  const finalSwitch = Math.round(eSwitch);
  const finalMemory = Math.round(eMemory);

  return {
    sessionId: params.sessionId,
    referenceCode: shortRef,
    createdAtIso: params.createdAtIso,
    ageBracket: params.ageBracket,
    compositeCii,
    agePercentile,
    clinicalBand: classifyClinicalBand(compositeCii),
    primaryWeakAxis,
    axes: {
      inhib: {
        key: 'IMPULSE_INHIBITION',
        objectiveScore: Math.round(objInhib),
        psychometricScore: Math.round(params.psychometrics.inhib),
        finalScore: finalInhib,
        isDeviated: finalInhib < 50,
      },
      vigil: {
        key: 'VIGILANCE_STABILITY',
        objectiveScore: Math.round(objVigil),
        psychometricScore: Math.round(params.psychometrics.vigil),
        finalScore: finalVigil,
        isDeviated: finalVigil < 50,
      },
      switchAxis: {
        key: 'COGNITIVE_FLEXIBILITY',
        objectiveScore: Math.round(objSwitch),
        psychometricScore: Math.round(params.psychometrics.switchAxis),
        finalScore: finalSwitch,
        isDeviated: finalSwitch < 50,
      },
      memory: {
        key: 'INTENTION_WORKING_MEMORY',
        objectiveScore: Math.round(objMemory),
        psychometricScore: Math.round(params.psychometrics.memory),
        finalScore: finalMemory,
        isDeviated: finalMemory < 50,
      },
    },
    sart: params.sart,
    pvt: params.pvt,
    taskSwitch: params.taskSwitch,
    prospectiveMemory: params.prospectiveMemory,
    exGaussian: params.exGaussian,
    ezDiffusion: params.ezDiffusion,
    psychometrics: params.psychometrics,
    telemetry: params.telemetry,
    telemetryInput: params.telemetryInput,
    displayRefreshHz: params.displayRefreshHz,
    rawMedianRtMs: params.rawMedianRtMs,
    rci,
  };
}

export function buildFullCompositeReport(params: {
  sessionId: string;
  createdAtIso: string;
  ageBracket: AgeBracket;
  rawTrials: readonly RawTrialRecord[];
  prospectiveMemory: ProspectiveMemoryResult;
  psychometrics: PsychometricAxisScores;
  telemetry: TelemetryComputedResult | null;
  telemetryInput: TelemetryInputData | null;
  baselineCiiForRci: number | null;
  retestIndex: number;
}): CompositeReport {
  const activeTrials = params.rawTrials.filter((t) => !t.isCalibration);
  const sart = computeSartMetrics(activeTrials);
  const pvt = computePvtMetrics(activeTrials);
  const taskSwitch = computeTaskSwitchMetrics(activeTrials);

  // Ex-Gaussian computed primarily on PVT-B valid latencies (with SART Go backup if sparse)
  const exInputRts =
    pvt.validRtsMs.length >= 5
      ? pvt.validRtsMs
      : [
          ...pvt.validRtsMs,
          ...activeTrials
            .filter(
              (t) =>
                t.module === 'SART' &&
                t.trialCondition === 'SART_GO' &&
                t.rtMs !== null &&
                t.rtMs >= 100
            )
            .map((t) => t.rtMs as number),
        ];
  const exGaussian = computeExGaussian(exInputRts);

  // EZ-Diffusion on combined binary decision trials (SART + Task-Switch)
  const binaryTrials = activeTrials.filter(
    (t) => t.module === 'SART' || t.module === 'TASK_SWITCH'
  );
  const binaryCorrectCount = binaryTrials.filter((t) => t.isCorrect).length;
  const binaryCorrectRts = binaryTrials
    .filter((t) => t.isCorrect && t.rtMs !== null && t.rtMs >= 100)
    .map((t) => t.rtMs as number);

  const ezDiffusion: EzDiffusionResult =
    binaryTrials.length === 0
      ? {
          driftRateV: 0,
          boundarySeparationA: 0.125,
          nonDecisionTimeTerSec: 0.2,
          adjustedAccuracyPc: 0.5,
          rawAccuracyPc: 0,
          trialCount: 0,
        }
      : computeEzDiffusion(
          binaryTrials.length,
          binaryCorrectCount,
          binaryCorrectRts
        );

  // Raw Median RT across PVT-B & SART Go trials for transparent free paywall hook
  const hookRts = activeTrials
    .filter(
      (t) =>
        (t.module === 'PVT_B' ||
          (t.module === 'SART' && t.trialCondition === 'SART_GO')) &&
        t.rtMs !== null &&
        t.rtMs >= 100 &&
        t.rtMs <= 1500
    )
    .map((t) => t.rtMs as number);

  const rawMedianRtMs =
    hookRts.length > 0 ? Math.round(computeMedian(hookRts)) : pvt.medianRtMs;

  const hzSamples = params.rawTrials
    .map((t) => t.displayRefreshHz)
    .filter((hz) => hz > 0);
  const displayRefreshHz =
    hzSamples.length > 0 ? Math.round(computeMedian(hzSamples)) : 60;

  return synthesizeFromComponentMetrics({
    sessionId: params.sessionId,
    createdAtIso: params.createdAtIso,
    ageBracket: params.ageBracket,
    sart,
    pvt,
    taskSwitch,
    prospectiveMemory: params.prospectiveMemory,
    exGaussian,
    ezDiffusion,
    psychometrics: params.psychometrics,
    telemetry: params.telemetry,
    telemetryInput: params.telemetryInput,
    displayRefreshHz,
    rawMedianRtMs,
    baselineCiiForRci: params.baselineCiiForRci,
    retestIndex: params.retestIndex,
  });
}
