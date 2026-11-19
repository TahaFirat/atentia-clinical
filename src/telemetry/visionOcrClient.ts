import type { TelemetryCategoryKey } from '../types/scoring';

export interface TelemetryOcrResponse {
  isValidTelemetryScreenshot: boolean;
  confidence: number;
  detectedOs:
    | 'IOS_SCREEN_TIME'
    | 'ANDROID_ONEUI'
    | 'ANDROID_PIXEL'
    | 'ANDROID_HYPEROS'
    | 'UNKNOWN';
  detectedPeriod:
    | 'DAILY'
    | 'DAILY_AVERAGE'
    | 'WEEKLY_NORMALIZED_TO_DAILY'
    | 'UNKNOWN';
  dailyTotalMinutes: number;
  categoryMinutes: Record<TelemetryCategoryKey, number>;
  dailyPickups: number | null;
  post2300Minutes: number | null;
  detectedApps: Array<{
    genericAppName: string;
    dailyMinutes: number;
    assignedCategory: TelemetryCategoryKey;
  }>;
  warnings: string[];
}

export type VisionOcrOutcome =
  | {
      ok: true;
      data: TelemetryOcrResponse;
      missingPickupsOrNight: boolean;
    }
  | {
      ok: false;
      reason: 'OFFLINE' | 'NOT_CONFIGURED' | 'LOW_CONFIDENCE' | 'NETWORK_ERROR';
    };

export function isVisionOcrConfigured(): boolean {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  return Boolean(url && url.startsWith('http') && anonKey && anonKey.length > 10);
}

async function compressImageInMemory(
  file: File
): Promise<{ base64: string; mimeType: 'image/jpeg' }> {
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('IMAGE_DECODE_FAILED'));
      el.src = bitmapUrl;
    });

    const maxWidth = 1280;
    const scale = img.width > maxWidth ? maxWidth / img.width : 1;
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('CANVAS_CONTEXT_UNAVAILABLE');
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    canvas.width = 0;
    canvas.height = 0;

    const commaIndex = dataUrl.indexOf(',');
    const base64 = commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : dataUrl;
    return { base64, mimeType: 'image/jpeg' };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export async function parseScreenshotTelemetryEphemeral(
  file: File
): Promise<VisionOcrOutcome> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false, reason: 'OFFLINE' };
  }

  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

  if (!supabaseUrl || !supabaseAnonKey || !isVisionOcrConfigured()) {
    return { ok: false, reason: 'NOT_CONFIGURED' };
  }

  try {
    const compressed = await compressImageInMemory(file);
    const endpoint = `${supabaseUrl.replace(/\/$/, '')}/functions/v1/parse-screen-telemetry`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${supabaseAnonKey}`,
      },
      body: JSON.stringify({
        imageBase64: compressed.base64,
        mimeType: compressed.mimeType,
      }),
    });

    if (!response.ok) {
      return { ok: false, reason: 'NETWORK_ERROR' };
    }

    const parsed = (await response.json()) as TelemetryOcrResponse;
    if (!parsed.isValidTelemetryScreenshot || parsed.confidence < 0.65) {
      return { ok: false, reason: 'LOW_CONFIDENCE' };
    }

    const missingPickupsOrNight =
      parsed.dailyPickups === null || parsed.post2300Minutes === null;

    return {
      ok: true,
      data: parsed,
      missingPickupsOrNight,
    };
  } catch {
    return { ok: false, reason: 'NETWORK_ERROR' };
  }
}
