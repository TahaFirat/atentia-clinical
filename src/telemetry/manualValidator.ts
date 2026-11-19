import type { TelemetryInputData } from '../types/scoring';

function clampInt(min: number, max: number, raw: number): number {
  if (!Number.isFinite(raw)) return min;
  return Math.max(min, Math.min(max, Math.round(raw)));
}

export interface RawManualTelemetryDraft {
  dailyTotalMinutes: number;
  shortVideoMinutes: number;
  infiniteSocialMinutes: number;
  instantMessagingMinutes?: number;
  highArousalGamingMinutes: number;
  passiveLongVideoMinutes?: number;
  utilityProductivityMinutes?: number;
  dailyPickups: number;
  post2300Minutes: number;
}

/**
 * Deterministic Offline Clinical Manual Telemetry Validator.
 * Automatically reconciles dailyTotalMinutes if sub-category sum exceeds entered total.
 */
export function validateAndNormalizeManualTelemetry(
  draft: RawManualTelemetryDraft
): TelemetryInputData {
  const shortVideoMinutes = clampInt(0, 960, draft.shortVideoMinutes);
  const infiniteSocialMinutes = clampInt(0, 960, draft.infiniteSocialMinutes);
  const highArousalGamingMinutes = clampInt(0, 960, draft.highArousalGamingMinutes);
  const instantMessagingMinutes = clampInt(0, 960, draft.instantMessagingMinutes ?? 0);
  const passiveLongVideoMinutes = clampInt(0, 960, draft.passiveLongVideoMinutes ?? 0);

  let dailyTotalMinutes = clampInt(15, 1140, draft.dailyTotalMinutes);
  const coreCategorySum =
    shortVideoMinutes + infiniteSocialMinutes + highArousalGamingMinutes;

  let autoAdjustedTotal = false;
  if (coreCategorySum > dailyTotalMinutes) {
    dailyTotalMinutes = Math.min(1140, coreCategorySum);
    autoAdjustedTotal = true;
  }

  const remainingUtility = Math.max(
    0,
    dailyTotalMinutes -
      (coreCategorySum + instantMessagingMinutes + passiveLongVideoMinutes)
  );

  const dailyPickups = clampInt(1, 600, draft.dailyPickups);
  const post2300Minutes = clampInt(0, 360, draft.post2300Minutes);

  return {
    dailyTotalMinutes,
    shortVideoMinutes,
    infiniteSocialMinutes,
    instantMessagingMinutes,
    highArousalGamingMinutes,
    passiveLongVideoMinutes,
    utilityProductivityMinutes: draft.utilityProductivityMinutes ?? remainingUtility,
    dailyPickups,
    post2300Minutes,
    autoAdjustedTotal,
  };
}

export function formatMinutesToHoursMins(
  totalMinutes: number,
  locale: 'tr' | 'en'
): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (locale === 'tr') {
    return `${String(h).padStart(2, '0')} sa ${String(m).padStart(2, '0')} dk`;
  }
  return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`;
}
