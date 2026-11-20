import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enLocale } from '../../i18n/locales/en';
import type { RawTrialRecord } from '../../types/battery';

interface HarnessEffect {
  deps?: unknown[];
  cleanup?: () => void;
  create: () => void | (() => void);
}

interface HarnessHookState {
  states: unknown[];
  refs: Array<{ current: unknown }>;
  memos: Array<{ value: unknown; deps?: unknown[] }>;
  callbacks: Array<{ fn: unknown; deps?: unknown[] }>;
  effects: HarnessEffect[];
  pendingEffects: number[];
  stateCursor: number;
  refCursor: number;
  memoCursor: number;
  cbCursor: number;
  effectCursor: number;
}

function depsChanged(prev?: unknown[], next?: unknown[]): boolean {
  if (!prev || !next) return true;
  if (prev.length !== next.length) return true;
  for (let i = 0; i < prev.length; i += 1) {
    if (!Object.is(prev[i], next[i])) return true;
  }
  return false;
}

const hoisted = vi.hoisted(() => {
  const hookState: HarnessHookState = {
    states: [],
    refs: [],
    memos: [],
    callbacks: [],
    effects: [],
    pendingEffects: [],
    stateCursor: 0,
    refCursor: 0,
    memoCursor: 0,
    cbCursor: 0,
    effectCursor: 0,
  };

  let rerenderScheduled = false;
  let onRerender: (() => void) | null = null;
  let activeAppStateListeners: Array<(state: { isActive: boolean }) => void> = [];

  const scheduleRerender = () => {
    if (rerenderScheduled) return;
    rerenderScheduled = true;
    queueMicrotask(() => {
      rerenderScheduled = false;
      onRerender?.();
    });
  };

  const resetHarness = () => {
    hookState.states = [];
    hookState.refs = [];
    hookState.memos = [];
    hookState.callbacks = [];
    hookState.effects = [];
    hookState.pendingEffects = [];
    hookState.stateCursor = 0;
    hookState.refCursor = 0;
    hookState.memoCursor = 0;
    hookState.cbCursor = 0;
    hookState.effectCursor = 0;
    rerenderScheduled = false;
    onRerender = null;
    activeAppStateListeners = [];
  };

  return {
    hookState,
    setOnRerender: (fn: (() => void) | null) => {
      onRerender = fn;
    },
    scheduleRerender,
    resetHarness,
    addAppStateListener: (cb: (state: { isActive: boolean }) => void) => {
      activeAppStateListeners.push(cb);
      return {
        remove: async () => {
          activeAppStateListeners = activeAppStateListeners.filter((x) => x !== cb);
        },
      };
    },
    emitAppState: (isActive: boolean) => {
      for (const cb of [...activeAppStateListeners]) {
        cb({ isActive });
      }
    },
    getAppStateListenerCount: () => activeAppStateListeners.length,
  };
});

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  const hooks = {
    memo: <T,>(component: T): T => component,
    useState: <T,>(
      initial: T | (() => T)
    ): [T, (next: T | ((prev: T) => T)) => void] => {
      const idx = hoisted.hookState.stateCursor++;
      if (idx >= hoisted.hookState.states.length) {
        hoisted.hookState.states[idx] =
          typeof initial === 'function' ? (initial as () => T)() : initial;
      }
      const setState = (next: T | ((prev: T) => T)) => {
        const prev = hoisted.hookState.states[idx] as T;
        const resolved =
          typeof next === 'function' ? (next as (p: T) => T)(prev) : next;
        if (!Object.is(prev, resolved)) {
          hoisted.hookState.states[idx] = resolved;
          hoisted.scheduleRerender();
        }
      };
      return [hoisted.hookState.states[idx] as T, setState];
    },
    useRef: <T,>(initial: T): { current: T } => {
      const idx = hoisted.hookState.refCursor++;
      if (!hoisted.hookState.refs[idx]) {
        hoisted.hookState.refs[idx] = { current: initial };
      }
      return hoisted.hookState.refs[idx] as { current: T };
    },
    useMemo: <T,>(factory: () => T, deps?: unknown[]): T => {
      const idx = hoisted.hookState.memoCursor++;
      const prev = hoisted.hookState.memos[idx];
      if (!prev || depsChanged(prev.deps, deps)) {
        const value = factory();
        hoisted.hookState.memos[idx] = { value, deps };
        return value;
      }
      return prev.value as T;
    },
    useCallback: <T extends (...args: never[]) => unknown>(
      fn: T,
      deps?: unknown[]
    ): T => {
      const idx = hoisted.hookState.cbCursor++;
      const prev = hoisted.hookState.callbacks[idx];
      if (!prev || depsChanged(prev.deps, deps)) {
        hoisted.hookState.callbacks[idx] = { fn, deps };
        return fn;
      }
      return prev.fn as T;
    },
    useEffect: (create: () => void | (() => void), deps?: unknown[]) => {
      const idx = hoisted.hookState.effectCursor++;
      const prev = hoisted.hookState.effects[idx];
      if (!prev || depsChanged(prev.deps, deps)) {
        hoisted.hookState.effects[idx] = {
          deps,
          cleanup: prev?.cleanup,
          create,
        };
        hoisted.hookState.pendingEffects.push(idx);
      }
    },
  };
  return {
    ...actual,
    ...hooks,
    default: {
      ...actual,
      ...hooks,
    },
  };
});

