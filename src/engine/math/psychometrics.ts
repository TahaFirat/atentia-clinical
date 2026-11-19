import type {
  LikertValue,
  PsychometricAxisScores,
  PsychometricResponses,
} from '../../types/scoring';

export function normalizeLikertItem(value: LikertValue): number {
  const clamped = Math.max(0, Math.min(4, value));
  return 100 * (1 - clamped / 4);
}

/**
 * Computes the 4 domain psychometric sub-scores (0 - 100) from the 6 calibrated items.
 * Higher score = higher cognitive integrity.
 */
export function computePsychometricScores(
  responses: PsychometricResponses
): PsychometricAxisScores {
  const q1 = normalizeLikertItem(responses.Q1_CFQ);
  const q2 = normalizeLikertItem(responses.Q2_MAAS);
  const q3 = normalizeLikertItem(responses.Q3_MMI);
  const q4 = normalizeLikertItem(responses.Q4_ASRS);
  const q5 = normalizeLikertItem(responses.Q5_DISC);
  const q6 = normalizeLikertItem(responses.Q6_RES);

  return {
    inhib: 0.5 * q2 + 0.5 * q5,
    vigil: q4,
    switchAxis: q3,
    memory: 0.5 * q1 + 0.5 * q6,
  };
}
