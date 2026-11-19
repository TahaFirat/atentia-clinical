export interface CanvasThemeColors {
  bgPrimary: string;
  bgCard: string;
  bgElevated: string;
  textPrimary: string;
  textSecondary: string;
  borderHairline: string;
  accentPrimary: string;
  accentSoft: string;
  signalOptimal: string;
  signalOptimalSoft: string;
  signalCaution: string;
  signalDeviation: string;
  signalDeviationSoft: string;
}

export function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function readCanvasThemeColors(): CanvasThemeColors {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return {
      bgPrimary: '#F3F6FC',
      bgCard: '#FFFFFF',
      bgElevated: '#EAF0FA',
      textPrimary: '#0F172A',
      textSecondary: '#334155',
      borderHairline: '#CBD5E1',
      accentPrimary: '#4F46E5',
      accentSoft: '#EEF2FF',
      signalOptimal: '#059669',
      signalOptimalSoft: '#ECFDF5',
      signalCaution: '#D97706',
      signalDeviation: '#E11D48',
      signalDeviationSoft: '#FFF1F2',
    };
  }
  const styles = getComputedStyle(document.documentElement);
  return {
    bgPrimary: styles.getPropertyValue('--bg-primary').trim() || '#F3F6FC',
    bgCard: styles.getPropertyValue('--bg-card').trim() || '#FFFFFF',
    bgElevated: styles.getPropertyValue('--bg-elevated').trim() || '#EAF0FA',
    textPrimary: styles.getPropertyValue('--text-primary').trim() || '#0F172A',
    textSecondary: styles.getPropertyValue('--text-secondary').trim() || '#334155',
    borderHairline: styles.getPropertyValue('--border-hairline').trim() || '#CBD5E1',
    accentPrimary: styles.getPropertyValue('--accent-primary').trim() || '#4F46E5',
    accentSoft: styles.getPropertyValue('--accent-soft').trim() || '#EEF2FF',
    signalOptimal: styles.getPropertyValue('--signal-optimal').trim() || '#059669',
    signalOptimalSoft: styles.getPropertyValue('--signal-optimal-soft').trim() || '#ECFDF5',
    signalCaution: styles.getPropertyValue('--signal-caution').trim() || '#D97706',
    signalDeviation: styles.getPropertyValue('--signal-deviation').trim() || '#E11D48',
    signalDeviationSoft: styles.getPropertyValue('--signal-deviation-soft').trim() || '#FFF1F2',
  };
}

/**
 * Kernel-level touch timestamp resolver.
 * Uses OS PointerEvent.timeStamp when aligned with performance.now() monotonic epoch,
 * eliminating main-thread event queue jitter; falls back cleanly on divergent WebViews.
 */
export function resolveTouchTimestampMs(ev: PointerEvent): number {
  const perfNow = performance.now();
  const evTime = ev.timeStamp;
  if (evTime > 0 && evTime <= perfNow + 2 && perfNow - evTime < 80) {
    return evTime;
  }
  return perfNow;
}

export type FrameRenderCallback = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  nowPerfMs: number,
  estimatedHz: number,
  colors: CanvasThemeColors
) => void;

export type PointerTapCallback = (
  touchPerfMs: number,
  logicalX: number,
  logicalY: number,
  width: number,
  height: number,
  ev: PointerEvent
) => void;

export class ChronometryCanvasRunner {
  private readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null = null;
  private rafId: number | null = null;
  private isRunning = false;
  private logicalWidth = 0;
  private logicalHeight = 0;
  private dpr = 1;
  private lastFrameMs: number | null = null;
  private frameDeltas: number[] = [];
  private estimatedHz = 60;
  private colors: CanvasThemeColors;
  private onPointerDownHandler: ((ev: PointerEvent) => void) | null = null;
  private onPointerUpHandler: ((ev: PointerEvent) => void) | null = null;
  private onResizeHandler: (() => void) | null = null;

