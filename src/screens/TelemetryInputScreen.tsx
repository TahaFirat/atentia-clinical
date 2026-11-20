import React, { useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { ArrowRight, ImagePlus, ShieldCheck, Sliders } from 'lucide-react';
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
  const isTr = locale === 'tr';

  const applyQuickScreenPreset = (preset: 'LIGHT' | 'MODERATE' | 'HEAVY') => {
    void triggerSelectionHaptic();
    if (preset === 'LIGHT') {
      setDailyTotalMinutes(120);
      setShortVideoMinutes(35);
      setInfiniteSocialMinutes(25);
      setDailyPickups(45);
      setPost2300Minutes(10);
    } else if (preset === 'MODERATE') {
      setDailyTotalMinutes(240);
      setShortVideoMinutes(85);
      setInfiniteSocialMinutes(55);
      setDailyPickups(95);
      setPost2300Minutes(30);
    } else {
      setDailyTotalMinutes(390);
      setShortVideoMinutes(160);
      setInfiniteSocialMinutes(95);
      setDailyPickups(150);
      setPost2300Minutes(60);
    }
  };

  return (
    <div className="safe-screen mx-auto flex max-w-lg flex-col justify-between bg-surface text-ink">
      <div>
        <header className="flex items-center justify-between pb-1.5">
          <h1 className="text-[21px] font-extrabold tracking-tight text-ink">
            {t.telemetry.sectionTitle}
          </h1>
          <span className="rounded-full bg-accentSoft px-3 py-1 text-xs font-bold text-accent">
            {t.telemetry.stepBadge}
          </span>
        </header>

        <p className="text-[13.5px] font-medium leading-snug text-muted">
          {t.telemetry.sectionSubtitle}
        </p>

        {/* 1-Tap Quick Screen Time Presets */}
        <div className="mt-3 grid grid-cols-3 gap-2">
          {(
            [
              {
                id: 'LIGHT' as const,
                min: 120,
                label: isTr ? 'Az (~2 sa)' : 'Light (~2h)',
              },
              {
                id: 'MODERATE' as const,
                min: 240,
                label: isTr ? 'Orta (~4 sa)' : 'Moderate (~4h)',
              },
              {
                id: 'HEAVY' as const,
                min: 390,
                label: isTr ? 'Yoğun (6+ sa)' : 'Heavy (6h+)',
              },
            ] as const
          ).map((p) => {
            const active = mode === 'MANUAL' && dailyTotalMinutes === p.min;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setMode('MANUAL');
                  applyQuickScreenPreset(p.id);
                }}
                className={`rounded-xl border py-2 text-xs font-extrabold transition-all ${
                  active
                    ? 'border-accent bg-accentSoft text-accent shadow-sm'
                    : 'border-hairline bg-card text-ink hover:border-accent/60'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {/* Segmented Mode Switcher */}
        <div className="mt-2.5 grid grid-cols-2 gap-1.5 rounded-2xl border border-hairline bg-card p-1 shadow-sm">
          <button
            type="button"
            onClick={() => {
              void triggerSelectionHaptic();
              setMode('MANUAL');
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-[13.5px] font-bold transition-all ${
              mode === 'MANUAL' ? 'bg-actionFill text-white shadow-sm' : 'text-muted hover:text-ink'
            }`}
          >
            <Sliders className="h-4 w-4" />
            <span>{t.telemetry.tabManual}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              void triggerSelectionHaptic();
              setMode('OCR');
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-[13.5px] font-bold transition-all ${
              mode === 'OCR' ? 'bg-actionFill text-white shadow-sm' : 'text-muted hover:text-ink'
            }`}
          >
            <ImagePlus className="h-4 w-4" />
            <span>{t.telemetry.tabOcr}</span>
          </button>
        </div>

        {ocrStatus === 'SUCCESS' && (
          <div className="mt-3 rounded-2xl border border-optimal bg-optimalSoft p-3.5 text-[13.5px] font-bold text-optimal">
            {t.telemetry.ocrSuccessBanner}
            {missingOcrHint && (
              <div className="mt-1 text-xs font-medium text-ink">
                {t.telemetry.ocrMissingFieldsHint}
              </div>
            )}
          </div>
        )}

        {ocrStatus === 'FALLBACK' && (
          <div className="mt-3 rounded-2xl border border-caution bg-cautionSoft p-3.5 text-[13.5px] font-bold text-caution">
            {t.telemetry.ocrFallbackBanner}
          </div>
        )}

        {mode === 'OCR' ? (
          <div className="mt-4 space-y-3.5">
            <div className="app-card p-4">
              <div className="text-[15px] font-bold text-ink">
                {isIosStyle ? t.telemetry.iosGuideTitle : t.telemetry.androidGuideTitle}
              </div>
              <p className="mt-1.5 text-[14px] font-medium leading-relaxed text-muted">
                {isIosStyle ? t.telemetry.iosGuideBody : t.telemetry.androidGuideBody}
              </p>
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
              className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-accent bg-accentSoft py-4 text-[15px] font-extrabold text-accent"
            >
              <ImagePlus className="h-5 w-5" />
              <span>
                {ocrLoading
                  ? t.telemetry.parsingRamStatus
                  : t.telemetry.selectScreenshotBtn}
              </span>
            </button>
          </div>
        ) : (
          <div className="app-card mt-3.5 space-y-3.5 p-4">
            {/* Total Screen Time */}
            <div>
              <div className="flex items-center justify-between text-[13.5px]">
                <span className="font-bold text-ink">{t.telemetry.totalScreenLabel}</span>
                <span className="clinical-metric rounded-lg bg-accentSoft px-2.5 py-0.5 font-bold text-accent">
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
                className="mt-1.5 w-full accent-accent"
              />
            </div>

            {/* Short Vertical Video */}
            <div>
              <div className="flex items-center justify-between text-[13.5px]">
                <span className="font-bold text-ink">{t.telemetry.shortVideoLabel}</span>
                <span className="clinical-metric rounded-lg bg-elevated px-2.5 py-0.5 font-bold text-ink">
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
                className="mt-1.5 w-full accent-accent"
              />
            </div>

            {/* Social Feed */}
            <div>
              <div className="flex items-center justify-between text-[13.5px]">
                <span className="font-bold text-ink">{t.telemetry.socialFeedLabel}</span>
                <span className="clinical-metric rounded-lg bg-elevated px-2.5 py-0.5 font-bold text-ink">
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
                className="mt-1.5 w-full accent-accent"
              />
            </div>

            {/* Daily Pickups + Presets */}
            <div>
              <div className="flex items-center justify-between text-[13.5px]">
                <span className="font-bold text-ink">{t.telemetry.pickupsLabel}</span>
                <span className="clinical-metric rounded-lg bg-elevated px-2.5 py-0.5 font-bold text-ink">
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
                className="mt-1.5 w-full accent-accent"
              />
              <div className="mt-1.5 grid grid-cols-4 gap-1.5">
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
                    className={`rounded-xl border py-1.5 text-[12px] font-bold ${
                      dailyPickups === preset.val
                        ? 'border-accent bg-accentSoft text-accent'
                        : 'border-hairline bg-surface text-muted'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Post-23:00 */}
            <div>
              <div className="flex items-center justify-between text-[13.5px]">
                <span className="font-bold text-ink">{t.telemetry.post2300Label}</span>
                <span className="clinical-metric rounded-lg bg-elevated px-2.5 py-0.5 font-bold text-ink">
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
                className="mt-1.5 w-full accent-accent"
              />
            </div>
          </div>
        )}

        {/* Live Telemetry Summary Card */}
        <div className="mt-3 rounded-2xl border border-hairline bg-card p-3.5 shadow-sm">
          <div className="text-[13px] font-bold text-muted">
            {t.telemetry.livePreviewTitle}
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[14px]">
            <span className="font-semibold text-ink">{t.telemetry.ucwPreviewLabel}</span>
            <span
              className={`clinical-metric font-extrabold ${
                liveComputed.ucwMinutes < 12 ? 'text-deviation' : 'text-optimal'
              }`}
            >
              {liveComputed.ucwMinutes.toFixed(1)} {t.common.minUnit}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between text-[14px]">
            <span className="font-semibold text-ink">{t.telemetry.vrrPreviewLabel}</span>
            <span className="clinical-metric font-extrabold text-ink">
              {(liveComputed.vrr * 100).toFixed(0)}%
            </span>
          </div>
        </div>

        <p className="mt-2 inline-flex items-center gap-1.5 text-[12px] font-semibold text-muted">
          <ShieldCheck className="h-3.5 w-3.5 text-optimal" />
          <span>{t.telemetry.privacyNote}</span>
        </p>
      </div>

      <footer className="mt-3 space-y-2">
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
          className="primary-cta flex w-full items-center justify-center gap-2 py-4 text-[16px] font-extrabold"
        >
          <span>{t.telemetry.synthesizeBtn}</span>
          <ArrowRight className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={() => {
            onSubmitTelemetry('SKIPPED', null, null);
          }}
          className="w-full rounded-2xl border border-hairline bg-card py-3 text-center text-[13.5px] font-bold text-ink shadow-sm"
        >
          {t.telemetry.skipTelemetryBtn}
        </button>
      </footer>
    </div>
  );
};