vi.mock('@capacitor/app', () => ({
  App: {
    addListener: vi.fn(
      async (_event: string, cb: (state: { isActive: boolean }) => void) =>
        hoisted.addAppStateListener(cb)
    ),
  },
}));

vi.mock('../../i18n/I18nProvider', () => ({
  useI18n: () => ({
    locale: 'en' as const,
    theme: 'light' as const,
    t: enLocale,
    setLocale: vi.fn(async () => undefined),
    setTheme: vi.fn(async () => undefined),
  }),
}));

vi.mock('../../services/hapticsService', () => ({
  setChronometryHapticsLock: vi.fn(),
  triggerLightClinicalHaptic: vi.fn(async () => undefined),
  triggerSelectionHaptic: vi.fn(async () => undefined),
}));

import { TaskSwitchCanvas } from '../TaskSwitchCanvas';
import { PvtCanvas } from '../PvtCanvas';
import { SartCanvas, WarmupCanvas } from '../SartCanvas';
import { generatePvtIsiSequenceMs } from '../sequenceGenerators';
import { computeSartMetrics } from '../../engine/math/batteryMetrics';
import { SartActiveScreen } from '../../screens/SartActiveScreen';
import { PvtActiveScreen } from '../../screens/PvtActiveScreen';
import { TaskSwitchActiveScreen } from '../../screens/TaskSwitchActiveScreen';
import { ProspectiveMemoryGateScreen } from '../../screens/ProspectiveMemoryGateScreen';

interface JsxElementLike {
  type: unknown;
  key?: unknown;
  props: Record<string, unknown>;
}

function isJsxElement(node: unknown): node is JsxElementLike {
  return Boolean(node && typeof node === 'object' && 'type' in node && 'props' in node);
}

function collectText(node: unknown): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(collectText).join('');
  }
  if (isJsxElement(node)) {
    return collectText(node.props.children);
  }
  return '';
}

function findElements(
  node: unknown,
  predicate: (el: JsxElementLike) => boolean,
  out: JsxElementLike[] = []
): JsxElementLike[] {
  if (Array.isArray(node)) {
    for (const child of node) findElements(child, predicate, out);
    return out;
  }
  if (isJsxElement(node)) {
    if (predicate(node)) {
      out.push(node);
    }
    findElements(node.props.children, predicate, out);
  }
  return out;
}

interface MockCanvas {
  width: number;
  height: number;
  getBoundingClientRect: () => DOMRect;
  getContext: () => CanvasRenderingContext2D;
  addEventListener: (ev: string, fn: (e: unknown) => void) => void;
  removeEventListener: (ev: string, fn: (e: unknown) => void) => void;
  dispatchPointerDown: (logicalX: number, logicalY: number, timeStamp?: number) => void;
}

