import type { ExGaussianResult } from '../../types/scoring';

/**
 * Hyndman-Fan Type 7 linear quantile estimator on an ascending-sorted array.
 */
export function computeSortedQuantile(sorted: readonly number[], p: number): number {
  const n = sorted.length;
  if (n === 0) return 0;
  if (n === 1) return sorted[0]!;
  const clampedP = Math.max(0, Math.min(1, p));
  const index = (n - 1) * clampedP;
  const lo = Math.floor(index);
  const hi = Math.ceil(index);
  const frac = index - lo;
  return sorted[lo]! + frac * (sorted[hi]! - sorted[lo]!);
}

export function computeMedian(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return computeSortedQuantile(sorted, 0.5);
}

/**
 * Ex-Gaussian Decomposition (Ratcliff, 1979; Leth-Steensen et al., 2000)
 * with Worst Performance Rule (IPS = P85 - P15; Larson & Alderton, 1990) automatic fallback
 * when sample size n < 7, skewness <= 0.05, skewness >= 2.0, or tau_MoM > 0.95 * S.
 */
export function computeExGaussian(rawRtsMs: readonly number[]): ExGaussianResult {
  // Filter physiological range >= 100ms and Winsorize right tail at 1500ms
  const sanitized = rawRtsMs
    .filter((v) => Number.isFinite(v) && v >= 100)
    .map((v) => Math.min(1500, v));

  const n = sanitized.length;
  if (n === 0) {
    return {
      meanMs: 350,
      sdMs: 80,
      skewness: 0,
      muMs: 280,
      sigmaMs: 50,
      tauMomMs: null,
      ips85_15Ms: 135,
      tauEffectiveMs: 70.2,
      usedWprFallback: true,
      validCount: 0,
      cov: 0.229,
    };
  }

  if (n === 1) {
    const val = sanitized[0]!;
    return {
      meanMs: val,
      sdMs: 0,
      skewness: 0,
      muMs: Math.max(100, val),
      sigmaMs: 10,
      tauMomMs: null,
      ips85_15Ms: 0,
      tauEffectiveMs: 24,
      usedWprFallback: true,
      validCount: 1,
      cov: 0,
    };
  }

  const sorted = [...sanitized].sort((a, b) => a - b);
  const sum = sanitized.reduce((acc, x) => acc + x, 0);
  const meanMs = sum / n;

  const sumSqDiff = sanitized.reduce((acc, x) => acc + (x - meanMs) ** 2, 0);
  const variance = sumSqDiff / (n - 1);
  const sdMs = Math.sqrt(Math.max(0, variance));
  const cov = meanMs > 0 ? sdMs / meanMs : 0;

  const p15 = computeSortedQuantile(sorted, 0.15);
  const p85 = computeSortedQuantile(sorted, 0.85);
  const ips85_15Ms = Math.max(0, p85 - p15);

  let skewness = 0;
  if (n >= 3 && sdMs > 1e-6) {
    const sumCubedZ = sanitized.reduce((acc, x) => acc + ((x - meanMs) / sdMs) ** 3, 0);
    skewness = (n / ((n - 1) * (n - 2))) * sumCubedZ;
  }

  const canUseMom = n >= 7 && skewness > 0.05 && skewness < 2.0 && sdMs > 1e-6;
  if (canUseMom) {
    const tauMom = sdMs * Math.cbrt(skewness / 2);
    if (tauMom <= 0.95 * sdMs && Number.isFinite(tauMom) && tauMom > 0) {
      const muMs = Math.max(100, meanMs - tauMom);
      const sigmaMs = Math.sqrt(Math.max(sdMs ** 2 - tauMom ** 2, (0.1 * sdMs) ** 2));
      return {
        meanMs,
        sdMs,
        skewness,
        muMs,
        sigmaMs,
        tauMomMs: tauMom,
        ips85_15Ms,
        tauEffectiveMs: tauMom,
        usedWprFallback: false,
        validCount: n,
        cov,
      };
    }
  }

  // Worst Performance Rule (WPR) Fallback: 0.52 * (P85 - P15)
  const tauWpr = Math.max(8, 0.52 * ips85_15Ms);
  const muFallback = Math.max(100, meanMs - tauWpr);
  const minSigmaFloor = Math.max(5, 0.1 * sdMs);
  const sigmaFallback = Math.sqrt(Math.max(sdMs ** 2 - tauWpr ** 2, minSigmaFloor ** 2));

  return {
    meanMs,
    sdMs,
    skewness,
    muMs: muFallback,
    sigmaMs: sigmaFallback,
    tauMomMs: null,
    ips85_15Ms,
    tauEffectiveMs: tauWpr,
    usedWprFallback: true,
    validCount: n,
    cov,
  };
}
