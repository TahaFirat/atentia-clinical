import type {
  ProspectiveMemoryResult,
  PvtMetrics,
  RawTrialRecord,
  SartMetrics,
  TaskSwitchMetrics,
} from '../../types/battery';
import { computeMedian } from './exGaussian';

export function computeSartMetrics(trials: readonly RawTrialRecord[]): SartMetrics {
  const sartTrials = trials
    .filter((t) => t.module === 'SART' && !t.isCalibration)
    .sort((a, b) => a.trialIndex - b.trialIndex);

  const goTrials = sartTrials.filter((t) => t.trialCondition === 'SART_GO');
  const noGoTrials = sartTrials.filter((t) => t.trialCondition === 'SART_NOGO');

  const commissionErrorTrials = noGoTrials.filter(
    (t) =>
      t.actualResponse === 'TAP' &&
      !t.isAnticipatory &&
      t.rtMs !== null &&
      t.rtMs >= 100 &&
      t.rtMs <= 1000
  );

  const omissionErrorTrials = goTrials.filter((t) => t.actualResponse === 'NONE');
  const anticipatoryTapCount = sartTrials.filter((t) => t.isAnticipatory).length;

  const commissionErrors = commissionErrorTrials.length;
  const commissionErrorPercent =
    noGoTrials.length > 0 ? (commissionErrors / noGoTrials.length) * 100 : 0;

  const omissionErrors = omissionErrorTrials.length;
  const omissionErrorPercent =
    goTrials.length > 0 ? (omissionErrors / goTrials.length) * 100 : 0;

  const validGoRts = goTrials
    .filter((t) => t.actualResponse === 'TAP' && t.rtMs !== null && t.rtMs >= 100)
    .map((t) => t.rtMs as number);

  const medianGoRtMs = validGoRts.length > 0 ? computeMedian(validGoRts) : 340;

  // Pre-Error / Pre-NoGo Speeding Slope: (RT_{i-1} - RT_{i-3}) / 2
  const targetNoGoSet = commissionErrors > 0 ? commissionErrorTrials : noGoTrials;
  const slopes: number[] = [];

  for (const ng of targetNoGoSet) {
    const idx = sartTrials.findIndex((t) => t.trialIndex === ng.trialIndex);
    if (idx >= 3) {
      const tMinus3 = sartTrials[idx - 3];
      const tMinus1 = sartTrials[idx - 1];
      if (
        tMinus3?.trialCondition === 'SART_GO' &&
        tMinus1?.trialCondition === 'SART_GO' &&
        tMinus3.rtMs !== null &&
        tMinus1.rtMs !== null &&
        tMinus3.rtMs >= 100 &&
        tMinus1.rtMs >= 100
      ) {
        slopes.push((tMinus1.rtMs - tMinus3.rtMs) / 2);
      }
    }
  }

  const preErrorSlopeMsPerTrial =
    slopes.length > 0 ? slopes.reduce((a, b) => a + b, 0) / slopes.length : 0;

  // Unbiased Post-Error Slowing (Rabbitt, 1966)
  if (commissionErrors === 0) {
    return {
      totalTrials: sartTrials.length,
      goTrials: goTrials.length,
      noGoTrials: noGoTrials.length,
      commissionErrors,
      commissionErrorPercent: Number(commissionErrorPercent.toFixed(1)),
      omissionErrors,
      omissionErrorPercent: Number(omissionErrorPercent.toFixed(1)),
      anticipatoryTapCount,
      preErrorSlopeMsPerTrial: Number(preErrorSlopeMsPerTrial.toFixed(1)),
      postErrorSlowingMs: 0,
      pesStatus: 'OPTIMAL_NO_ERROR',
      medianGoRtMs: Math.round(medianGoRtMs),
    };
  }

  const postErrorGoRts: number[] = [];
  const baselineCleanGoRts: number[] = [];

  for (let i = 0; i < sartTrials.length; i++) {
    const curr = sartTrials[i]!;
    if (curr.trialCondition !== 'SART_GO' || curr.rtMs === null || curr.rtMs < 100) {
      continue;
    }
    const prev = i > 0 ? sartTrials[i - 1] : undefined;
    const next = i + 1 < sartTrials.length ? sartTrials[i + 1] : undefined;

    const isPostCommissionError =
      prev?.trialCondition === 'SART_NOGO' && prev.actualResponse === 'TAP' && !prev.isAnticipatory;

    const isPostCleanGoAndNotPreNoGo =
      prev?.trialCondition === 'SART_GO' &&
      prev.isCorrect &&
      next?.trialCondition !== 'SART_NOGO';

    if (isPostCommissionError) {
      postErrorGoRts.push(curr.rtMs);
    } else if (isPostCleanGoAndNotPreNoGo) {
      baselineCleanGoRts.push(curr.rtMs);
    }
  }

  const meanPostError =
    postErrorGoRts.length > 0
      ? postErrorGoRts.reduce((a, b) => a + b, 0) / postErrorGoRts.length
      : medianGoRtMs;
  const meanBaselineGo =
    baselineCleanGoRts.length > 0
      ? baselineCleanGoRts.reduce((a, b) => a + b, 0) / baselineCleanGoRts.length
      : medianGoRtMs;

  const pesMs = Math.round(meanPostError - meanBaselineGo);
  const pesStatus = pesMs >= 10 ? 'COMPENSATED' : 'UNAWARE_AUTOPILOT';

  return {
    totalTrials: sartTrials.length,
    goTrials: goTrials.length,
    noGoTrials: noGoTrials.length,
    commissionErrors,
    commissionErrorPercent: Number(commissionErrorPercent.toFixed(1)),
    omissionErrors,
    omissionErrorPercent: Number(omissionErrorPercent.toFixed(1)),
    anticipatoryTapCount,
    preErrorSlopeMsPerTrial: Number(preErrorSlopeMsPerTrial.toFixed(1)),
    postErrorSlowingMs: pesMs,
    pesStatus,
    medianGoRtMs: Math.round(medianGoRtMs),
  };
}