  public constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.colors = readCanvasThemeColors();
  }

  public getEstimatedHz(): number {
    return this.estimatedHz;
  }

  public start(
    renderFrame: FrameRenderCallback,
    onPointerDown: PointerTapCallback,
    onPointerUp?: PointerTapCallback
  ): void {
    if (this.isRunning) return;
    this.isRunning = true;
    this.colors = readCanvasThemeColors();

    this.ctx =
      this.canvas.getContext('2d', { alpha: false, desynchronized: true }) ??
      this.canvas.getContext('2d');

    this.syncDimensions();

    this.onResizeHandler = () => {
      this.syncDimensions();
    };
    window.addEventListener('resize', this.onResizeHandler, { passive: true });

    this.onPointerDownHandler = (ev: PointerEvent) => {
      if (ev.cancelable) {
        ev.preventDefault();
      }
      const touchPerfMs = resolveTouchTimestampMs(ev);
      const rect = this.canvas.getBoundingClientRect();
      const logicalX = ev.clientX - rect.left;
      const logicalY = ev.clientY - rect.top;
      onPointerDown(
        touchPerfMs,
        logicalX,
        logicalY,
        this.logicalWidth,
        this.logicalHeight,
        ev
      );
    };
    this.canvas.addEventListener('pointerdown', this.onPointerDownHandler, {
      passive: false,
    });

    if (onPointerUp) {
      this.onPointerUpHandler = (ev: PointerEvent) => {
        if (ev.cancelable) {
          ev.preventDefault();
        }
        const touchPerfMs = resolveTouchTimestampMs(ev);
        const rect = this.canvas.getBoundingClientRect();
        const logicalX = ev.clientX - rect.left;
        const logicalY = ev.clientY - rect.top;
        onPointerUp(
          touchPerfMs,
          logicalX,
          logicalY,
          this.logicalWidth,
          this.logicalHeight,
          ev
        );
      };
      this.canvas.addEventListener('pointerup', this.onPointerUpHandler, {
        passive: false,
      });
      this.canvas.addEventListener('pointercancel', this.onPointerUpHandler, {
        passive: false,
      });
    }

    const loop = (rafTimestamp: number) => {
      if (!this.isRunning || !this.ctx) return;
      const nowPerfMs = performance.now();

      if (this.lastFrameMs !== null) {
        const delta = rafTimestamp - this.lastFrameMs;
        if (delta > 3 && delta < 50 && this.frameDeltas.length < 90) {
          this.frameDeltas.push(delta);
          if (this.frameDeltas.length >= 12 && this.frameDeltas.length % 6 === 0) {
            this.updateEstimatedHz();
          }
        }
      }
      this.lastFrameMs = rafTimestamp;

      this.ctx.save();
      this.ctx.scale(this.dpr, this.dpr);
      renderFrame(
        this.ctx,
        this.logicalWidth,
        this.logicalHeight,
        nowPerfMs,
        this.estimatedHz,
        this.colors
      );
      this.ctx.restore();

      this.rafId = window.requestAnimationFrame(loop);
    };

    this.rafId = window.requestAnimationFrame(loop);
  }

  public destroy(): void {
    this.isRunning = false;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.onPointerDownHandler) {
      this.canvas.removeEventListener('pointerdown', this.onPointerDownHandler);
      this.onPointerDownHandler = null;
    }
    if (this.onPointerUpHandler) {
      this.canvas.removeEventListener('pointerup', this.onPointerUpHandler);
      this.canvas.removeEventListener('pointercancel', this.onPointerUpHandler);
      this.onPointerUpHandler = null;
    }
    if (this.onResizeHandler) {
      window.removeEventListener('resize', this.onResizeHandler);
      this.onResizeHandler = null;
    }
  }

  private syncDimensions(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.logicalWidth = Math.max(1, Math.floor(rect.width || window.innerWidth));
    this.logicalHeight = Math.max(1, Math.floor(rect.height || window.innerHeight));
    this.canvas.width = Math.floor(this.logicalWidth * this.dpr);
    this.canvas.height = Math.floor(this.logicalHeight * this.dpr);
  }

  private updateEstimatedHz(): void {
    const sorted = [...this.frameDeltas].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const medianDelta = sorted[mid] ?? 16.67;
    const rawHz = 1000 / medianDelta;
    if (rawHz >= 110) {
      this.estimatedHz = 120;
    } else if (rawHz >= 80) {
      this.estimatedHz = 90;
    } else {
      this.estimatedHz = 60;
    }
  }
}
