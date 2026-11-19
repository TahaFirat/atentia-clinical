import { computeExGaussian } from '../engine/math/exGaussian';
import { synthesizeFromComponentMetrics } from '../engine/math/compositeIndex';
import { computePsychometricScores } from '../engine/math/psychometrics';
import { computeTelemetryScores } from '../engine/math/telemetry';
import { buildPersonalized21DayProtocol } from '../protocol/personalizer';
import type {
  AssessmentSessionRecord,
  PsychometricResponses,
  UserProfileRecord,
} from '../types/scoring';
import type { ExerciseSessionRecord, ProtocolDayRecord } from '../types/protocol';

export type CaptureSceneKey =
  | '01_welcome_lab'
  | '02_active_sart_switch'
  | '03_integrity_report'
  | '04_protocol_exercise'
  | '05_rci_chart'
  | '06_paywall_review';

export function buildCaptureFixtureData(locale: 'tr' | 'en'): {
  profile: UserProfileRecord;
  sessions: AssessmentSessionRecord[];
  protocolDays: ProtocolDayRecord[];
  exerciseHistory: ExerciseSessionRecord[];
} {
  const basePsycho: PsychometricResponses = {
    Q1_CFQ: 3,
    Q2_MAAS: 4,
    Q3_MMI: 3,
    Q4_ASRS: 2,
    Q5_DISC: 3,
    Q6_RES: 3,
  };

  const telInput = {
    dailyTotalMinutes: 275,
    shortVideoMinutes: 115,
    infiniteSocialMinutes: 65,
    instantMessagingMinutes: 45,
    highArousalGamingMinutes: 0,
    passiveLongVideoMinutes: 20,
    utilityProductivityMinutes: 30,
    dailyPickups: 118,
    post2300Minutes: 45,
    autoAdjustedTotal: false,
  };
  const telComputed = computeTelemetryScores(telInput);

  const s0Report = synthesizeFromComponentMetrics({
    sessionId: '8f2a-base',
    createdAtIso: '2026-11-01T09:30:00.000Z',
    ageBracket: '25-34',
    sart: {
      totalTrials: 25,
      goTrials: 22,
      noGoTrials: 3,
      commissionErrors: 2,
      commissionErrorPercent: 66.7,
      omissionErrors: 0,
      omissionErrorPercent: 0,
      anticipatoryTapCount: 0,
      preErrorSlopeMsPerTrial: -21.5,
      postErrorSlowingMs: 12,
      pesStatus: 'COMPENSATED',
      medianGoRtMs: 284,
    },
    pvt: {
      validTrialCount: 8,
      falseStartCount: 1,
      microLapseCount: 2,
      timeoutCount: 0,
      medianRtMs: 286,
      meanReciprocalSpeedPerSec: 3.31,
      validRtsMs: [244, 256, 268, 281, 292, 374, 428, 486],
    },
    taskSwitch: {
      totalCompletedTrials: 19,
      medianRepeatRtMs: 492,
      medianSwitchRtMs: 676,
      rawSwitchDiffMs: 184,
      netSwitchCostMs: 184,
      proportionalSwitchCostPercent: 37.4,
      switchErrorCostPercent: 10.5,
      incongruencyCostMs: 52,
      overallAccuracyPercent: 84.2,
    },
    prospectiveMemory: {
      encodingDurationMs: 3100,
      gateOnsetPerfMs: 75000,
      firstTapTarget: 'DECOY',
      selfCorrectedToSeal: false,
      decisionLatencyMs: 1180,
      status: 'FAIL_DECOY',
      score: 15,
    },
    exGaussian: computeExGaussian([244, 256, 268, 281, 292, 374, 428, 486]),
    ezDiffusion: {
      driftRateV: 0.168,
      boundarySeparationA: 0.094,
      nonDecisionTimeTerSec: 0.178,
      adjustedAccuracyPc: 0.841,
      rawAccuracyPc: 0.841,
      trialCount: 44,
    },
    psychometrics: computePsychometricScores(basePsycho),
    telemetry: telComputed,
    telemetryInput: telInput,
    displayRefreshHz: 120,
    rawMedianRtMs: 284,
    baselineCiiForRci: null,
    retestIndex: 0,
  });

  const makeFollowup = (
    idx: number,
    dateIso: string,
    commErr: number,
    tauRts: number[],
    switchCost: number,
    pmScore: number,
    driftV: number
  ): AssessmentSessionRecord => {
    const improvedPsycho: PsychometricResponses = {
      Q1_CFQ: Math.max(0, 3 - idx) as 0 | 1 | 2 | 3,
      Q2_MAAS: Math.max(1, 4 - idx) as 1 | 2 | 3,
      Q3_MMI: Math.max(1, 3 - idx) as 1 | 2 | 3,
      Q4_ASRS: 1,
      Q5_DISC: Math.max(1, 3 - idx) as 1 | 2 | 3,
      Q6_RES: 1,
    };
    const rep = synthesizeFromComponentMetrics({
      sessionId: `8f2a-w${idx}`,
      createdAtIso: dateIso,
      ageBracket: '25-34',
      sart: {
        totalTrials: 25,
        goTrials: 22,
        noGoTrials: 3,
        commissionErrors: commErr,
        commissionErrorPercent: Number(((commErr / 3) * 100).toFixed(1)),
        omissionErrors: 0,
        omissionErrorPercent: 0,
        anticipatoryTapCount: 0,
        preErrorSlopeMsPerTrial: -4.0,
        postErrorSlowingMs: commErr === 0 ? 0 : 48,
        pesStatus: commErr === 0 ? 'OPTIMAL_NO_ERROR' : 'COMPENSATED',
        medianGoRtMs: 298,
      },
      pvt: {
        validTrialCount: 8,
        falseStartCount: 0,
        microLapseCount: idx >= 2 ? 0 : 1,
        timeoutCount: 0,
        medianRtMs: 274,
        meanReciprocalSpeedPerSec: 3.65,
        validRtsMs: tauRts,
      },
      taskSwitch: {
        totalCompletedTrials: 20,
        medianRepeatRtMs: 480,
        medianSwitchRtMs: 480 + switchCost,
        rawSwitchDiffMs: switchCost,
        netSwitchCostMs: switchCost,
        proportionalSwitchCostPercent: Number(((switchCost / 480) * 100).toFixed(1)),
        switchErrorCostPercent: 0,
        incongruencyCostMs: 32,
        overallAccuracyPercent: 92.5,
      },
      prospectiveMemory: {
        encodingDurationMs: 3200,
        gateOnsetPerfMs: 75000,
        firstTapTarget: 'SEAL',
        selfCorrectedToSeal: false,
        decisionLatencyMs: 1920,
        status: 'PASS_DIRECT',
        score: pmScore,
      },
      exGaussian: computeExGaussian(tauRts),
      ezDiffusion: {
        driftRateV: driftV,
        boundarySeparationA: 0.134,
        nonDecisionTimeTerSec: 0.182,
        adjustedAccuracyPc: 0.94,
        rawAccuracyPc: 0.94,
        trialCount: 45,
      },
      psychometrics: computePsychometricScores(improvedPsycho),
      telemetry: null,
      telemetryInput: null,
      displayRefreshHz: 120,
      rawMedianRtMs: 276,
      baselineCiiForRci: s0Report.compositeCii,
      retestIndex: idx,
    });

    return {
      sessionId: rep.sessionId,
      createdAtEpochMs: new Date(dateIso).getTime(),
      createdAtIso: dateIso,
      weekIndex: idx,
      retestIndex: idx,
      ageBracket: '25-34',
      compositeCii: rep.compositeCii,
      primaryWeakAxis: rep.primaryWeakAxis,
      telemetrySkipped: true,
      psychometricResponses: improvedPsycho,
      report: rep,
    };
  };

  const baselineRecord: AssessmentSessionRecord = {
    sessionId: s0Report.sessionId,
    createdAtEpochMs: new Date('2026-11-01T09:30:00.000Z').getTime(),
    createdAtIso: '2026-11-01T09:30:00.000Z',
    weekIndex: 0,
    retestIndex: 0,
    ageBracket: '25-34',
    compositeCii: s0Report.compositeCii,
    primaryWeakAxis: s0Report.primaryWeakAxis,
    telemetrySkipped: false,
    psychometricResponses: basePsycho,
    report: s0Report,
  };

  const w1 = makeFollowup(
    1,
    '2026-11-08T09:30:00.000Z',
    1,
    [248, 258, 266, 274, 282, 298, 336, 372],
    148,
    82,
    0.215
  );
  const w2 = makeFollowup(
    2,
    '2026-11-15T09:30:00.000Z',
    0,
    [245, 252, 260, 268, 275, 284, 304, 328],
    122,
    100,
    0.255
  );
  const w3 = makeFollowup(
    3,
    '2026-11-19T09:30:00.000Z',
    0,
    [242, 249, 256, 262, 268, 276, 290, 308],
    104,
    100,
    0.285
  );

  const days = buildPersonalized21DayProtocol('IMPULSE_INHIBITION').map((d) =>
    d.dayNumber <= 4
      ? {
          ...d,
          exerciseCompleted: true,
          behavioralTaskCompleted: true,
          isCompleted: true,
          completedAtEpochMs: Date.now() - (5 - d.dayNumber) * 86400000,
        }
      : d
  );

  const profile: UserProfileRecord = {
    id: 'primary_user',
    ageBracket: '25-34',
    locale,
    theme: 'light',
    notificationsEnabled: true,
    protocolStartedAtEpochMs: new Date('2026-11-01T10:00:00.000Z').getTime(),
    primaryWeakAxis: 'IMPULSE_INHIBITION',
    baselineSessionId: baselineRecord.sessionId,
    latestSessionId: w3.sessionId,
    createdAtIso: '2026-11-01T09:30:00.000Z',
    focusGoal: 'REDUCE_SCROLLING',
    totalXp: 1180,
    currentStreak: 5,
    unlockedWorkoutDay: 5,
    gameLevels: {
      SCHULTE_GRID: 4,
      STROOP_CLASH: 5,
      MEMORY_MATRIX: 4,
      SEQUENCE_TRAIL: 3,
      FLANKER_SWARM: 4,
      ODD_ONE_OUT: 3,
      PATH_FINDER: 4,
      COLOR_CASCADE: 3,
      DIGIT_SPAN: 4,
      PERIPHERAL_RADAR: 3,
    },
    gameHighScores: {
      SCHULTE_GRID: 940,
      STROOP_CLASH: 1120,
      MEMORY_MATRIX: 780,
      PATH_FINDER: 890,
      DIGIT_SPAN: 960,
    },
  };

  const exerciseHistory: ExerciseSessionRecord[] = [
    {
      id: 'ex-seed-1',
      dayNumber: 4,
      exerciseType: 'STROOP_CLASH',
      durationSec: 45,
      primaryScorePercent: 94,
      metrics: { score: 1120 },
      completedAtEpochMs: Date.now() - 86400000,
    },
    {
      id: 'ex-seed-2',
      dayNumber: 4,
      exerciseType: 'SCHULTE_GRID',
      durationSec: 42,
      primaryScorePercent: 91,
      metrics: { score: 940 },
      completedAtEpochMs: Date.now() - 90000000,
    },
    {
      id: 'ex-seed-3',
      dayNumber: 3,
      exerciseType: 'MEMORY_MATRIX',
      durationSec: 48,
      primaryScorePercent: 89,
      metrics: { score: 780 },
      completedAtEpochMs: Date.now() - 172800000,
    },
  ];

  return {
    profile,
    sessions: [baselineRecord, w1, w2, w3],
    protocolDays: days,
    exerciseHistory,
  };
}