export function computePvtMetrics(trials: readonly RawTrialRecord[]): PvtMetrics {
  const pvtTrials = trials.filter((t) => t.module === 'PVT_B' && !t.isCalibration);

  let falseStartCount = 0;
  let microLapseCount = 0;
  let timeoutCount = 0;
  const validRtsMs: number[] = [];

  for (const trial of pvtTrials) {
    if (trial.actualResponse === 'FALSE_START' || trial.isAnticipatory) {
      falseStartCount += 1;
      continue;
    }
    if (trial.actualResponse === 'NONE' || trial.rtMs === null || trial.rtMs > 1500) {
      timeoutCount += 1;
      microLapseCount += 1;
      validRtsMs.push(1500); // Winsorize extreme timeout for Ex-Gaussian stability
      continue;
    }
    if (trial.rtMs >= 100) {
      validRtsMs.push(trial.rtMs);
      if (trial.rtMs > 355) {
        microLapseCount += 1;
      }
    }
  }

  const medianRtMs = validRtsMs.length > 0 ? Math.round(computeMedian(validRtsMs)) : 320;
  const meanReciprocalSpeedPerSec =
    validRtsMs.length > 0
      ? validRtsMs.reduce((acc, rt) => acc + 1000 / rt, 0) / validRtsMs.length
      : 3.12;

  return {
    validTrialCount: validRtsMs.length,
    falseStartCount,
    microLapseCount,
    timeoutCount,
    medianRtMs,
    meanReciprocalSpeedPerSec: Number(meanReciprocalSpeedPerSec.toFixed(2)),
    validRtsMs,
  };
}

