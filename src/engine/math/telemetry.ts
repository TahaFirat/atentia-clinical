import type { TelemetryComputedResult, TelemetryInputData } from '../../types/scoring';

function clamp(min: number, max: number, value: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Computes Variable-Reward Ratio (VRR), Uninterrupted Cognitive Window (UCW = 960 / Pickups),
 * Nocturnal Exposure Multiplier (NEM), and fused Telemetry Integrity Score (0 - 100).
 */
export function computeTelemetryScores(input: TelemetryInputData): TelemetryComputedResult {
  const denominator = Math.max(input.dailyTotalMinutes, 15);
  const weightedRewardMinutes =
    1.0 * Math.max(0, input.shortVideoMinutes) +
    0.85 * Math.max(0, input.infiniteSocialMinutes) +
    0.75 * Math.max(0, input.highArousalGamingMinutes);

  const vrr = Math.min(1.0, weightedRewardMinutes / denominator);
  const scoreVrr = Math.max(0, 100 * (1 - 1.15 * vrr));

  const ucwMinutes = 960 / Math.max(input.dailyPickups, 1);
  const scoreUcw = clamp(0, 100, ((ucwMinutes - 4) / (28 - 4)) * 100);

  const nem = 1.0 + Math.min(0.3, 0.3 * (Math.max(0, input.post2300Minutes) / 90));
  const scoreTelemetry = clamp(0, 100, (0.55 * scoreVrr + 0.45 * scoreUcw) / nem);

  return {
    vrr: Number(vrr.toFixed(4)),
    scoreVrr: Number(scoreVrr.toFixed(2)),
    ucwMinutes: Number(ucwMinutes.toFixed(2)),
    scoreUcw: Number(scoreUcw.toFixed(2)),
    nem: Number(nem.toFixed(4)),
    scoreTelemetry: Number(scoreTelemetry.toFixed(2)),
  };
}
