import { describe, expect, it } from 'vitest';
import { computeExGaussian } from '../math/exGaussian';
import { computeEzDiffusion } from '../math/ezDiffusion';
import { computePsychometricScores } from '../math/psychometrics';
import { computeTelemetryScores } from '../math/telemetry';
import {
  computeSartMetrics,
  computeTaskSwitchMetrics,
  scoreProspectiveMemoryGate,
} from '../math/batteryMetrics';
import {
  AGE_NORMATIVE_TABLE,
  buildFullCompositeReport,
  computeRci,
  normalCdf,
  synthesizeFromComponentMetrics,
} from '../math/compositeIndex';
import {
  generatePvtIsiSequenceMs,
  generateSartSequence,
  generateTaskSwitchSequence,
} from '../../battery/sequenceGenerators';
import { buildPersonalized21DayProtocol } from '../../protocol/personalizer';
import { validateAndNormalizeManualTelemetry } from '../../telemetry/manualValidator';

describe('Ex-Gaussian & Worst Performance Rule (WPR) Engine', () => {
  it('decomposes right-skewed PVT-B latencies via Method of Moments and stays invariant to constant hardware lag', () => {
    const baseRts = [242, 258, 265, 279, 294, 388, 446, 512];
    const shifted60HzRts = baseRts.map((x) => x + 45); // +45ms constant touchscreen/display lag

    const resBase = computeExGaussian(baseRts);
    const resShifted = computeExGaussian(shifted60HzRts);

    expect(resBase.usedWprFallback).toBe(false);
    expect(resBase.skewness).toBeGreaterThan(0.05);
    expect(resBase.tauEffectiveMs).toBeCloseTo(
      resBase.sdMs * Math.cbrt(resBase.skewness / 2),
      5
    );
    expect(resBase.tauEffectiveMs).toBeGreaterThan(74);
    expect(resBase.tauEffectiveMs).toBeLessThan(82);

    // Hardware lag invariance: Tau and IPS(P85-P15) must remain identical despite +45ms shift!
    expect(resShifted.tauEffectiveMs).toBeCloseTo(resBase.tauEffectiveMs, 5);
    expect(resShifted.ips85_15Ms).toBeCloseTo(resBase.ips85_15Ms, 5);
    expect(resShifted.muMs).toBeCloseTo(resBase.muMs + 45, 5);
  });

  it('activates WPR fallback without NaN when skewness <= 0.05 or sample n < 7', () => {
    // Symmetric / slightly left-skewed distribution
    const symmetricRts = [320, 340, 355, 365, 370, 380, 395, 405];
    const res = computeExGaussian(symmetricRts);

    expect(res.usedWprFallback).toBe(true);
    expect(Number.isNaN(res.tauEffectiveMs)).toBe(false);
    expect(Number.isNaN(res.sigmaMs)).toBe(false);
    expect(res.tauEffectiveMs).toBeCloseTo(0.52 * res.ips85_15Ms, 3);

    // Small sample n < 7
    const tinySample = [250, 290, 340];
    const resTiny = computeExGaussian(tinySample);
    expect(resTiny.usedWprFallback).toBe(true);
    expect(Number.isFinite(resTiny.tauEffectiveMs)).toBe(true);
  });
});

describe('EZ-Diffusion Model & Full Edge-Corrections', () => {
  it('handles Pc = 1.0, Pc = 0.5, and Pc = 0.0 without NaN or Infinity', () => {
    const rts = [280, 310, 335, 360, 390, 410];

    const perfect = computeEzDiffusion(42, 42, rts);
    expect(perfect.adjustedAccuracyPc).toBeCloseTo(1 - 1 / 84, 4);
    expect(Number.isFinite(perfect.driftRateV)).toBe(true);
    expect(perfect.driftRateV).toBeGreaterThan(0);
    expect(Number.isFinite(perfect.boundarySeparationA)).toBe(true);
    expect(perfect.nonDecisionTimeTerSec).toBeGreaterThanOrEqual(0.08);

    const chance = computeEzDiffusion(40, 20, rts);
    expect(chance.adjustedAccuracyPc).toBeCloseTo(0.5 + 1 / 160, 4);
    expect(Number.isFinite(chance.driftRateV)).toBe(true);
    expect(Number.isFinite(chance.boundarySeparationA)).toBe(true);

    const zeroAcc = computeEzDiffusion(30, 0, rts);
    expect(zeroAcc.adjustedAccuracyPc).toBeCloseTo(1 / 60, 4);
    expect(Number.isFinite(zeroAcc.driftRateV)).toBe(true);
    expect(zeroAcc.driftRateV).toBeLessThan(0);
    expect(zeroAcc.boundarySeparationA).toBeGreaterThan(0);
  });
});

