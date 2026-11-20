import type { EzDiffusionResult } from '../../types/scoring';

const EZ_SCALE_S = 0.1;
const EZ_SCALE_S2 = 0.01;

/**
 * EZ-Diffusion Decision Model (Wagenmakers, van der Maas & Grasman, 2007)
 * with complete edge-corrections for Pc = 1.0, Pc = 0.5, and Pc = 0.0.
 */
export function computeEzDiffusion(
  totalTrials: number,
  correctCount: number,
  correctRtsMs: readonly number[]
): EzDiffusionResult {
  if (!Number.isFinite(totalTrials) || totalTrials <= 0) {
    return {
      driftRateV: 0,
      boundarySeparationA: 0.125,
      nonDecisionTimeTerSec: 0.2,
      adjustedAccuracyPc: 0.5,
      rawAccuracyPc: 0,
      trialCount: 0,
    };
  }
  const n = Math.max(1, Math.round(totalTrials));
  const clampedCorrect = Math.max(0, Math.min(n, Math.round(correctCount)));
  const rawPc = clampedCorrect / n;

  // Full Edge-Correction
  let pcAdj: number;
  if (rawPc >= 1.0 - 1e-9) {
    pcAdj = 1 - 1 / (2 * n);
  } else if (rawPc <= 1e-9) {
    pcAdj = 1 / (2 * n);
  } else if (Math.abs(rawPc - 0.5) < 1e-6) {
    pcAdj = 0.5 + 1 / (4 * n);
  } else {
    pcAdj = rawPc;
  }

  // Numerical safety clamp for degenerate N=1 case
  pcAdj = Math.max(0.01, Math.min(0.99, pcAdj));
  if (Math.abs(pcAdj - 0.5) < 1e-4) {
    pcAdj = 0.505;
  }

  const validRts = correctRtsMs.filter((rt) => Number.isFinite(rt) && rt >= 100);
  let mrtSec = 0.38;
  let vrtSec2 = 0.012;

  if (validRts.length >= 1) {
    const meanMs = validRts.reduce((acc, x) => acc + x, 0) / validRts.length;
    mrtSec = meanMs / 1000;
    if (validRts.length >= 2) {
      const varMs2 =
        validRts.reduce((acc, x) => acc + (x - meanMs) ** 2, 0) / (validRts.length - 1);
      vrtSec2 = Math.max(1e-5, varMs2 / 1_000_000);
    }
  }

  const logit = Math.log(pcAdj / (1 - pcAdj));
  const sign = pcAdj - 0.5 >= 0 ? 1 : -1;
  const innerNumerator = logit * (logit * pcAdj ** 2 - logit * pcAdj + pcAdj - 0.5);
  const fourthRootTerm = Math.pow(Math.max(1e-12, innerNumerator / vrtSec2), 0.25);

  const driftRateV = sign * EZ_SCALE_S * fourthRootTerm;
  const safeV = Math.abs(driftRateV) < 1e-5 ? sign * 1e-5 : driftRateV;
  const boundarySeparationA = (EZ_SCALE_S2 * logit) / safeV;

  const y = (-safeV * boundarySeparationA) / EZ_SCALE_S2;
  const expY = Math.exp(Math.max(-50, Math.min(50, y)));
  const mdt = (boundarySeparationA / (2 * safeV)) * ((1 - expY) / (1 + expY));
  const nonDecisionTimeTerSec = Math.max(0.08, mrtSec - mdt);

  return {
    driftRateV: Number(driftRateV.toFixed(4)),
    boundarySeparationA: Number(boundarySeparationA.toFixed(4)),
    nonDecisionTimeTerSec: Number(nonDecisionTimeTerSec.toFixed(4)),
    adjustedAccuracyPc: Number(pcAdj.toFixed(4)),
    rawAccuracyPc: Number(rawPc.toFixed(4)),
    trialCount: n,
  };
}