export function computeTaskSwitchMetrics(trials: readonly RawTrialRecord[]): TaskSwitchMetrics {
  const switchTrials = trials
    .filter((t) => t.module === 'TASK_SWITCH' && !t.isCalibration)
    .sort((a, b) => a.trialIndex - b.trialIndex);

  if (switchTrials.length === 0) {
    return {
      totalCompletedTrials: 0,
      medianRepeatRtMs: 520,
      medianSwitchRtMs: 660,
      rawSwitchDiffMs: 140,
      netSwitchCostMs: 140,
      proportionalSwitchCostPercent: 26.9,
      switchErrorCostPercent: 0,
      incongruencyCostMs: 45,
      overallAccuracyPercent: 85,
    };
  }

  const repeatCorrectRts: number[] = [];
  const switchCorrectRts: number[] = [];
  const congruentCorrectRts: number[] = [];
  const incongruentCorrectRts: number[] = [];

  let repeatTotal = 0;
  let repeatErrors = 0;
  let switchTotal = 0;
  let switchErrors = 0;
  let totalCorrect = 0;

  for (let i = 0; i < switchTrials.length; i++) {
    const curr = switchTrials[i]!;
    if (curr.isCorrect) {
      totalCorrect += 1;
    }

    // Index 0 is reference baseline trial (neither switch nor repeat)
    if (i === 0) continue;

    const prev = switchTrials[i - 1];
    const isPostErrorTrial = prev ? !prev.isCorrect : false;

    const isRepeat =
      curr.trialCondition === 'SWITCH_REPEAT_CONGRUENT' ||
      curr.trialCondition === 'SWITCH_REPEAT_INCONGRUENT';
    const isSwitch =
      curr.trialCondition === 'SWITCH_CHANGE_CONGRUENT' ||
      curr.trialCondition === 'SWITCH_CHANGE_INCONGRUENT';
    const isCongruent =
      curr.trialCondition === 'SWITCH_REPEAT_CONGRUENT' ||
      curr.trialCondition === 'SWITCH_CHANGE_CONGRUENT';

    if (isRepeat) {
      repeatTotal += 1;
      if (!curr.isCorrect) repeatErrors += 1;
      if (curr.isCorrect && !isPostErrorTrial && curr.rtMs !== null && curr.rtMs >= 100) {
        repeatCorrectRts.push(curr.rtMs);
      }
    } else if (isSwitch) {
      switchTotal += 1;
      if (!curr.isCorrect) switchErrors += 1;
      if (curr.isCorrect && !isPostErrorTrial && curr.rtMs !== null && curr.rtMs >= 100) {
        switchCorrectRts.push(curr.rtMs);
      }
    }

    if (curr.isCorrect && !isPostErrorTrial && curr.rtMs !== null && curr.rtMs >= 100) {
      if (isCongruent) {
        congruentCorrectRts.push(curr.rtMs);
      } else {
        incongruentCorrectRts.push(curr.rtMs);
      }
    }
  }

  // Fallback to unfiltered correct RTs if post-error exclusion emptied one bucket
  if (repeatCorrectRts.length === 0) {
    for (let i = 1; i < switchTrials.length; i++) {
      const c = switchTrials[i]!;
      if (
        (c.trialCondition === 'SWITCH_REPEAT_CONGRUENT' ||
          c.trialCondition === 'SWITCH_REPEAT_INCONGRUENT') &&
        c.isCorrect &&
        c.rtMs !== null
      ) {
        repeatCorrectRts.push(c.rtMs);
      }
    }
  }
  if (switchCorrectRts.length === 0) {
    for (let i = 1; i < switchTrials.length; i++) {
      const c = switchTrials[i]!;
      if (
        (c.trialCondition === 'SWITCH_CHANGE_CONGRUENT' ||
          c.trialCondition === 'SWITCH_CHANGE_INCONGRUENT') &&
        c.isCorrect &&
        c.rtMs !== null
      ) {
        switchCorrectRts.push(c.rtMs);
      }
    }
  }

  const medianRepeatRtMs =
    repeatCorrectRts.length > 0 ? computeMedian(repeatCorrectRts) : 520;
  const medianSwitchRtMs =
    switchCorrectRts.length > 0 ? computeMedian(switchCorrectRts) : medianRepeatRtMs + 140;

  const rawSwitchDiffMs = medianSwitchRtMs - medianRepeatRtMs;
  const netSwitchCostMs = Math.max(0, Math.round(rawSwitchDiffMs));
  const proportionalSwitchCostPercent =
    medianRepeatRtMs > 0 ? (netSwitchCostMs / medianRepeatRtMs) * 100 : 0;

  const switchErrRate = switchTotal > 0 ? switchErrors / switchTotal : 0;
  const repeatErrRate = repeatTotal > 0 ? repeatErrors / repeatTotal : 0;
  const switchErrorCostPercent = (switchErrRate - repeatErrRate) * 100;

  const medianCong =
    congruentCorrectRts.length > 0 ? computeMedian(congruentCorrectRts) : medianRepeatRtMs;
  const medianIncong =
    incongruentCorrectRts.length > 0 ? computeMedian(incongruentCorrectRts) : medianCong + 35;
  const incongruencyCostMs = Math.max(0, Math.round(medianIncong - medianCong));

  const overallAccuracyPercent = (totalCorrect / switchTrials.length) * 100;

  return {
    totalCompletedTrials: switchTrials.length,
    medianRepeatRtMs: Math.round(medianRepeatRtMs),
    medianSwitchRtMs: Math.round(medianSwitchRtMs),
    rawSwitchDiffMs: Math.round(rawSwitchDiffMs),
    netSwitchCostMs,
    proportionalSwitchCostPercent: Number(proportionalSwitchCostPercent.toFixed(1)),
    switchErrorCostPercent: Number(switchErrorCostPercent.toFixed(1)),
    incongruencyCostMs,
    overallAccuracyPercent: Number(overallAccuracyPercent.toFixed(1)),
  };
}

export function scoreProspectiveMemoryGate(params: {
  encodingDurationMs: number;
  gateOnsetPerfMs: number;
  firstTapTarget: 'SEAL' | 'DECOY' | 'TIMEOUT';
  selfCorrectedToSeal: boolean;
  decisionLatencyMs: number;
}): ProspectiveMemoryResult {
  const dt = Math.max(0, Math.round(params.decisionLatencyMs));

  if (params.firstTapTarget === 'TIMEOUT' || dt > 15000) {
    return {
      ...params,
      decisionLatencyMs: dt,
      status: 'FAIL_TIMEOUT',
      score: 20,
    };
  }

  if (params.firstTapTarget === 'SEAL') {
    if (dt <= 3200) {
      return {
        ...params,
        decisionLatencyMs: dt,
        status: 'PASS_DIRECT',
        score: 100,
      };
    }
    const hesitantScore = 82 - Math.min(17, Math.round((dt - 3200) / 600));
    return {
      ...params,
      decisionLatencyMs: dt,
      status: 'PASS_HESITANT',
      score: Math.max(65, Math.min(82, hesitantScore)),
    };
  }

  if (params.selfCorrectedToSeal) {
    return {
      ...params,
      decisionLatencyMs: dt,
      status: 'FAIL_SELF_CORRECTED',
      score: 45,
    };
  }

  return {
    ...params,
    decisionLatencyMs: dt,
    status: 'FAIL_DECOY',
    score: 15,
  };
}