describe('Telemetry, Prospective Memory & Jacobson-Truax RCI', () => {
  it('matches Profile 1 telemetry equations (VRR, UCW = 960/Pickups, NEM)', () => {
    const telemetry = computeTelemetryScores({
      dailyTotalMinutes: 340,
      shortVideoMinutes: 195,
      infiniteSocialMinutes: 75,
      instantMessagingMinutes: 40,
      highArousalGamingMinutes: 0,
      passiveLongVideoMinutes: 15,
      utilityProductivityMinutes: 15,
      dailyPickups: 142,
      post2300Minutes: 65,
      autoAdjustedTotal: false,
    });

    expect(telemetry.vrr).toBeCloseTo(0.761, 2);
    expect(telemetry.ucwMinutes).toBeCloseTo(6.76, 2);
    expect(telemetry.nem).toBeCloseTo(1.2167, 3);
    expect(telemetry.scoreTelemetry).toBeCloseTo(9.9, 1);
  });

  it('scores Prospective Memory Gate across all 5 behavioral branches', () => {
    expect(
      scoreProspectiveMemoryGate({
        encodingDurationMs: 3100,
        gateOnsetPerfMs: 1000,
        firstTapTarget: 'SEAL',
        selfCorrectedToSeal: false,
        decisionLatencyMs: 1840,
      }).score
    ).toBe(100);

    // Profile 2: 4900ms hesitant recall -> 79 points
    const hesitant = scoreProspectiveMemoryGate({
      encodingDurationMs: 2800,
      gateOnsetPerfMs: 1000,
      firstTapTarget: 'SEAL',
      selfCorrectedToSeal: false,
      decisionLatencyMs: 4900,
    });
    expect(hesitant.status).toBe('PASS_HESITANT');
    expect(hesitant.score).toBe(79);

    expect(
      scoreProspectiveMemoryGate({
        encodingDurationMs: 2600,
        gateOnsetPerfMs: 1000,
        firstTapTarget: 'DECOY',
        selfCorrectedToSeal: true,
        decisionLatencyMs: 900,
      }).score
    ).toBe(45);

    expect(
      scoreProspectiveMemoryGate({
        encodingDurationMs: 2600,
        gateOnsetPerfMs: 1000,
        firstTapTarget: 'DECOY',
        selfCorrectedToSeal: false,
        decisionLatencyMs: 1400,
      }).score
    ).toBe(15);
  });

  it('computes Jacobson-Truax RCI with practice-effect adjustment', () => {
    // Profile 1 Day 14: Baseline 26 -> Week 2 CII 48 (retestIndex = 2, practice = 2.0)
    const rci = computeRci(26, 48, 2);
    expect(rci.rciScore).toBeCloseTo(2.49, 2);
    expect(rci.classification).toBe('RELIABLE_RECOVERY');

    const stable = computeRci(60, 64, 1);
    expect(stable.classification).toBe('STABLE_VARIANCE');
  });

  it('verifies Abramowitz & Stegun normal CDF precision', () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 6);
    expect(normalCdf(1.96)).toBeCloseTo(0.975002, 5);
    expect(normalCdf(-1.96)).toBeCloseTo(0.024998, 5);
  });
});