function createMockCanvas(width = 390, height = 844): MockCanvas {
  const listeners = new Map<string, Set<(e: unknown) => void>>();
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    save: vi.fn(),
    restore: vi.fn(),
    scale: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    arc: vi.fn(),
    fillText: vi.fn(),
  } as unknown as CanvasRenderingContext2D;

  return {
    width,
    height,
    getBoundingClientRect: () =>
      ({
        left: 0,
        top: 0,
        width,
        height,
        right: width,
        bottom: height,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect,
    getContext: () => ctx,
    addEventListener: (ev, fn) => {
      if (!listeners.has(ev)) listeners.set(ev, new Set());
      listeners.get(ev)!.add(fn);
    },
    removeEventListener: (ev, fn) => {
      listeners.get(ev)?.delete(fn);
    },
    dispatchPointerDown: (logicalX, logicalY, timeStamp = performance.now()) => {
      const ev = {
        cancelable: true,
        preventDefault: vi.fn(),
        clientX: logicalX,
        clientY: logicalY,
        timeStamp,
      };
      for (const fn of [...(listeners.get('pointerdown') ?? [])]) {
        fn(ev);
      }
    },
  };
}

function attachCanvasRefs(node: unknown, canvas: MockCanvas): void {
  const canvasNodes = findElements(node, (el) => el.type === 'canvas');
  for (const el of canvasNodes) {
    const refObj = el.props.ref as { current: unknown } | undefined;
    if (refObj && typeof refObj === 'object' && 'current' in refObj) {
      refObj.current = canvas;
    }
  }
}

function mountComponent<P>(
  Component: (props: P) => unknown,
  props: P,
  mockCanvas?: MockCanvas
) {
  let tree: unknown = null;
  let unmounted = false;

  const render = () => {
    if (unmounted) return;
    hoisted.hookState.stateCursor = 0;
    hoisted.hookState.refCursor = 0;
    hoisted.hookState.memoCursor = 0;
    hoisted.hookState.cbCursor = 0;
    hoisted.hookState.effectCursor = 0;
    tree = Component(props);
    if (mockCanvas) {
      attachCanvasRefs(tree, mockCanvas);
    }

    const pending = hoisted.hookState.pendingEffects.splice(0);
    for (const idx of pending) {
      const eff = hoisted.hookState.effects[idx];
      if (!eff) continue;
      if (eff.cleanup) {
        eff.cleanup();
      }
      const nextCleanup = eff.create();
      eff.cleanup = typeof nextCleanup === 'function' ? nextCleanup : undefined;
    }
  };

  hoisted.setOnRerender(render);
  render();

  return {
    getTree: () => tree,
    getText: () => collectText(tree),
    findButtonByText: (needle: string) =>
      findElements(
        tree,
        (el) => el.type === 'button' && collectText(el).includes(needle)
      )[0],
    findButtonsByAriaLabel: (label: string) =>
      findElements(
        tree,
        (el) => el.type === 'button' && el.props['aria-label'] === label
      ),
    findElements: (predicate: (el: JsxElementLike) => boolean) =>
      findElements(tree, predicate),
    unmount: () => {
      unmounted = true;
      hoisted.setOnRerender(null);
      for (const eff of hoisted.hookState.effects) {
        eff.cleanup?.();
      }
    },
  };
}

async function flushMicrotasks(rounds = 12): Promise<void> {
  for (let i = 0; i < rounds; i += 1) {
    await Promise.resolve();
  }
}

describe('F9 Cognitive Battery Refinements & Lifecycle Tests', () => {
  let windowListeners: Map<string, Set<(ev: unknown) => void>>;
  let documentListeners: Map<string, Set<(ev: unknown) => void>>;
  let docVisibility: 'visible' | 'hidden';
  let rafQueue: Map<number, (ts: number) => void>;
  let nextRafId: number;

  const advanceFrame = (stepMs = 16.67) => {
    vi.advanceTimersByTime(stepMs);
    const now = performance.now();
    const callbacks = Array.from(rafQueue.entries());
    rafQueue.clear();
    for (const [, cb] of callbacks) {
      cb(now);
    }
  };

  const advanceFrames = (count: number, stepMs = 16.67) => {
    for (let i = 0; i < count; i += 1) {
      advanceFrame(stepMs);
    }
  };

  const emitWindowEvent = (event: string, payload: Record<string, unknown> = {}) => {
    const ev = { preventDefault: vi.fn(), ...payload };
    for (const fn of [...(windowListeners.get(event) ?? [])]) {
      fn(ev);
    }
  };

  const emitDocumentVisibility = (state: 'visible' | 'hidden') => {
    docVisibility = state;
    for (const fn of [...(documentListeners.get('visibilitychange') ?? [])]) {
      fn({});
    }
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-20T12:00:00Z'));
    hoisted.resetHarness();
    vi.clearAllMocks();

    windowListeners = new Map();
    documentListeners = new Map();
    docVisibility = 'visible';
    rafQueue = new Map();
    nextRafId = 1;

    vi.stubGlobal('window', {
      innerWidth: 390,
      innerHeight: 844,
      devicePixelRatio: 1,
      setTimeout: (...args: Parameters<typeof globalThis.setTimeout>) =>
        globalThis.setTimeout(...args),
      clearTimeout: (...args: Parameters<typeof globalThis.clearTimeout>) =>
        globalThis.clearTimeout(...args),
      setInterval: (...args: Parameters<typeof globalThis.setInterval>) =>
        globalThis.setInterval(...args),
      clearInterval: (...args: Parameters<typeof globalThis.clearInterval>) =>
        globalThis.clearInterval(...args),
      requestAnimationFrame: (cb: (ts: number) => void) => {
        const id = nextRafId++;
        rafQueue.set(id, cb);
        return id;
      },
      cancelAnimationFrame: (id: number) => {
        rafQueue.delete(id);
      },
      addEventListener: (ev: string, fn: (e: unknown) => void) => {
        if (!windowListeners.has(ev)) windowListeners.set(ev, new Set());
        windowListeners.get(ev)!.add(fn);
      },
      removeEventListener: (ev: string, fn: (e: unknown) => void) => {
        windowListeners.get(ev)?.delete(fn);
      },
    });

    vi.stubGlobal('document', {
      documentElement: {},
      get visibilityState() {
        return docVisibility;
      },
      addEventListener: (ev: string, fn: (e: unknown) => void) => {
        if (!documentListeners.has(ev)) documentListeners.set(ev, new Set());
        documentListeners.get(ev)!.add(fn);
      },
      removeEventListener: (ev: string, fn: (e: unknown) => void) => {
        documentListeners.get(ev)?.delete(fn);
      },
    });

    vi.stubGlobal('getComputedStyle', () => ({
      getPropertyValue: () => '',
    }));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe('1. TaskSwitchCanvas Hit-Box & Keyboard/Pointer Parity', () => {
    it('rejects stimulus-card & outer-margin taps while accepting bottom pad + 16px top slop and ArrowLeft/ArrowRight parity', () => {
      const canvas = createMockCanvas(390, 844);
      let completedTrials: RawTrialRecord[] = [];
      const onComplete = vi.fn((trials: RawTrialRecord[]) => {
        completedTrials = trials;
      });

      const mounted = mountComponent(
        TaskSwitchCanvas,
        {
          sessionId: 'ses-switch',
          badgeLabel: 'Round 3',
          activeRuleLabel: 'ACTIVE RULE',
          ruleParityTitle: 'ODD or EVEN?',
          ruleMagnitudeTitle: '<5 or >5?',
          leftButtonTitle: 'LEFT',
          leftButtonSub: 'ODD or < 5',
          rightButtonTitle: 'RIGHT',
          rightButtonSub: 'EVEN or > 5',
          initialHz: 60,
          onComplete,
        },
        canvas
      );

      // Frame 1 initializes blockStartMs; advance >= 150ms + 1 frame to render STIMULUS & capture onset
      advanceFrame(16);
      advanceFrames(10, 16); // +160ms -> transitions CUE_150 -> STIMULUS & captures onset

      // btnTop = 844 - 112 - 28 = 704; valid Y >= 688 (btnTop - 16); valid X in [6, 384]
      // 1) Tap center stimulus card (y = 844 * 0.54 = 455.76) -> must be rejected
      canvas.dispatchPointerDown(195, 456);
      // 2) Tap 1px above slop (687) -> must be rejected
      canvas.dispatchPointerDown(100, 687);
      // 3) Tap outer left margin (5 < 22 - 16) and outer right margin (385 > 390 - 22 + 16) -> rejected
      canvas.dispatchPointerDown(5, 740);
      canvas.dispatchPointerDown(385, 740);

      // Advance past 25s without accepting any of the rejected taps? First check trial 0 accepts a valid tap
      // 4) Valid tap at top slop boundary (80, 688) -> LEFT
      advanceFrame(200);
      canvas.dispatchPointerDown(80, 688);

      // Advance past ITI_220 (220ms) + CUE_150 (150ms) to Trial 1 STIMULUS
      advanceFrame(240); // exits ITI_220 -> CUE_150
      advanceFrame(160); // exits CUE_150 -> STIMULUS & captures onset

      // 5) Valid tap on RIGHT pad interior (300, 740)
      advanceFrame(250);
      canvas.dispatchPointerDown(300, 740);

      // Advance to Trial 2 STIMULUS
      advanceFrame(240);
      advanceFrame(160);

      // 6) Keyboard repeat must be ignored; non-repeat ArrowLeft submits LEFT
      advanceFrame(180);
      emitWindowEvent('keydown', { code: 'ArrowLeft', key: 'ArrowLeft', repeat: true });
      emitWindowEvent('keydown', { code: 'ArrowLeft', key: 'ArrowLeft', repeat: false });

      // Advance to Trial 3 STIMULUS
      advanceFrame(240);
      advanceFrame(160);

      // 7) Keyboard ArrowRight submits RIGHT
      advanceFrame(210);
      emitWindowEvent('keydown', { code: 'ArrowRight', key: 'ArrowRight', repeat: false });

      // Fast-forward to end of 25s block
      advanceFrames(150, 200);
      vi.advanceTimersByTime(10);

      expect(onComplete).toHaveBeenCalledTimes(1);
      expect(completedTrials.length).toBeGreaterThanOrEqual(4);
      expect(completedTrials[0]?.actualResponse).toBe('LEFT');
      expect(completedTrials[0]?.rtMs).toBeGreaterThanOrEqual(150);
      expect(completedTrials[1]?.actualResponse).toBe('RIGHT');
      expect(completedTrials[2]?.actualResponse).toBe('LEFT');
      expect(completedTrials[3]?.actualResponse).toBe('RIGHT');

      mounted.unmount();
      expect(windowListeners.get('keydown')?.size ?? 0).toBe(0);
    });
  });

  describe('2. PVT-B 8-Stimulus Budget & False-Start Handling', () => {
    it('keeps all 8 stratified ISIs in [1500, 4000] and total sum within 25s block budget across 500 runs', () => {
      for (let i = 0; i < 500; i += 1) {
        const isis = generatePvtIsiSequenceMs();
        expect(isis).toHaveLength(8);
        expect(isis.every((ms) => ms >= 1500 && ms <= 4000)).toBe(true);
        const sum = isis.reduce((acc, v) => acc + v, 0);
        expect(sum).toBeGreaterThanOrEqual(16550);
        expect(sum).toBeLessThanOrEqual(17350);
      }
    });

    it('completes all 8 valid PVT_B stimuli inside 25s with 300ms RTs', () => {
      const canvas = createMockCanvas(390, 844);
      let recorded: RawTrialRecord[] = [];
      const onComplete = vi.fn((trials: RawTrialRecord[]) => {
        recorded = trials;
      });

      const mounted = mountComponent(
        PvtCanvas,
        {
          sessionId: 'ses-pvt-ok',
          badgeLabel: 'Round 2',
          ruleTopText: 'Tap fast',
          ruleBottomText: 'Wait',
          falseStartText: 'Too Early!',
          waitText: 'WAIT...',
          touchZoneLabel: 'TAP HERE',
          touchZoneSub: 'Ready',
          initialHz: 60,
          onComplete,
        },
        canvas
      );

      // Drive 20ms frames; detect COUNTER_ACTIVE via canvas fillText('0000 ms') / counter text and tap 300ms later
      const ctx = canvas.getContext() as unknown as { fillText: ReturnType<typeof vi.fn> };
      let counterShownAt: number | null = null;
      let taps = 0;

      for (let step = 0; step < 1400 && !onComplete.mock.calls.length; step += 1) {
        ctx.fillText.mockClear();
        advanceFrame(20);
        const texts = ctx.fillText.mock.calls.map((c: unknown[]) => String(c[0]));
        const hasCounter = texts.some((txt: string) => /^\d{4} ms$/.test(txt) && txt !== '0000 ms' || txt === '0000 ms');

        if (hasCounter && counterShownAt === null) {
          counterShownAt = performance.now();
        } else if (!hasCounter) {
          counterShownAt = null;
        }

        if (counterShownAt !== null && performance.now() - counterShownAt >= 300) {
          canvas.dispatchPointerDown(195, 740);
          counterShownAt = null;
          taps += 1;
        }
      }
      vi.advanceTimersByTime(10);

      expect(taps).toBe(8);
      expect(onComplete).toHaveBeenCalledTimes(1);
      const validTaps = recorded.filter((r) => r.actualResponse === 'TAP');
      expect(validTaps).toHaveLength(8);
      expect(validTaps.every((r) => r.isCorrect && (r.rtMs ?? 0) >= 280)).toBe(true);
      mounted.unmount();
    });

    it('handles false starts with 450ms penalty and still completes all 8 valid stimuli', () => {
      const canvas = createMockCanvas(390, 844);
      let recorded: RawTrialRecord[] = [];
      const onComplete = vi.fn((trials: RawTrialRecord[]) => {
        recorded = trials;
      });

      const mounted = mountComponent(
        PvtCanvas,
        {
          sessionId: 'ses-pvt-fs',
          badgeLabel: 'Round 2',
          ruleTopText: 'Tap fast',
          ruleBottomText: 'Wait',
          falseStartText: 'Too Early!',
          waitText: 'WAIT...',
          touchZoneLabel: 'TAP HERE',
          touchZoneSub: 'Ready',
          initialHz: 60,
          onComplete,
        },
        canvas
      );

      const ctx = canvas.getContext() as unknown as { fillText: ReturnType<typeof vi.fn> };
      let counterShownAt: number | null = null;
      let falseStartsTriggered = 0;
      let validCount = 0;

      for (let step = 0; step < 1600 && !onComplete.mock.calls.length; step += 1) {
        ctx.fillText.mockClear();
        advanceFrame(20);
        const texts = ctx.fillText.mock.calls.map((c: unknown[]) => String(c[0]));
        const isWaiting = texts.includes('WAIT...');
        const isCounter = texts.some((txt: string) => /^\d{4} ms$/.test(txt));

        // Trigger 2 false starts during WAITING_ISI (at stimulus 0 and after stimulus 2)
        if (isWaiting && ((falseStartsTriggered === 0 && step === 25) || (falseStartsTriggered === 1 && validCount === 2))) {
          canvas.dispatchPointerDown(195, 740);
          falseStartsTriggered += 1;
          continue;
        }

        if (isCounter && counterShownAt === null) {
          counterShownAt = performance.now();
        } else if (!isCounter) {
          counterShownAt = null;
        }

        if (counterShownAt !== null && performance.now() - counterShownAt >= 320) {
          canvas.dispatchPointerDown(195, 740);
          counterShownAt = null;
          validCount += 1;
        }
      }
      vi.advanceTimersByTime(10);

      expect(onComplete).toHaveBeenCalledTimes(1);
      const falseStartTrials = recorded.filter((r) => r.actualResponse === 'FALSE_START');
      const validTapTrials = recorded.filter((r) => r.actualResponse === 'TAP');
      expect(falseStartTrials).toHaveLength(2);
      expect(falseStartTrials.every((r) => r.isAnticipatory && !r.isCorrect)).toBe(true);
      expect(validTapTrials).toHaveLength(8);
      mounted.unmount();
    });
  });

  describe('3. SART 950–1000ms Window Consistency & 60Hz Boundary Carryover', () => {
    it('accepts Go and No-Go taps in 950–1000ms consistently across SartCanvas and computeSartMetrics', () => {
      const canvas = createMockCanvas(390, 844);
      let recorded: RawTrialRecord[] = [];
      const onComplete = vi.fn((trials: RawTrialRecord[]) => {
        recorded = trials;
      });

      const mounted = mountComponent(
        SartCanvas,
        {
          sessionId: 'ses-sart-975',
          badgeLabel: 'Round 1',
          ruleTopText: 'Tap',
          ruleBottomText: 'Hold 3',
          touchZoneLabel: 'TAP HERE',
          touchZoneSub: 'Ready',
          initialHz: 60,
          onComplete,
        },
        canvas
      );

      // Frame 1 initializes blockStartMs at t0
      advanceFrame(16);

      for (let trial = 0; trial < 25; trial += 1) {
        // Advance to ~975ms within trial (975 - 16 = 959ms if trial 0, or 1000ms steps)
        // Step in small increments to 975ms after trial start
        for (let ms = 0; ms < 960; ms += 20) {
          advanceFrame(20);
        }
        canvas.dispatchPointerDown(195, 740);
        // Advance past the 1000ms boundary into next trial
        advanceFrame(40);
      }
      advanceFrame(200);
      vi.advanceTimersByTime(10);

      expect(onComplete).toHaveBeenCalledTimes(1);
      expect(recorded).toHaveLength(25);

      const goTrials = recorded.filter((t) => t.trialCondition === 'SART_GO');
      const noGoTrials = recorded.filter((t) => t.trialCondition === 'SART_NOGO');
      expect(goTrials).toHaveLength(22);
      expect(noGoTrials).toHaveLength(3);

      expect(goTrials.every((t) => t.actualResponse === 'TAP' && t.isCorrect)).toBe(true);
      expect(
        goTrials.every((t) => (t.rtMs ?? 0) > 950 && (t.rtMs ?? 0) <= 1000)
      ).toBe(true);
      expect(noGoTrials.every((t) => t.actualResponse === 'TAP' && !t.isCorrect)).toBe(true);

      const metrics = computeSartMetrics(recorded);
      expect(metrics.commissionErrors).toBe(3);
      expect(metrics.omissionErrors).toBe(0);
      mounted.unmount();
    });

    it('attributes 60Hz boundary-crossing tap to previous untapped trial without contaminating next trial', () => {
      const canvas = createMockCanvas(390, 844);
      let recorded: RawTrialRecord[] = [];
      const onComplete = vi.fn((trials: RawTrialRecord[]) => {
        recorded = trials;
      });

      const mounted = mountComponent(
        SartCanvas,
        {
          sessionId: 'ses-sart-boundary',
          badgeLabel: 'Round 1',
          ruleTopText: 'Tap',
          ruleBottomText: 'Hold 3',
          touchZoneLabel: 'TAP HERE',
          touchZoneSub: 'Ready',
          initialHz: 60,
          onComplete,
        },
        canvas
      );

      // Frame 1 at +16ms sets blockStartMs and captures trial 0 onset
      advanceFrame(16);
      // Advance 985ms -> total 1001ms since frame 1, so next frame flips activeIndex from 0 -> 1!
      advanceFrame(985);
      // Now activeIndex is 1 (currDelta ~ 0ms), prevDelta (from trial 0 onset) ~ 985ms <= 1000ms.
      // Dispatch boundary tap right after frame flip!
      canvas.dispatchPointerDown(195, 740);

      // Finish remaining 24 seconds without further taps
      for (let i = 0; i < 130; i += 1) {
        advanceFrame(200);
      }
      vi.advanceTimersByTime(10);

      expect(onComplete).toHaveBeenCalledTimes(1);
      expect(recorded[0]?.actualResponse).toBe('TAP');
      expect(recorded[0]?.isCorrect).toBe(true);
      expect(recorded[0]?.rtMs).toBeGreaterThanOrEqual(980);
      expect(recorded[0]?.rtMs).toBeLessThanOrEqual(1000);
      // Trial 1 must remain untapped (NONE), not stolen as anticipatory error!
      expect(recorded[1]?.actualResponse).toBe('NONE');
      expect(recorded[1]?.isAnticipatory).toBe(false);
      mounted.unmount();
    });
  });

  describe('4. WARMUP_4S & Active Battery Background Protection + Intro onCancel', () => {
    it('protects WARMUP_4S and RUNNING_25S on visibilitychange, blur, and appStateChange and supports intro onCancel', async () => {
      const onCancel = vi.fn();
      const onCompleteSart = vi.fn();

      const mounted = mountComponent(SartActiveScreen, {
        sessionId: 'ses-guard-sart',
        onCancel,
        onCompleteSart,
      });

      // WARMUP_INTRO has Cancel button
      const warmupCancelBtn = mounted.findButtonByText(enLocale.common.cancel);
      expect(warmupCancelBtn).toBeDefined();
      (warmupCancelBtn!.props.onClick as () => void)();
      expect(onCancel).toHaveBeenCalledTimes(1);
      expect(onCompleteSart).not.toHaveBeenCalled();

      // Enter WARMUP_4S
      const startWarmupBtn = mounted.findButtonByText(enLocale.common.readyStartBtn);
      (startWarmupBtn!.props.onClick as () => void)();
      await flushMicrotasks();

      const warmupEl1 = mounted.findElements((el) => el.type === WarmupCanvas)[0];
      expect(warmupEl1).toBeDefined();
      const key1 = warmupEl1!.key;

      // 1) visibilitychange hidden during WARMUP_4S -> returns to WARMUP_INTRO with notice
      emitDocumentVisibility('hidden');
      await flushMicrotasks();
      expect(mounted.getText()).toContain(enLocale.common.warmupInterruptedNotice);
      expect(mounted.findElements((el) => el.type === WarmupCanvas)).toHaveLength(0);
      expect(hoisted.getAppStateListenerCount()).toBe(0);

      // Re-enter WARMUP_4S -> key must increment, notice cleared
      docVisibility = 'visible';
      (mounted.findButtonByText(enLocale.common.readyStartBtn)!.props.onClick as () => void)();
      await flushMicrotasks();
      const warmupEl2 = mounted.findElements((el) => el.type === WarmupCanvas)[0];
      expect(warmupEl2!.key).not.toBe(key1);

      // 2) window blur during WARMUP_4S -> resets to WARMUP_INTRO
      emitWindowEvent('blur');
      await flushMicrotasks();
      expect(mounted.getText()).toContain(enLocale.common.warmupInterruptedNotice);

      // Re-enter WARMUP_4S and test CapApp appStateChange({ isActive: false })
      (mounted.findButtonByText(enLocale.common.readyStartBtn)!.props.onClick as () => void)();
      await flushMicrotasks();
      hoisted.emitAppState(false);
      await flushMicrotasks();
      expect(mounted.getText()).toContain(enLocale.common.warmupInterruptedNotice);

      // Complete warmup cleanly -> SART_INTRO
      (mounted.findButtonByText(enLocale.common.readyStartBtn)!.props.onClick as () => void)();
      await flushMicrotasks();
      const warmupEl3 = mounted.findElements((el) => el.type === WarmupCanvas)[0]!;
      (warmupEl3.props.onComplete as (t: RawTrialRecord[], hz: number) => void)([], 120);
      await flushMicrotasks();

      expect(mounted.getText()).toContain('120Hz');
      expect(mounted.findButtonByText(enLocale.common.cancel)).toBeDefined();

      // Enter COUNTDOWN_321 -> RUNNING_25S -> visibilitychange resets to SART_INTRO
      (mounted.findButtonByText(enLocale.battery.startGameBtn)!.props.onClick as () => void)();
      await flushMicrotasks();
      vi.advanceTimersByTime(1700);
      await flushMicrotasks();
      expect(mounted.findElements((el) => el.type === SartCanvas)).toHaveLength(1);

      emitDocumentVisibility('hidden');
      await flushMicrotasks();
      expect(mounted.getText()).toContain(enLocale.common.interruptedRestartNotice);
      mounted.unmount();
    });

    it('protects PvtActiveScreen and TaskSwitchActiveScreen countdown/running phases and wires onCancel', async () => {
      const pvtCancel = vi.fn();
      const pvtMounted = mountComponent(PvtActiveScreen, {
        sessionId: 'ses-pvt-screen',
        initialHz: 90,
        onCancel: pvtCancel,
        onCompletePvt: vi.fn(),
      });
      expect(pvtMounted.getText()).toContain('90Hz');
      (pvtMounted.findButtonByText(enLocale.common.cancel)!.props.onClick as () => void)();
      expect(pvtCancel).toHaveBeenCalledTimes(1);

      // Start countdown and interrupt during COUNTDOWN_321 via window blur
      (pvtMounted.findButtonByText(enLocale.battery.startGameBtn)!.props.onClick as () => void)();
      await flushMicrotasks();
      emitWindowEvent('blur');
      await flushMicrotasks();
      expect(pvtMounted.getText()).toContain(enLocale.common.interruptedRestartNotice);
      pvtMounted.unmount();
      hoisted.resetHarness();

      // TaskSwitchActiveScreen without onCancel should render without throwing
      const switchMounted = mountComponent(TaskSwitchActiveScreen, {
        sessionId: 'ses-sw-screen',
        initialHz: 60,
        onCompleteTaskSwitch: vi.fn(),
      });
      expect(switchMounted.getText()).toContain('60Hz');
      expect(switchMounted.findButtonByText(enLocale.common.cancel)).toBeUndefined();

      (switchMounted.findButtonByText(enLocale.battery.startGameBtn)!.props.onClick as () => void)();
      await flushMicrotasks();
      vi.advanceTimersByTime(1700);
      await flushMicrotasks();
      hoisted.emitAppState(false);
      await flushMicrotasks();
      expect(switchMounted.getText()).toContain(enLocale.common.interruptedRestartNotice);
      switchMounted.unmount();
    });
  });

  describe('5. ProspectiveMemoryGateScreen 1200ms Post-Decoy Feedback & Timer Race', () => {
    it('shows preparingResults feedback immediately on decoy tap and allows self-correction within 1200ms', async () => {
      const onResolved = vi.fn();
      const mounted = mountComponent(ProspectiveMemoryGateScreen, {
        encodingDurationMs: 2600,
        sartCount: 25,
        pvtCount: 8,
        switchCount: 30,
        onResolved,
      });

      const decoyBtn = mounted.findButtonByText(enLocale.pmGate.decoyButton)!;
      (decoyBtn.props.onPointerDown as () => void)();
      await flushMicrotasks();

      expect(onResolved).not.toHaveBeenCalled();
      expect(mounted.getText()).toContain(enLocale.pmGate.preparingResults);
      const pendingBtn = mounted.findButtonByText(enLocale.pmGate.preparingResults)!;
      expect(pendingBtn.props.disabled).toBe(true);
      expect(pendingBtn.props['aria-busy']).toBe(true);

      // Self-correct via top-right seal within 1200ms
      vi.advanceTimersByTime(500);
      const sealBtn = mounted.findButtonsByAriaLabel(enLocale.pmGate.sealAriaLabel)[0]!;
      (sealBtn.props.onPointerDown as () => void)();

      expect(onResolved).toHaveBeenCalledTimes(1);
      expect(onResolved.mock.calls[0]![0]).toMatchObject({
        firstTapTarget: 'DECOY',
        selfCorrectedToSeal: true,
        status: 'FAIL_SELF_CORRECTED',
        score: 45,
      });
      mounted.unmount();
    });

    it('resolves FAIL_DECOY after 1200ms and is not preempted by 15s timeout on late decoy tap (14.5s)', async () => {
      const onResolved = vi.fn();
      const mounted = mountComponent(ProspectiveMemoryGateScreen, {
        encodingDurationMs: 2600,
        sartCount: 25,
        pvtCount: 8,
        switchCount: 30,
        onResolved,
      });

      // Wait until 14,500ms (inside the final 1,200ms before 15,000ms timeout)
      vi.advanceTimersByTime(14500);
      expect(onResolved).not.toHaveBeenCalled();

      // Tap decoy at 14.5s
      const decoyBtn = mounted.findButtonByText(enLocale.pmGate.decoyButton)!;
      (decoyBtn.props.onPointerDown as () => void)();
      await flushMicrotasks();

      // Advance 600ms (total 15,100ms > 15s) -> 15s timeout must NOT have preempted!
      vi.advanceTimersByTime(600);
      expect(onResolved).not.toHaveBeenCalled();

      // Advance remaining 600ms (1200ms post-decoy elapsed) -> resolves FAIL_DECOY cleanly
      vi.advanceTimersByTime(600);
      expect(onResolved).toHaveBeenCalledTimes(1);
      expect(onResolved.mock.calls[0]![0]).toMatchObject({
        firstTapTarget: 'DECOY',
        selfCorrectedToSeal: false,
        status: 'FAIL_DECOY',
        score: 15,
      });
      mounted.unmount();
    });
  });
});
