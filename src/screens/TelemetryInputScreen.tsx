import React, { useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { computeTelemetryScores } from '../engine/math/telemetry';
import { useI18n } from '../i18n/I18nProvider';
import { triggerSelectionHaptic } from '../services/hapticsService';
import {
  formatMinutesToHoursMins,
  validateAndNormalizeManualTelemetry,
} from '../telemetry/manualValidator';
import {
  isVisionOcrConfigured,
  parseScreenshotTelemetryEphemeral,
} from '../telemetry/visionOcrClient';
import type { TelemetryComputedResult, TelemetryInputData } from '../types/scoring';

interface TelemetryInputScreenProps {
  onSubmitTelemetry: (
    source: 'VISION_OCR' | 'MANUAL_OFFLINE' | 'SKIPPED',
    input: TelemetryInputData | null,
    computed: TelemetryComputedResult | null,
    detectedOs?: string
  ) => void;
}

export const TelemetryInputScreen: React.FC<TelemetryInputScreenProps> = ({
  onSubmitTelemetry,
}) => {
  const { locale, t } = useI18n();
  const platform = Capacitor.getPlatform();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<'MANUAL' | 'OCR'>(() =>
    isVisionOcrConfigured() ? 'OCR' : 'MANUAL'
  );
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrStatus, setOcrStatus] = useState<'NONE' | 'SUCCESS' | 'FALLBACK'>('NONE');
  const [missingOcrHint, setMissingOcrHint] = useState(false);
  const [detectedOs, setDetectedOs] = useState<string | undefined>(undefined);

  const [dailyTotalMinutes, setDailyTotalMinutes] = useState<number>(240);
  const [shortVideoMinutes, setShortVideoMinutes] = useState<number>(85);
  const [infiniteSocialMinutes, setInfiniteSocialMinutes] = useState<number>(55);
  const [highArousalGamingMinutes, setHighArousalGamingMinutes] = useState<number>(0);
  const [dailyPickups, setDailyPickups] = useState<number>(95);
  const [post2300Minutes, setPost2300Minutes] = useState<number>(30);

  const normalized = useMemo(
    () =>
      validateAndNormalizeManualTelemetry({
        dailyTotalMinutes,
        shortVideoMinutes,
        infiniteSocialMinutes,
        highArousalGamingMinutes,
        dailyPickups,
        post2300Minutes,
      }),
    [
      dailyTotalMinutes,
      shortVideoMinutes,
      infiniteSocialMinutes,
      highArousalGamingMinutes,
      dailyPickups,
      post2300Minutes,
    ]
  );

  const liveComputed = useMemo(() => computeTelemetryScores(normalized), [normalized]);

  const handleFileChange = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    setOcrLoading(true);
    setOcrStatus('NONE');
    setMissingOcrHint(false);

    const outcome = await parseScreenshotTelemetryEphemeral(file);
    setOcrLoading(false);
    // Reset file input value so same screenshot can be re-selected if desired
    ev.target.value = '';

    if (outcome.ok) {
      const d = outcome.data;
      setDailyTotalMinutes(Math.max(15, d.dailyTotalMinutes));
      setShortVideoMinutes(d.categoryMinutes.algorithmic_short_video ?? 0);
      setInfiniteSocialMinutes(d.categoryMinutes.infinite_social_feed ?? 0);
      setHighArousalGamingMinutes(d.categoryMinutes.high_arousal_gaming ?? 0);
      if (d.dailyPickups !== null) {
        setDailyPickups(d.dailyPickups);
      }
      if (d.post2300Minutes !== null) {
        setPost2300Minutes(d.post2300Minutes);
      }
      setDetectedOs(d.detectedOs);
      setMissingOcrHint(outcome.missingPickupsOrNight);
      setOcrStatus('SUCCESS');
      setMode('MANUAL');
    } else {
      setOcrStatus('FALLBACK');
      setMode('MANUAL');
    }
  };

  const isIosStyle = platform === 'ios' || platform === 'web';

  return (
    <div className="safe-screen mx-auto flex max-w-lg flex-col justify-between bg-surface text-ink">
      <div>
        <header className="flex items-center justify-between border-b border-hairline pb-3">
          <span className="clinical-metric text-xs font-semibold uppercase tracking-wider">
            {t.telemetry.sectionTitle}
          </span>
          <span className="clinical-metric text-xs text-muted">
            {t.telemetry.stepBadge}
          </span>
        </header>

        {/* Mode Switcher */}
        <div className="mt-4 grid grid-cols-2 border border-hairline">
          <button
            type="button"
            onClick={() => {
              void triggerSelectionHaptic();
              setMode('OCR');
            }}
            className={`py-2.5 text-xs font-semibold ${
              mode === 'OCR' ? 'bg-actionFill text-actionText' : 'bg-surface text-muted'
            }`}
          >
            {t.telemetry.tabOcr}
          </button>
          <button
            type="button"
            onClick={() => {
              void triggerSelectionHaptic();
              setMode('MANUAL');
            }}
            className={`py-2.5 text-xs font-semibold ${
              mode === 'MANUAL'
                ? 'bg-actionFill text-actionText'
                : 'bg-surface text-muted'
            }`}
          >
            {t.telemetry.tabManual}
          </button>
        </div>

        {ocrStatus === 'SUCCESS' && (
          <div className="mt-3 border border-ink bg-elevated p-3 text-xs text-ink">
            {t.telemetry.ocrSuccessBanner}
            {missingOcrHint && (
              <div className="mt-1 text-[11px] text-muted">
                {t.telemetry.ocrMissingFieldsHint}
              </div>
            )}
          </div>
        )}

        {ocrStatus === 'FALLBACK' && (
          <div className="mt-3 border border-hairline bg-elevated p-3 text-xs text-muted">
            {t.telemetry.ocrFallbackBanner}
          </div>
        )}

        {mode === 'OCR' ? (
          <div className="mt-5 space-y-4">
            <div className="border border-hairline bg-elevated p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-ink">
                {isIosStyle ? t.telemetry.iosGuideTitle : t.telemetry.androidGuideTitle}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">
                {isIosStyle ? t.telemetry.iosGuideBody : t.telemetry.androidGuideBody}
              </p>
              {platform === 'web' && (
                <p className="mt-2 border-t border-hairline pt-2 text-xs leading-relaxed text-muted">
                  <strong className="font-semibold text-ink">
                    {t.telemetry.androidGuideTitle}:
                  </strong>{' '}
                  {t.telemetry.androidGuideBody}
                </p>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => {
                void handleFileChange(e);
              }}
              className="hidden"
            />

            <button
              type="button"
              disabled={ocrLoading}
              onClick={() => fileInputRef.current?.click()}
              className="w-full border border-ink bg-surface py-4 text-xs font-semibold uppercase tracking-wider text-ink hover:bg-elevated"
            >
              {ocrLoading
                ? t.telemetry.parsingRamStatus
                : `${t.telemetry.selectScreenshotBtn} →`}
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-3.5">
            {/* Total Screen Time */}
            <div>
              <div className="flex justify-between text-xs">
                <span className="font-medium text-muted">
                  {t.telemetry.totalScreenLabel}
                </span>
                <span className="clinical-metric font-semibold text-ink">
                  {formatMinutesToHoursMins(normalized.dailyTotalMinutes, locale)}
                </span>
              </div>
              <input
                type="range"
                min={15}
                max={840}
                step={5}
                value={dailyTotalMinutes}
                onChange={(e) => setDailyTotalMinutes(Number(e.target.value))}
                className="mt-1.5 w-full accent-ink"
              />
            </div>

            {/* Short Vertical Video */}
            <div>
              <div className="flex justify-between text-xs">
                <span className="font-medium text-muted">
                  {t.telemetry.shortVideoLabel}
                </span>
                <span className="clinical-metric font-semibold text-ink">
                  {formatMinutesToHoursMins(shortVideoMinutes, locale)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={480}
                step={5}
                value={shortVideoMinutes}
                onChange={(e) => setShortVideoMinutes(Number(e.target.value))}
                className="mt-1.5 w-full accent-ink"
              />
            </div>

            {/* Infinite Social Feed */}
            <div>
              <div className="flex justify-between text-xs">
                <span className="font-medium text-muted">
                  {t.telemetry.socialFeedLabel}
                </span>
                <span className="clinical-metric font-semibold text-ink">
                  {formatMinutesToHoursMins(infiniteSocialMinutes, locale)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={420}
                step={5}
                value={infiniteSocialMinutes}
                onChange={(e) => setInfiniteSocialMinutes(Number(e.target.value))}
                className="mt-1.5 w-full accent-ink"
              />
            </div>

            {/* Gaming */}
            <div>
              <div className="flex justify-between text-xs">
                <span className="font-medium text-muted">{t.telemetry.gamingLabel}</span>
                <span className="clinical-metric font-semibold text-ink">
                  {formatMinutesToHoursMins(highArousalGamingMinutes, locale)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={360}
                step={5}
                value={highArousalGamingMinutes}
                onChange={(e) => setHighArousalGamingMinutes(Number(e.target.value))}
                className="mt-1.5 w-full accent-ink"
              />
            </div>

            {/* Daily Pickups + Presets */}
            <div>
              <div className="flex justify-between text-xs">
                <span className="font-medium text-muted">{t.telemetry.pickupsLabel}</span>
                <span className="clinical-metric font-semibold text-ink">
                  {dailyPickups}x
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={300}
                step={5}
                value={dailyPickups}
                onChange={(e) => setDailyPickups(Number(e.target.value))}
                className="mt-1.5 w-full accent-ink"
              />
              <div className="mt-1.5 grid grid-cols-4 gap-1">
                {[
                  { label: t.telemetry.pickupPresetLow, val: 35 },
                  { label: t.telemetry.pickupPresetMod, val: 75 },
                  { label: t.telemetry.pickupPresetHigh, val: 130 },
                  { label: t.telemetry.pickupPresetVeryHigh, val: 190 },
                ].map((preset) => (
                  <button
                    key={preset.val}
                    type="button"
                    onClick={() => setDailyPickups(preset.val)}
                    className={`border py-1 text-[11px] ${
                      dailyPickups === preset.val
                        ? 'border-ink bg-elevated font-semibold text-ink'
                        : 'border-hairline text-muted'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Post-23:00 Nocturnal Exposure */}
            <div>
              <div className="flex justify-between text-xs">
                <span className="font-medium text-muted">
                  {t.telemetry.post2300Label}
                </span>
                <span className="clinical-metric font-semibold text-ink">
                  {post2300Minutes} {t.common.minUnit}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={240}
                step={5}
                value={post2300Minutes}
                onChange={(e) => setPost2300Minutes(Number(e.target.value))}
                className="mt-1.5 w-full accent-ink"
              />
            </div>

            {normalized.autoAdjustedTotal && (
              <p className="border border-hairline bg-elevated p-2.5 text-[11px] text-muted">
                {t.telemetry.autoAdjustedNotice}
              </p>
            )}
          </div>
        )}

        {/* Live Telemetry Preview */}
        <div className="mt-4 border border-hairline bg-elevated p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
            {t.telemetry.livePreviewTitle}
          </div>
          <div className="mt-2 flex items-center justify-between text-xs">
            <span className="text-muted">{t.telemetry.ucwPreviewLabel}</span>
            <span
              className={`clinical-metric font-semibold ${
                liveComputed.ucwMinutes < 12 ? 'text-deviation' : 'text-ink'
              }`}
            >
              {liveComputed.ucwMinutes.toFixed(1)} {t.common.minUnit}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between text-xs">
            <span className="text-muted">{t.telemetry.vrrPreviewLabel}</span>
            <span className="clinical-metric font-semibold text-ink">
              {(liveComputed.vrr * 100).toFixed(1)}%
            </span>
          </div>
        </div>

        <p className="mt-2.5 text-[11px] text-muted">{t.telemetry.privacyNote}</p>
      </div>

      <footer className="mt-4 space-y-2">
        <button
          type="button"
          onClick={() => {
            onSubmitTelemetry(
              ocrStatus === 'SUCCESS' ? 'VISION_OCR' : 'MANUAL_OFFLINE',
              normalized,
              liveComputed,
              detectedOs
            );
          }}
          className="w-full bg-actionFill py-4 text-xs font-semibold uppercase tracking-wider text-actionText"
        >
          {t.telemetry.synthesizeBtn} →
        </button>

        <button
          type="button"
          onClick={() => {
            onSubmitTelemetry('SKIPPED', null, null);
          }}
          className="w-full py-2.5 text-center text-xs font-medium text-muted underline underline-offset-4 hover:text-ink"
        >
          {t.telemetry.skipTelemetryBtn}
        </button>
      </footer>
    </div>
  );
};