describe('Three Reference User Profiles End-to-End Synthesis', () => {
  it('synthesizes Profile 1 (Heavy Short-Video User, Age 18-24) -> Severe Autopilot & Impulse Inhibition primary weak axis', () => {
    const psycho = computePsychometricScores({
      Q1_CFQ: 4,
      Q2_MAAS: 4,
      Q3_MMI: 3,
      Q4_ASRS: 3,
      Q5_DISC: 4,
      Q6_RES: 3,
    });
    const telemetry = computeTelemetryScores({
      dailyTotalMinutes: 340,
      shortVideoMinutes: 195,
      infiniteSocialMinutes: 75,
      instantMessagingMinutes: 40,
      highArousalGamingMinutes: 0,
      passiveLongVideoMinutes: 15,
      utilityProductivityMinutes: 15,
      dailyPickups: 142,
      post2300Minutes: 65,
      autoAdjustedTotal: false,
    });

    const report = synthesizeFromComponentMetrics({
      sessionId: 'prof1-session',
      createdAtIso: '2026-11-19T10:00:00.000Z',
      ageBracket: '18-24',
      sart: {
        totalTrials: 25,
        goTrials: 22,
        noGoTrials: 3,
        commissionErrors: 2,
        commissionErrorPercent: 66.7,
        omissionErrors: 0,
        omissionErrorPercent: 0,
        anticipatoryTapCount: 0,
        preErrorSlopeMsPerTrial: -24.5,
        postErrorSlowingMs: 8,
        pesStatus: 'UNAWARE_AUTOPILOT',
        medianGoRtMs: 282,
      },
      pvt: {
        validTrialCount: 8,
        falseStartCount: 1,
        microLapseCount: 3,
        timeoutCount: 0,
        medianRtMs: 286,
        meanReciprocalSpeedPerSec: 3.16,
        validRtsMs: [242, 258, 265, 279, 294, 388, 446, 512],
      },
      taskSwitch: {
        totalCompletedTrials: 18,
        medianRepeatRtMs: 485,
        medianSwitchRtMs: 665,
        rawSwitchDiffMs: 180,
        netSwitchCostMs: 180,
        proportionalSwitchCostPercent: 37.1,
        switchErrorCostPercent: 11.1,
        incongruencyCostMs: 55,
        overallAccuracyPercent: 77.8,
      },
      prospectiveMemory: {
        encodingDurationMs: 2700,
        gateOnsetPerfMs: 75000,
        firstTapTarget: 'DECOY',
        selfCorrectedToSeal: false,
        decisionLatencyMs: 1150,
        status: 'FAIL_DECOY',
        score: 15,
      },
      exGaussian: computeExGaussian([242, 258, 265, 279, 294, 388, 446, 512]),
      ezDiffusion: {
        driftRateV: 0.162,
        boundarySeparationA: 0.088,
        nonDecisionTimeTerSec: 0.174,
        adjustedAccuracyPc: 0.837,
        rawAccuracyPc: 0.837,
        trialCount: 43,
      },
      psychometrics: psycho,
      telemetry,
      telemetryInput: null,
      displayRefreshHz: 120,
      rawMedianRtMs: 284,
      baselineCiiForRci: null,
      retestIndex: 0,
    });

    expect(report.compositeCii).toBeLessThanOrEqual(34);
    expect(report.clinicalBand).toBe('SEVERE_AUTOPILOT_DISPERSION');
    expect(report.primaryWeakAxis).toBe('IMPULSE_INHIBITION');
  });

  it('synthesizes Profile 2 (Notification-Fragmented Knowledge Worker, Age 25-34) -> Cognitive Flexibility primary weak axis', () => {
    const psycho = computePsychometricScores({
      Q1_CFQ: 2,
      Q2_MAAS: 1,
      Q3_MMI: 4,
      Q4_ASRS: 2,
      Q5_DISC: 1,
      Q6_RES: 3,
    });
    const telemetry = computeTelemetryScores({
      dailyTotalMinutes: 230,
      shortVideoMinutes: 20,
      infiniteSocialMinutes: 10,
      instantMessagingMinutes: 145,
      highArousalGamingMinutes: 0,
      passiveLongVideoMinutes: 15,
      utilityProductivityMinutes: 40,
      dailyPickups: 136,
      post2300Minutes: 15,
      autoAdjustedTotal: false,
    });

    const report = synthesizeFromComponentMetrics({
      sessionId: 'prof2-session',
      createdAtIso: '2026-11-19T10:00:00.000Z',
      ageBracket: '25-34',
      sart: {
        totalTrials: 25,
        goTrials: 22,
        noGoTrials: 3,
        commissionErrors: 0,
        commissionErrorPercent: 0,
        omissionErrors: 0,
        omissionErrorPercent: 0,
        anticipatoryTapCount: 0,
        preErrorSlopeMsPerTrial: 4.0,
        postErrorSlowingMs: 0,
        pesStatus: 'OPTIMAL_NO_ERROR',
        medianGoRtMs: 318,
      },
      pvt: {
        validTrialCount: 8,
        falseStartCount: 0,
        microLapseCount: 1,
        timeoutCount: 0,
        medianRtMs: 295,
        meanReciprocalSpeedPerSec: 3.4,
        validRtsMs: [265, 275, 282, 290, 300, 315, 340, 395],
      },
      taskSwitch: {
        totalCompletedTrials: 18,
        medianRepeatRtMs: 490,
        medianSwitchRtMs: 728,
        rawSwitchDiffMs: 238,
        netSwitchCostMs: 238,
        proportionalSwitchCostPercent: 48.6,
        switchErrorCostPercent: 12.5,
        incongruencyCostMs: 68,
        overallAccuracyPercent: 72.2,
      },
      prospectiveMemory: {
        encodingDurationMs: 3200,
        gateOnsetPerfMs: 75000,
        firstTapTarget: 'SEAL',
        selfCorrectedToSeal: false,
        decisionLatencyMs: 4900,
        status: 'PASS_HESITANT',
        score: 79,
      },
      exGaussian: {
        meanMs: 307.8,
        sdMs: 42.1,
        skewness: 1.05,
        muMs: 243.8,
        sigmaMs: 30.2,
        tauMomMs: 64.0,
        ips85_15Ms: 118.0,
        tauEffectiveMs: 64.0,
        usedWprFallback: false,
        validCount: 8,
        cov: 0.137,
      },
      ezDiffusion: {
        driftRateV: 0.24,
        boundarySeparationA: 0.135,
        nonDecisionTimeTerSec: 0.18,
        adjustedAccuracyPc: 0.91,
        rawAccuracyPc: 0.91,
        trialCount: 43,
      },
      psychometrics: psycho,
      telemetry,
      telemetryInput: null,
      displayRefreshHz: 60,
      rawMedianRtMs: 302,
      baselineCiiForRci: null,
      retestIndex: 0,
    });

    expect(report.primaryWeakAxis).toBe('COGNITIVE_FLEXIBILITY');
    expect(report.compositeCii).toBeGreaterThanOrEqual(48);
    expect(report.compositeCii).toBeLessThanOrEqual(62);
  });

  it('synthesizes Profile 3 (High-Integrity Older Adult on 60Hz Budget Device, Age 45-54) -> High Cognitive Integrity (>= 75)', () => {
    const psycho = computePsychometricScores({
      Q1_CFQ: 1,
      Q2_MAAS: 0,
      Q3_MMI: 1,
      Q4_ASRS: 0,
      Q5_DISC: 1,
      Q6_RES: 1,
    });

    const report = synthesizeFromComponentMetrics({
      sessionId: 'prof3-session',
      createdAtIso: '2026-11-19T10:00:00.000Z',
      ageBracket: '45-54',
      sart: {
        totalTrials: 25,
        goTrials: 22,
        noGoTrials: 3,
        commissionErrors: 0,
        commissionErrorPercent: 0,
        omissionErrors: 0,
        omissionErrorPercent: 0,
        anticipatoryTapCount: 0,
        preErrorSlopeMsPerTrial: 2.0,
        postErrorSlowingMs: 0,
        pesStatus: 'OPTIMAL_NO_ERROR',
        medianGoRtMs: 362,
      },
      pvt: {
        validTrialCount: 8,
        falseStartCount: 0,
        microLapseCount: 0,
        timeoutCount: 0,
        medianRtMs: 365,
        meanReciprocalSpeedPerSec: 2.75,
        validRtsMs: [332, 340, 355, 364, 368, 378, 396, 404],
      },
      taskSwitch: {
        totalCompletedTrials: 17,
        medianRepeatRtMs: 590,
        medianSwitchRtMs: 695,
        rawSwitchDiffMs: 105,
        netSwitchCostMs: 105,
        proportionalSwitchCostPercent: 17.8,
        switchErrorCostPercent: 0,
        incongruencyCostMs: 28,
        overallAccuracyPercent: 94.1,
      },
      prospectiveMemory: {
        encodingDurationMs: 4100,
        gateOnsetPerfMs: 75000,
        firstTapTarget: 'SEAL',
        selfCorrectedToSeal: false,
        decisionLatencyMs: 1840,
        status: 'PASS_DIRECT',
        score: 100,
      },
      exGaussian: {
        meanMs: 367.1,
        sdMs: 25.4,
        skewness: 0.03,
        muMs: 335.9,
        sigmaMs: 18.0,
        tauMomMs: null,
        ips85_15Ms: 60.0,
        tauEffectiveMs: 31.2,
        usedWprFallback: true,
        validCount: 8,
        cov: 0.069,
      },
      ezDiffusion: {
        driftRateV: 0.27,
        boundarySeparationA: 0.14,
        nonDecisionTimeTerSec: 0.215,
        adjustedAccuracyPc: 0.9881,
        rawAccuracyPc: 1.0,
        trialCount: 42,
      },
      psychometrics: psycho,
      telemetry: null, // Telemetry skipped -> 78% Obj + 22% Psycho
      telemetryInput: null,
      displayRefreshHz: 60,
      rawMedianRtMs: 364,
      baselineCiiForRci: null,
      retestIndex: 0,
    });

    expect(report.compositeCii).toBeGreaterThanOrEqual(75);
    expect(report.clinicalBand).toBe('HIGH_INTEGRITY');
  });
});

describe('Psychophysical Sequence Generators, Protocol Personalizer & Telemetry Validator', () => {
  it('enforces all 4 SART pseudo-random invariants across 100 generated sequences', () => {
    for (let run = 0; run < 100; run++) {
      const seq = generateSartSequence();
      expect(seq).toHaveLength(25);

      // Rule 1: First 4 trials strictly Go
      expect(seq.slice(0, 4).every((item) => !item.isNoGo)).toBe(true);
      // Rule 2: Last 2 trials strictly Go
      expect(seq.slice(23, 25).every((item) => !item.isNoGo)).toBe(true);

      // Rule 3: Exactly 3 No-Go trials with index gap >= 5
      const noGoIndices = seq.filter((item) => item.isNoGo).map((item) => item.trialIndex);
      expect(noGoIndices).toHaveLength(3);
      expect(noGoIndices[1]! - noGoIndices[0]!).toBeGreaterThanOrEqual(5);
      expect(noGoIndices[2]! - noGoIndices[1]!).toBeGreaterThanOrEqual(5);

      // Rule 4: No consecutive duplicate digits or consecutive duplicate font sizes
      for (let i = 1; i < seq.length; i++) {
        expect(seq[i]!.digit).not.toBe(seq[i - 1]!.digit);
        expect(seq[i]!.fontSizePx).not.toBe(seq[i - 1]!.fontSizePx);
      }
    }
  });

  it('generates 8 stratified PVT-B ISIs bounded in [1500ms, 4000ms] and balanced Task-Switch sequences', () => {
    const isis = generatePvtIsiSequenceMs();
    expect(isis).toHaveLength(8);
    expect(isis.every((v) => v >= 1500 && v <= 4000)).toBe(true);

    const ts = generateTaskSwitchSequence(33);
    expect(ts).toHaveLength(33);
    const transitions = ts.slice(1);
    const switchCount = transitions.filter((x) => x.isSwitch).length;
    expect(switchCount).toBe(16);
  });

  it('computes SART Post-Error Slowing and hardware-independent Task-Switch Net Cost accurately', () => {
    const sartMetrics = computeSartMetrics([
      {
        sessionId: 's1',
        module: 'SART',
        trialIndex: 0,
        isCalibration: false,
        stimulusValue: '4',
        trialCondition: 'SART_GO',
        expectedResponse: 'TAP',
        actualResponse: 'TAP',
        isCorrect: true,
        tOnsetPerfMs: 0,
        tTouchPerfMs: 300,
        rtMs: 300,
        isAnticipatory: false,
        isMicroLapse: false,
        isOutlierTimeout: false,
        displayRefreshHz: 60,
      },
      {
        sessionId: 's1',
        module: 'SART',
        trialIndex: 1,
        isCalibration: false,
        stimulusValue: '7',
        trialCondition: 'SART_GO',
        expectedResponse: 'TAP',
        actualResponse: 'TAP',
        isCorrect: true,
        tOnsetPerfMs: 1000,
        tTouchPerfMs: 1290,
        rtMs: 290,
        isAnticipatory: false,
        isMicroLapse: false,
        isOutlierTimeout: false,
        displayRefreshHz: 60,
      },
      {
        sessionId: 's1',
        module: 'SART',
        trialIndex: 2,
        isCalibration: false,
        stimulusValue: '3',
        trialCondition: 'SART_NOGO',
        expectedResponse: 'WITHHOLD',
        actualResponse: 'TAP',
        isCorrect: false,
        tOnsetPerfMs: 2000,
        tTouchPerfMs: 2240,
        rtMs: 240,
        isAnticipatory: false,
        isMicroLapse: false,
        isOutlierTimeout: false,
        displayRefreshHz: 60,
      },
      {
        sessionId: 's1',
        module: 'SART',
        trialIndex: 3,
        isCalibration: false,
        stimulusValue: '8',
        trialCondition: 'SART_GO',
        expectedResponse: 'TAP',
        actualResponse: 'TAP',
        isCorrect: true,
        tOnsetPerfMs: 3000,
        tTouchPerfMs: 3360,
        rtMs: 360,
        isAnticipatory: false,
        isMicroLapse: false,
        isOutlierTimeout: false,
        displayRefreshHz: 60,
      },
    ]);
    expect(sartMetrics.commissionErrors).toBe(1);
    expect(sartMetrics.pesStatus).toBe('COMPENSATED');

    const switchMetrics = computeTaskSwitchMetrics([
      {
        sessionId: 's1',
        module: 'TASK_SWITCH',
        trialIndex: 0,
        isCalibration: false,
        stimulusValue: '2',
        trialCondition: 'SWITCH_REPEAT_INCONGRUENT',
        activeRule: 'PARITY',
        expectedResponse: 'RIGHT',
        actualResponse: 'RIGHT',
        isCorrect: true,
        tOnsetPerfMs: 0,
        tTouchPerfMs: 500,
        rtMs: 500,
        isAnticipatory: false,
        isMicroLapse: false,
        isOutlierTimeout: false,
        displayRefreshHz: 60,
      },
      {
        sessionId: 's1',
        module: 'TASK_SWITCH',
        trialIndex: 1,
        isCalibration: false,
        stimulusValue: '4',
        trialCondition: 'SWITCH_REPEAT_INCONGRUENT',
        activeRule: 'PARITY',
        expectedResponse: 'RIGHT',
        actualResponse: 'RIGHT',
        isCorrect: true,
        tOnsetPerfMs: 1000,
        tTouchPerfMs: 1490,
        rtMs: 490,
        isAnticipatory: false,
        isMicroLapse: false,
        isOutlierTimeout: false,
        displayRefreshHz: 60,
      },
      {
        sessionId: 's1',
        module: 'TASK_SWITCH',
        trialIndex: 2,
        isCalibration: false,
        stimulusValue: '7',
        trialCondition: 'SWITCH_CHANGE_INCONGRUENT',
        activeRule: 'MAGNITUDE',
        expectedResponse: 'RIGHT',
        actualResponse: 'RIGHT',
        isCorrect: true,
        tOnsetPerfMs: 2000,
        tTouchPerfMs: 2650,
        rtMs: 650,
        isAnticipatory: false,
        isMicroLapse: false,
        isOutlierTimeout: false,
        displayRefreshHz: 60,
      },
    ]);
    expect(switchMetrics.netSwitchCostMs).toBe(160);
  });

  it('personalizes 21-day protocol (+33% dose) and reconciles manual telemetry sub-totals', () => {
    const days = buildPersonalized21DayProtocol('IMPULSE_INHIBITION');
    expect(days).toHaveLength(21);
    const day2 = days.find((d) => d.dayNumber === 2)!;
    expect(day2.assignedExerciseType).toBe('ANTI_SACCADE');
    expect(day2.isBoostedByWeakAxis).toBe(true);
    expect(day2.targetDoseValue).toBe(32); // 24 * 1.33 rounded

    const reconciled = validateAndNormalizeManualTelemetry({
      dailyTotalMinutes: 120,
      shortVideoMinutes: 90,
      infiniteSocialMinutes: 60,
      highArousalGamingMinutes: 30,
      dailyPickups: 110,
      post2300Minutes: 25,
    });
    expect(reconciled.autoAdjustedTotal).toBe(true);
    expect(reconciled.dailyTotalMinutes).toBe(180);
  });
});

describe('F9 Composite Index Calibration, Age Norms & Edge-Case Safety', () => {
  it('handles normalCdf non-finite inputs (+/-Infinity and NaN) cleanly', () => {
    expect(normalCdf(Infinity)).toBe(1);
    expect(normalCdf(-Infinity)).toBe(0);
    expect(normalCdf(NaN)).toBe(0.5);
  });

  it('standardizes age brackets without double-counting age in agePercentile', () => {
    const brackets = ['18-24', '25-34', '35-44', '45-54', '55+'] as const;
    const psycho = computePsychometricScores({
      Q1_CFQ: 2,
      Q2_MAAS: 2,
      Q3_MMI: 2,
      Q4_ASRS: 2,
      Q5_DISC: 2,
      Q6_RES: 2,
    });

    // When age-normed metrics equal each bracket's exact mean (Z = 0), CII & agePercentile stay identical
    const zZeroResults = brackets.map((bracket) => {
      const n = AGE_NORMATIVE_TABLE[bracket];
      return synthesizeFromComponentMetrics({
        sessionId: `norm-${bracket}`,
        createdAtIso: '2026-11-20T12:00:00.000Z',
        ageBracket: bracket,
        sart: {
          totalTrials: 25,
          goTrials: 22,
          noGoTrials: 3,
          commissionErrors: 1,
          commissionErrorPercent: n.sartCommMean,
          omissionErrors: 0,
          omissionErrorPercent: 0,
          anticipatoryTapCount: 0,
          preErrorSlopeMsPerTrial: 0,
          postErrorSlowingMs: 55,
          pesStatus: 'COMPENSATED',
          medianGoRtMs: 320,
        },
        pvt: {
          validTrialCount: 8,
          falseStartCount: 0,
          microLapseCount: 1,
          timeoutCount: 0,
          medianRtMs: 295,
          meanReciprocalSpeedPerSec: 3.3,
          validRtsMs: [260, 270, 280, 290, 300, 310, 330, 380],
        },
        taskSwitch: {
          totalCompletedTrials: 18,
          medianRepeatRtMs: 500,
          medianSwitchRtMs: 500 + n.switchCostMean,
          rawSwitchDiffMs: n.switchCostMean,
          netSwitchCostMs: n.switchCostMean,
          proportionalSwitchCostPercent: 25,
          switchErrorCostPercent: 5,
          incongruencyCostMs: 35,
          overallAccuracyPercent: 85,
        },
        prospectiveMemory: {
          encodingDurationMs: 2800,
          gateOnsetPerfMs: 1000,
          firstTapTarget: 'SEAL',
          selfCorrectedToSeal: false,
          decisionLatencyMs: 4900,
          status: 'PASS_HESITANT',
          score: 79,
        },
        exGaussian: {
          meanMs: 300,
          sdMs: 40,
          skewness: 1.0,
          muMs: 235,
          sigmaMs: 28,
          tauMomMs: n.pvtTauMean,
          ips85_15Ms: 110,
          tauEffectiveMs: n.pvtTauMean,
          usedWprFallback: false,
          validCount: 8,
          cov: 0.13,
        },
        ezDiffusion: {
          driftRateV: n.ezDriftMean,
          boundarySeparationA: 0.125,
          nonDecisionTimeTerSec: 0.18,
          adjustedAccuracyPc: 0.88,
          rawAccuracyPc: 0.88,
          trialCount: 43,
        },
        psychometrics: psycho,
        telemetry: null,
        telemetryInput: null,
        displayRefreshHz: 60,
        rawMedianRtMs: 300,
        baselineCiiForRci: null,
        retestIndex: 0,
      });
    });

    const firstCii = zZeroResults[0]!.compositeCii;
    const firstPct = zZeroResults[0]!.agePercentile;
    for (const res of zZeroResults) {
      expect(res.compositeCii).toBe(firstCii);
      expect(res.agePercentile).toBe(firstPct);
      expect(res.agePercentile).toBeGreaterThanOrEqual(1);
      expect(res.agePercentile).toBeLessThanOrEqual(99);
    }
  });

  it('prevents empty-trial score inflation and NaN corruption in buildFullCompositeReport', () => {
    const psycho = computePsychometricScores({
      Q1_CFQ: 2,
      Q2_MAAS: 2,
      Q3_MMI: 2,
      Q4_ASRS: 2,
      Q5_DISC: 2,
      Q6_RES: 2,
    });

    const emptyReport = buildFullCompositeReport({
      sessionId: 'empty-ses',
      createdAtIso: '2026-11-20T12:00:00.000Z',
      ageBracket: '25-34',
      rawTrials: [],
      prospectiveMemory: {
        encodingDurationMs: 2500,
        gateOnsetPerfMs: 1000,
        firstTapTarget: 'TIMEOUT',
        selfCorrectedToSeal: false,
        decisionLatencyMs: 15001,
        status: 'FAIL_TIMEOUT',
        score: 20,
      },
      psychometrics: psycho,
      telemetry: null,
      telemetryInput: null,
      baselineCiiForRci: null,
      retestIndex: 0,
    });

    expect(Number.isFinite(emptyReport.compositeCii)).toBe(true);
    expect(Number.isFinite(emptyReport.agePercentile)).toBe(true);
    expect(emptyReport.ezDiffusion.trialCount).toBe(0);
    expect(emptyReport.ezDiffusion.driftRateV).toBe(0);
    // Neutralized empty SART/PVT scores must NOT inflate to 80+
    expect(emptyReport.axes.inhib.objectiveScore).toBeLessThan(60);
    expect(emptyReport.axes.vigil.objectiveScore).toBeLessThan(60);

    // Aligns isDeviated with displayed Math.round(finalScore) < 50
    for (const axis of Object.values(emptyReport.axes)) {
      expect(axis.isDeviated).toBe(axis.finalScore < 50);
    }

    // NaN resilience
    const nanReport = synthesizeFromComponentMetrics({
      ...emptyReport,
      createdAtIso: '2026-11-20T12:00:00.000Z',
      ageBracket: '25-34',
      exGaussian: { ...emptyReport.exGaussian, tauEffectiveMs: NaN },
      ezDiffusion: { ...emptyReport.ezDiffusion, driftRateV: NaN, boundarySeparationA: NaN },
      baselineCiiForRci: null,
      retestIndex: 0,
    });
    expect(Number.isFinite(nanReport.compositeCii)).toBe(true);
    expect(Number.isFinite(nanReport.agePercentile)).toBe(true);
  });

  it('scores SART No-Go taps in 950–1000ms consistently as commission errors', () => {
    const metrics = computeSartMetrics([
      {
        sessionId: 'sart-975',
        module: 'SART',
        trialIndex: 0,
        isCalibration: false,
        stimulusValue: '4',
        trialCondition: 'SART_GO',
        expectedResponse: 'TAP',
        actualResponse: 'TAP',
        isCorrect: true,
        tOnsetPerfMs: 0,
        tTouchPerfMs: 975,
        rtMs: 975,
        isAnticipatory: false,
        isMicroLapse: false,
        isOutlierTimeout: false,
        displayRefreshHz: 60,
      },
      {
        sessionId: 'sart-975',
        module: 'SART',
        trialIndex: 1,
        isCalibration: false,
        stimulusValue: '3',
        trialCondition: 'SART_NOGO',
        expectedResponse: 'WITHHOLD',
        actualResponse: 'TAP',
        isCorrect: false,
        tOnsetPerfMs: 1000,
        tTouchPerfMs: 1975,
        rtMs: 975,
        isAnticipatory: false,
        isMicroLapse: false,
        isOutlierTimeout: false,
        displayRefreshHz: 60,
      },
    ]);

    expect(metrics.commissionErrors).toBe(1);
    expect(metrics.commissionErrorPercent).toBe(100);
    expect(metrics.omissionErrors).toBe(0);
    expect(metrics.medianGoRtMs).toBe(975);
  });
});
