import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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
  };

  const prefMap = new Map<string, string>();
  const prefSetMock = vi.fn(async ({ key, value }: { key: string; value: string }) => {
    prefMap.set(key, value);
  });
  const soundMocks = {
    activeSoundscape: 'OFF' as string,
    startFocusSoundscape: vi.fn((id: string) => {
      soundMocks.activeSoundscape = id;
    }),
    stopFocusSoundscape: vi.fn(() => {
      soundMocks.activeSoundscape = 'OFF';
    }),
    playVictoryChord: vi.fn(),
  };

  const notifMocks = {
    requestPermissions: vi.fn(async () => ({ display: 'granted' })),
    cancel: vi.fn(async (_opts?: unknown) => undefined),
    schedule: vi.fn(async (_opts?: unknown) => undefined),
  };

  const shieldMocks = {
    platform: 'android' as 'ios' | 'android' | 'web',
    isNative: true,
    getCapabilities: vi.fn(),
    requestAuthorization: vi.fn(),
    openPermissionSettings: vi.fn(),
    presentAppPicker: vi.fn(),
    getInstalledApps: vi.fn(),
    startBlockingSession: vi.fn(),
    stopBlockingSession: vi.fn(),
    syncSchedules: vi.fn(),
    getBlockingStatus: vi.fn(),
  };

  return {
    hookState,
    setOnRerender: (fn: (() => void) | null) => {
      onRerender = fn;
    },
    scheduleRerender,
    resetHarness,
    prefMap,
    prefSetMock,
    soundMocks,
    notifMocks,
    shieldMocks,
  };
});

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  const hooks = {
    useState: <T,>(initial: T | (() => T)): [T, (next: T | ((prev: T) => T)) => void] => {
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
    useCallback: <T extends (...args: never[]) => unknown>(fn: T, deps?: unknown[]): T => {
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

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => hoisted.shieldMocks.isNative,
    getPlatform: () => hoisted.shieldMocks.platform,
    isPluginAvailable: () => hoisted.shieldMocks.isNative,
  },
  registerPlugin: () => ({
    getCapabilities: () => hoisted.shieldMocks.getCapabilities(),
    requestAuthorization: () => hoisted.shieldMocks.requestAuthorization(),
    openPermissionSettings: (o: unknown) => hoisted.shieldMocks.openPermissionSettings(o),
    presentAppPicker: (o: unknown) => hoisted.shieldMocks.presentAppPicker(o),
    getInstalledApps: () => hoisted.shieldMocks.getInstalledApps(),
    startBlockingSession: (o: unknown) => hoisted.shieldMocks.startBlockingSession(o),
    stopBlockingSession: (o: unknown) => hoisted.shieldMocks.stopBlockingSession(o),
    syncSchedules: (o: unknown) => hoisted.shieldMocks.syncSchedules(o),
    getBlockingStatus: () => hoisted.shieldMocks.getBlockingStatus(),
  }),
}));

vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: async ({ key }: { key: string }) => ({ value: hoisted.prefMap.get(key) ?? null }),
    set: (opts: { key: string; value: string }) => hoisted.prefSetMock(opts),
    remove: async ({ key }: { key: string }) => {
      hoisted.prefMap.delete(key);
    },
    clear: async () => {
      hoisted.prefMap.clear();
    },
  },
}));

vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    requestPermissions: () => hoisted.notifMocks.requestPermissions(),
    cancel: (opts: unknown) => hoisted.notifMocks.cancel(opts),
    schedule: (opts: unknown) => hoisted.notifMocks.schedule(opts),
  },
}));

vi.mock('../../services/soundService', () => ({
  startFocusSoundscape: (id: string) => hoisted.soundMocks.startFocusSoundscape(id),
  stopFocusSoundscape: () => hoisted.soundMocks.stopFocusSoundscape(),
  playVictoryChord: () => hoisted.soundMocks.playVictoryChord(),
}));

vi.mock('../../services/hapticsService', () => ({
  triggerLightClinicalHaptic: async () => undefined,
  triggerSelectionHaptic: async () => undefined,
}));

import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactElement } from 'react';
import { FocusShieldHub, type FocusShieldHubProps } from '../FocusShieldHub';
import {
  FOCUS_SHIELD_STORAGE_KEY,
  clearFocusShieldStorage,
  createDefaultFocusShieldState,
  stopFocusSession,
} from '../focusShieldStore';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(k: string) {
      return store.get(k) ?? null;
    },
    key(i: number) {
      return Array.from(store.keys())[i] ?? null;
    },
    removeItem(k: string) {
      store.delete(k);
    },
    setItem(k: string, v: string) {
      store.set(k, String(v));
    },
  };
}

interface JsxElementLike {
  type: unknown;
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

function mountHub(props: FocusShieldHubProps) {
  let tree: unknown = null;
  let unmounted = false;

  const render = () => {
    if (unmounted) return;
    hoisted.hookState.stateCursor = 0;
    hoisted.hookState.refCursor = 0;
    hoisted.hookState.memoCursor = 0;
    hoisted.hookState.cbCursor = 0;
    hoisted.hookState.effectCursor = 0;
    tree = (FocusShieldHub as (p: FocusShieldHubProps) => unknown)(props);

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
    rerender: () => render(),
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
    findInputByPlaceholder: (needle: string) =>
      findElements(
        tree,
        (el) =>
          el.type === 'input' &&
          typeof el.props.placeholder === 'string' &&
          el.props.placeholder.includes(needle)
      )[0],
    unmount: () => {
      unmounted = true;
      hoisted.setOnRerender(null);
      for (const eff of hoisted.hookState.effects) {
        eff.cleanup?.();
      }
    },
  };
}

async function flushMicrotasks(rounds = 30): Promise<void> {
  for (let i = 0; i < rounds; i += 1) {
    await Promise.resolve();
  }
}

describe('FocusShieldHub Runtime Regression Tests (Bugs 2, 3, 4 & Minor Polish)', () => {
  const windowListeners = new Map<string, Set<() => void>>();

  beforeEach(() => {
    hoisted.resetHarness();
    hoisted.prefMap.clear();
    hoisted.soundMocks.activeSoundscape = 'OFF';
    vi.clearAllMocks();
    hoisted.prefSetMock.mockImplementation(async ({ key, value }: { key: string; value: string }) => {
      hoisted.prefMap.set(key, value);
    });
    windowListeners.clear();

    const memStorage = createMemoryStorage();
    vi.stubGlobal('localStorage', memStorage);
    vi.stubGlobal('window', {
      localStorage: memStorage,
      setInterval: (...args: Parameters<typeof globalThis.setInterval>) =>
        globalThis.setInterval(...args),
      clearInterval: (...args: Parameters<typeof globalThis.clearInterval>) =>
        globalThis.clearInterval(...args),
      addEventListener: (ev: string, fn: () => void) => {
        if (!windowListeners.has(ev)) windowListeners.set(ev, new Set());
        windowListeners.get(ev)!.add(fn);
      },
      removeEventListener: (ev: string, fn: () => void) => {
        windowListeners.get(ev)?.delete(fn);
      },
    });
    vi.stubGlobal('document', {
      visibilityState: 'visible',
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    });

    hoisted.shieldMocks.platform = 'android';
    hoisted.shieldMocks.isNative = true;
    hoisted.shieldMocks.getCapabilities.mockResolvedValue({
      platform: 'android',
      familyControlsSupported: false,
      familyControlsEntitlementStatus: 'unsupported',
      authorizationStatus: 'approved',
      usageStatsGranted: true,
      overlayGranted: true,
      notificationsGranted: true,
      detailMessage: 'Ready',
    });
    hoisted.shieldMocks.getInstalledApps.mockResolvedValue({
      apps: [
        { id: 'com.instagram.android', label: 'Instagram', isRecommendedDistractor: true },
        { id: 'com.zhiliaoapp.musically', label: 'TikTok', isRecommendedDistractor: true },
      ],
    });
    hoisted.shieldMocks.startBlockingSession.mockResolvedValue({
      active: true,
      osEnforced: true,
    });
    hoisted.shieldMocks.stopBlockingSession.mockResolvedValue({
      active: false,
      blockedAttemptCount: 0,
    });
    hoisted.shieldMocks.syncSchedules.mockResolvedValue({
      synced: true,
      osScheduledCount: 0,
    });
    hoisted.shieldMocks.getBlockingStatus.mockResolvedValue({
      active: false,
      osEnforced: false,
      blockedAttemptCount: 0,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('Bug 2: stops active preview soundscape when starting a Silent (OFF) focus session', async () => {
    const hub = mountHub({
      locale: 'en',
      hasProEntitlement: true,
      onOpenPaywall: vi.fn(),
    });
    await flushMicrotasks();

    // Preview Brown Noise while selectedSoundscape stays 'OFF'
    const previewBtns = hub.findButtonsByAriaLabel('Preview Audio');
    expect(previewBtns.length).toBeGreaterThan(0);
    (previewBtns[0]!.props.onClick as () => void)();
    await flushMicrotasks();
    expect(hoisted.soundMocks.activeSoundscape).toBe('BROWN_NOISE');

    // Start session with selectedSoundscape === 'OFF'
    const startBtn = hub.findButtonByText('Start Focus Shield');
    expect(startBtn).toBeDefined();
    await (startBtn!.props.onClick as () => Promise<void>)();
    await flushMicrotasks();

    expect(hoisted.soundMocks.stopFocusSoundscape).toHaveBeenCalled();
    expect(hoisted.soundMocks.activeSoundscape).toBe('OFF');
    hub.unmount();
  });

  it('Bug 3: window.focus reconciliation does not overwrite concurrent user soundscape changes', async () => {
    const t0 = new Date('2026-11-20T12:00:00Z').getTime();
    vi.useFakeTimers();
    vi.setSystemTime(t0);

    const seed = createDefaultFocusShieldState(t0);
    seed.selectedSoundscape = 'OFF';
    seed.activeSession = {
      sessionId: 'sess_race',
      startTimestampMs: t0,
      plannedEndTimestampMs: t0 + 30 * 60_000,
      endTimestampMs: null,
      plannedMin: 30,
      verifiedFocusSeconds: 0,
      pausedAccumulatedMs: 0,
      pauseStartedAtMs: null,
      pausedUntilMs: null,
      strictMode: false,
      blockedAppIds: ['com.instagram.android'],
      soundscapeId: 'OFF',
      osEnforced: true,
      blockedAttemptCount: 0,
      lastBlockedTimestampMs: null,
      status: 'active',
    };
    localStorage.setItem(FOCUS_SHIELD_STORAGE_KEY, JSON.stringify(seed));
    hoisted.prefMap.set(FOCUS_SHIELD_STORAGE_KEY, JSON.stringify(seed));

    const hub = mountHub({
      locale: 'en',
      hasProEntitlement: true,
      onOpenPaywall: vi.fn(),
    });
    await flushMicrotasks();

    // Next getBlockingStatus (triggered by window.focus) stays pending
    let resolveFocusStatus!: (val: unknown) => void;
    hoisted.shieldMocks.getBlockingStatus.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFocusStatus = resolve;
        })
    );

    for (const listener of windowListeners.get('focus') ?? []) {
      listener();
    }
    await flushMicrotasks();

    // User switches live soundscape to Brown Noise while focus reconcile is in-flight
    const brownBtn = hub.findButtonByText('Brown Noise');
    expect(brownBtn).toBeDefined();
    await (brownBtn!.props.onClick as () => Promise<void>)();
    await flushMicrotasks();

    // Focus reconcile resolves with blockedAttemptCount: 4
    resolveFocusStatus({
      active: true,
      osEnforced: true,
      activeSessionId: 'sess_race',
      blockedAttemptCount: 4,
    });
    await flushMicrotasks();

    const persisted = JSON.parse(localStorage.getItem(FOCUS_SHIELD_STORAGE_KEY)!) as {
      selectedSoundscape: string;
      activeSession: { soundscapeId: string; blockedAttemptCount: number };
    };
    expect(persisted.selectedSoundscape).toBe('BROWN_NOISE');
    expect(persisted.activeSession.soundscapeId).toBe('BROWN_NOISE');
    expect(persisted.activeSession.blockedAttemptCount).toBe(4);
    expect(hoisted.soundMocks.activeSoundscape).toBe('BROWN_NOISE');
    hub.unmount();
  });

  it('Bug 4a: does not leak audio if FocusShieldHub unmounts while pause-expiry auto-resume is in-flight', async () => {
    const t0 = new Date('2026-11-20T12:00:00Z').getTime();
    vi.useFakeTimers();
    vi.setSystemTime(t0);

    const seed = createDefaultFocusShieldState(t0);
    seed.selectedSoundscape = 'BROWN_NOISE';
    seed.activeSession = {
      sessionId: 'sess_paused_leak',
      startTimestampMs: t0 - 120_000,
      plannedEndTimestampMs: t0 + 25 * 60_000,
      endTimestampMs: null,
      plannedMin: 25,
      verifiedFocusSeconds: 0,
      pausedAccumulatedMs: 0,
      pauseStartedAtMs: t0 - 60_000,
      pausedUntilMs: t0 + 1000,
      strictMode: false,
      blockedAppIds: ['com.instagram.android'],
      soundscapeId: 'BROWN_NOISE',
      osEnforced: false,
      blockedAttemptCount: 0,
      lastBlockedTimestampMs: null,
      status: 'paused',
    };
    localStorage.setItem(FOCUS_SHIELD_STORAGE_KEY, JSON.stringify(seed));
    hoisted.prefMap.set(FOCUS_SHIELD_STORAGE_KEY, JSON.stringify(seed));

    const hub = mountHub({
      locale: 'en',
      hasProEntitlement: true,
      onOpenPaywall: vi.fn(),
    });
    await flushMicrotasks();

    let resolveResumeBlocking!: (val: { active: boolean; osEnforced: boolean }) => void;
    hoisted.shieldMocks.startBlockingSession.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveResumeBlocking = resolve;
        })
    );

    // Advance 1s to trigger pause expiry auto-resume
    vi.advanceTimersByTime(1000);
    await flushMicrotasks(30);
    expect(hoisted.shieldMocks.startBlockingSession).toHaveBeenCalledTimes(1);

    // Unmount while resumeFocusSession is still awaiting startBlockingSession
    hub.unmount();
    hoisted.soundMocks.startFocusSoundscape.mockClear();

    resolveResumeBlocking({ active: true, osEnforced: true });
    await flushMicrotasks(30);

    expect(hoisted.soundMocks.startFocusSoundscape).not.toHaveBeenCalled();
    expect(hoisted.soundMocks.activeSoundscape).toBe('OFF');
  });

  it('Bug 4b: prevents LocalNotifications.schedule (601) after pause when requestPermissions resolves late', async () => {
    const hub = mountHub({
      locale: 'en',
      hasProEntitlement: true,
      onOpenPaywall: vi.fn(),
    });
    await flushMicrotasks();

    let resolvePerms!: (val: { display: string }) => void;
    hoisted.notifMocks.requestPermissions.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolvePerms = resolve;
        })
    );

    const startBtn = hub.findButtonByText('Start Focus Shield');
    expect(startBtn).toBeDefined();
    (startBtn!.props.onClick as () => void)();
    await flushMicrotasks(30);

    expect(hoisted.notifMocks.requestPermissions).toHaveBeenCalledTimes(1);
    expect(hoisted.notifMocks.schedule).not.toHaveBeenCalled();

    // Pause session before requestPermissions resolves
    const pauseBtn = hub.findButtonByText('Pause 5m');
    expect(pauseBtn).toBeDefined();
    (pauseBtn!.props.onClick as () => void)();
    await flushMicrotasks(30);

    // Now permission request resolves
    resolvePerms({ display: 'granted' });
    await flushMicrotasks(30);

    expect(hoisted.notifMocks.schedule).not.toHaveBeenCalled();
    hub.unmount();
  });

  it('Item 5b: renders empty search message instead of DISTRACTOR_APPS_CATALOG when Android search matches 0 installed apps', async () => {
    const hub = mountHub({
      locale: 'en',
      hasProEntitlement: true,
      onOpenPaywall: vi.fn(),
    });
    await flushMicrotasks();

    expect(hub.getText()).toContain('Instagram');

    const searchInput = hub.findInputByPlaceholder('Search installed apps...');
    expect(searchInput).toBeDefined();
    (searchInput!.props.onChange as (e: { target: { value: string } }) => void)({
      target: { value: 'nonexistent-app-xyz' },
    });
    await flushMicrotasks();

    const text = hub.getText();
    expect(text).toContain('No matching apps found.');
    expect(text).not.toContain('Reddit');
    expect(text).not.toContain('Pinterest');
    hub.unmount();
  });

  it('Bug 3a: rapid handleSelectSoundscape("RAIN_VELVET") followed immediately by handleStartSession before Preferences.set resolves preserves RAIN_VELVET', async () => {
    const hub = mountHub({
      locale: 'en',
      hasProEntitlement: true,
      onOpenPaywall: vi.fn(),
    });
    await flushMicrotasks();

    let releasePrefSet!: () => void;
    hoisted.prefSetMock.mockImplementationOnce(
      ({ key, value }: { key: string; value: string }) =>
        new Promise<void>((resolve) => {
          releasePrefSet = () => {
            hoisted.prefMap.set(key, value);
            resolve();
          };
        })
    );

    const rainBtn = hub.findButtonByText('Rainfall Texture');
    const startBtn = hub.findButtonByText('Start Focus Shield');
    expect(rainBtn).toBeDefined();
    expect(startBtn).toBeDefined();

    const selectPromise = (rainBtn!.props.onClick as () => Promise<void>)();
    await flushMicrotasks(5);
    const startPromise = (startBtn!.props.onClick as () => Promise<void>)();
    await flushMicrotasks(5);

    releasePrefSet();
    await Promise.all([selectPromise, startPromise]);
    await flushMicrotasks();

    const persisted = JSON.parse(localStorage.getItem(FOCUS_SHIELD_STORAGE_KEY)!) as {
      selectedSoundscape: string;
      activeSession: { soundscapeId: string } | null;
    };
    expect(persisted.selectedSoundscape).toBe('RAIN_VELVET');
    expect(persisted.activeSession?.soundscapeId).toBe('RAIN_VELVET');
    expect(hoisted.soundMocks.activeSoundscape).toBe('RAIN_VELVET');
    expect(hoisted.soundMocks.startFocusSoundscape).toHaveBeenCalledWith('RAIN_VELVET');
    hub.unmount();
  });

  it('Bug 3b: rapid double handleToggleAppId before Preferences.set resolves applies both toggles without lost updates', async () => {
    hoisted.shieldMocks.getInstalledApps.mockResolvedValue({
      apps: [
        { id: 'com.instagram.android', label: 'Instagram', isRecommendedDistractor: true },
        { id: 'com.zhiliaoapp.musically', label: 'TikTok', isRecommendedDistractor: true },
        { id: 'com.google.android.youtube', label: 'YouTube', isRecommendedDistractor: true },
      ],
    });

    const hub = mountHub({
      locale: 'en',
      hasProEntitlement: true,
      onOpenPaywall: vi.fn(),
    });
    await flushMicrotasks();

    let releaseFirstPrefSet!: () => void;
    hoisted.prefSetMock.mockImplementationOnce(
      ({ key, value }: { key: string; value: string }) =>
        new Promise<void>((resolve) => {
          releaseFirstPrefSet = () => {
            hoisted.prefMap.set(key, value);
            resolve();
          };
        })
    );

    const igBtn = hub.findButtonByText('Instagram');
    const ttBtn = hub.findButtonByText('TikTok');
    expect(igBtn).toBeDefined();
    expect(ttBtn).toBeDefined();

    const firstToggle = (igBtn!.props.onClick as () => Promise<void>)();
    await flushMicrotasks(5);
    const secondToggle = (ttBtn!.props.onClick as () => Promise<void>)();
    await flushMicrotasks(5);

    releaseFirstPrefSet();
    await Promise.all([firstToggle, secondToggle]);
    await flushMicrotasks();

    const persisted = JSON.parse(localStorage.getItem(FOCUS_SHIELD_STORAGE_KEY)!) as {
      selectedAppIds: string[];
    };
    expect(persisted.selectedAppIds).not.toContain('com.instagram.android');
    expect(persisted.selectedAppIds).not.toContain('com.zhiliaoapp.musically');
    expect(persisted.selectedAppIds).toEqual(['com.google.android.youtube']);
    hub.unmount();
  });

  it('Web SSR/UI: renders localized badge and session statuses in EN and TR with zero WEB_LOCAL_TIMER_ONLY or raw status leakage', async () => {
    hoisted.shieldMocks.platform = 'web';
    hoisted.shieldMocks.isNative = false;
    hoisted.shieldMocks.getCapabilities.mockResolvedValue({
      platform: 'web',
      familyControlsSupported: false,
      familyControlsEntitlementStatus: 'unsupported',
      authorizationStatus: 'unsupported',
      notificationsGranted: false,
      detailMessage: 'Web local timer',
    });

    const t0 = new Date('2026-11-20T10:00:00Z').getTime();
    const seed = createDefaultFocusShieldState(t0);
    seed.sessions = [
      {
        sessionId: 'sess_comp',
        startTimestampMs: t0 - 3_600_000,
        plannedEndTimestampMs: t0 - 1_800_000,
        endTimestampMs: t0 - 1_800_000,
        plannedMin: 30,
        verifiedFocusSeconds: 1800,
        pausedAccumulatedMs: 0,
        pauseStartedAtMs: null,
        pausedUntilMs: null,
        strictMode: false,
        blockedAppIds: ['com.instagram.android'],
        soundscapeId: 'OFF',
        osEnforced: false,
        blockedAttemptCount: 0,
        lastBlockedTimestampMs: null,
        status: 'completed',
      },
      {
        sessionId: 'sess_canc',
        startTimestampMs: t0 - 7_200_000,
        plannedEndTimestampMs: t0 - 5_400_000,
        endTimestampMs: t0 - 6_600_000,
        plannedMin: 30,
        verifiedFocusSeconds: 600,
        pausedAccumulatedMs: 0,
        pauseStartedAtMs: null,
        pausedUntilMs: null,
        strictMode: false,
        blockedAppIds: ['com.instagram.android'],
        soundscapeId: 'OFF',
        osEnforced: false,
        blockedAttemptCount: 0,
        lastBlockedTimestampMs: null,
        status: 'cancelled',
      },
      {
        sessionId: 'sess_intr',
        startTimestampMs: t0 - 10_800_000,
        plannedEndTimestampMs: t0 - 9_000_000,
        endTimestampMs: t0 - 10_200_000,
        plannedMin: 30,
        verifiedFocusSeconds: 600,
        pausedAccumulatedMs: 0,
        pauseStartedAtMs: null,
        pausedUntilMs: null,
        strictMode: false,
        blockedAppIds: ['com.instagram.android'],
        soundscapeId: 'OFF',
        osEnforced: false,
        blockedAttemptCount: 0,
        lastBlockedTimestampMs: null,
        status: 'interrupted',
      },
    ];
    localStorage.setItem(FOCUS_SHIELD_STORAGE_KEY, JSON.stringify(seed));
    hoisted.prefMap.set(FOCUS_SHIELD_STORAGE_KEY, JSON.stringify(seed));

    // English
    const enHub = mountHub({
      locale: 'en',
      hasProEntitlement: true,
      onOpenPaywall: vi.fn(),
    });
    await flushMicrotasks();
    const enHtml = renderToStaticMarkup(enHub.getTree() as ReactElement);
    expect(enHtml).not.toContain('WEB_LOCAL_TIMER_ONLY');
    expect(enHtml).toContain('Local Timer');
    expect(enHtml).toContain('Completed');
    expect(enHtml).toContain('Cancelled');
    expect(enHtml).toContain('Interrupted');
    expect(enHtml).not.toMatch(/>completed<|>cancelled<|>interrupted</);
    enHub.unmount();

    // Turkish
    hoisted.resetHarness();
    const trHub = mountHub({
      locale: 'tr',
      hasProEntitlement: true,
      onOpenPaywall: vi.fn(),
    });
    await flushMicrotasks();
    const trHtml = renderToStaticMarkup(trHub.getTree() as ReactElement);
    expect(trHtml).not.toContain('WEB_LOCAL_TIMER_ONLY');
    expect(trHtml).toContain('Yerel Zamanlayıcı');
    expect(trHtml).toContain('Tamamlandı');
    expect(trHtml).toContain('İptal Edildi');
    expect(trHtml).toContain('Kesintiye Uğradı');
    expect(trHtml).not.toMatch(/>completed<|>cancelled<|>interrupted</);
    trHub.unmount();
  });

  it('Bug 3c (2A): window.focus refreshCapabilitiesAndState() vs clearFocusShieldStorage() while Preferences.set is pending does not resurrect wiped session', async () => {
    const t0 = new Date('2026-11-20T13:00:00Z').getTime();
    vi.useFakeTimers();
    vi.setSystemTime(t0);

    const seed = createDefaultFocusShieldState(t0);
    seed.activeSession = {
      sessionId: 'sess_ui_hydrate_wipe',
      startTimestampMs: t0,
      plannedEndTimestampMs: t0 + 25 * 60_000,
      endTimestampMs: null,
      plannedMin: 25,
      verifiedFocusSeconds: 0,
      pausedAccumulatedMs: 0,
      pauseStartedAtMs: null,
      pausedUntilMs: null,
      strictMode: false,
      blockedAppIds: ['com.instagram.android'],
      soundscapeId: 'OFF',
      osEnforced: true,
      blockedAttemptCount: 0,
      lastBlockedTimestampMs: null,
      status: 'active',
    };
    localStorage.setItem(FOCUS_SHIELD_STORAGE_KEY, JSON.stringify(seed));
    hoisted.prefMap.set(FOCUS_SHIELD_STORAGE_KEY, JSON.stringify(seed));
    hoisted.shieldMocks.getBlockingStatus.mockResolvedValue({
      active: true,
      osEnforced: true,
      activeSessionId: 'sess_ui_hydrate_wipe',
      blockedAttemptCount: 0,
    });

    const hub = mountHub({
      locale: 'en',
      hasProEntitlement: true,
      onOpenPaywall: vi.fn(),
    });
    await flushMicrotasks();

    let releasePrefSet!: () => void;
    hoisted.prefSetMock.mockImplementationOnce(
      ({ key, value }: { key: string; value: string }) =>
        new Promise<void>((resolve) => {
          releasePrefSet = () => {
            hoisted.prefMap.set(key, value);
            resolve();
          };
        })
    );

    for (const fn of windowListeners.get('focus') ?? []) {
      fn();
    }
    await flushMicrotasks(10);

    const clearPromise = clearFocusShieldStorage();
    await flushMicrotasks(5);

    releasePrefSet();
    await clearPromise;
    await flushMicrotasks(40);

    expect(localStorage.getItem(FOCUS_SHIELD_STORAGE_KEY)).toBeNull();
    expect(hoisted.prefMap.has(FOCUS_SHIELD_STORAGE_KEY)).toBe(false);
    expect(hub.getText()).toContain('Start Focus Shield');
    expect(hub.getText()).not.toContain('FOCUS SESSION ACTIVE');
    hub.unmount();
  });

  it('Bug 3c (2B): window.focus refreshCapabilitiesAndState() vs same-ms stopFocusSession() while Preferences.set is pending does not resurrect stopped session', async () => {
    const t0 = new Date('2026-11-20T13:05:00Z').getTime();
    vi.useFakeTimers();
    vi.setSystemTime(t0);

    const seed = createDefaultFocusShieldState(t0);
    seed.activeSession = {
      sessionId: 'sess_ui_hydrate_stop',
      startTimestampMs: t0,
      plannedEndTimestampMs: t0 + 25 * 60_000,
      endTimestampMs: null,
      plannedMin: 25,
      verifiedFocusSeconds: 0,
      pausedAccumulatedMs: 0,
      pauseStartedAtMs: null,
      pausedUntilMs: null,
      strictMode: false,
      blockedAppIds: ['com.instagram.android'],
      soundscapeId: 'OFF',
      osEnforced: true,
      blockedAttemptCount: 0,
      lastBlockedTimestampMs: null,
      status: 'active',
    };
    localStorage.setItem(FOCUS_SHIELD_STORAGE_KEY, JSON.stringify(seed));
    hoisted.prefMap.set(FOCUS_SHIELD_STORAGE_KEY, JSON.stringify(seed));
    hoisted.shieldMocks.getBlockingStatus.mockResolvedValue({
      active: true,
      osEnforced: true,
      activeSessionId: 'sess_ui_hydrate_stop',
      blockedAttemptCount: 0,
    });

    const hub = mountHub({
      locale: 'en',
      hasProEntitlement: true,
      onOpenPaywall: vi.fn(),
    });
    await flushMicrotasks();

    let releasePrefSet!: () => void;
    hoisted.prefSetMock.mockImplementationOnce(
      ({ key, value }: { key: string; value: string }) =>
        new Promise<void>((resolve) => {
          releasePrefSet = () => {
            hoisted.prefMap.set(key, value);
            resolve();
          };
        })
    );

    for (const fn of windowListeners.get('focus') ?? []) {
      fn();
    }
    await flushMicrotasks(10);

    const stopPromise = stopFocusSession('cancelled');
    await flushMicrotasks(5);

    releasePrefSet();
    await stopPromise;
    await flushMicrotasks(40);

    const persistedLocal = JSON.parse(localStorage.getItem(FOCUS_SHIELD_STORAGE_KEY)!) as {
      activeSession: unknown;
      sessions: Array<{ status: string }>;
    };
    expect(persistedLocal.activeSession).toBeNull();
    expect(persistedLocal.sessions).toHaveLength(1);
    expect(persistedLocal.sessions[0]?.status).toBe('cancelled');

    const persistedPref = JSON.parse(hoisted.prefMap.get(FOCUS_SHIELD_STORAGE_KEY)!) as {
      activeSession: unknown;
    };
    expect(persistedPref.activeSession).toBeNull();
    expect(hub.getText()).toContain('Start Focus Shield');
    expect(hub.getText()).not.toContain('FOCUS SESSION ACTIVE');
    hub.unmount();
  });

  it('Bug 2C: Preview audio click during in-flight startBlockingSession() is disabled and blocked without leaking Stop Preview UI', async () => {
    const hub = mountHub({
      locale: 'en',
      hasProEntitlement: true,
      onOpenPaywall: vi.fn(),
    });
    await flushMicrotasks();

    let resolveStart!: (val: { active: boolean; osEnforced: boolean }) => void;
    hoisted.shieldMocks.startBlockingSession.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveStart = resolve;
        })
    );

    const preClickPreviewBtn = hub.findButtonsByAriaLabel('Preview Audio')[0]!;
    const startBtn = hub.findButtonByText('Start Focus Shield')!;
    expect(preClickPreviewBtn).toBeDefined();
    expect(startBtn).toBeDefined();

    const startPromise = (startBtn.props.onClick as () => Promise<void>)();
    await flushMicrotasks(10);

    const inFlightPreviewBtns = hub.findButtonsByAriaLabel('Preview Audio');
    expect(inFlightPreviewBtns[0]?.props.disabled).toBe(true);

    // Exercise both post-rerender UI click and stale pre-rerender closure click
    (inFlightPreviewBtns[0]!.props.onClick as () => void)();
    (preClickPreviewBtn.props.onClick as () => void)();

    resolveStart({ active: true, osEnforced: true });
    await startPromise;
    await flushMicrotasks(30);

    expect(hoisted.soundMocks.activeSoundscape).toBe('OFF');

    const endBtn = hub.findButtonByText('End Session');
    expect(endBtn).toBeDefined();
    await (endBtn!.props.onClick as () => Promise<void>)();
    await flushMicrotasks(30);

    expect(hub.getText()).not.toContain('Stop Preview');
    expect(hoisted.soundMocks.activeSoundscape).toBe('OFF');
    hub.unmount();
  });

  it('Schedule race: handleSaveSchedule preserves concurrent handleToggleSchedule enabled state and blockedAppIds', async () => {
    const t0 = new Date('2026-11-20T13:15:00Z').getTime();
    const seed = createDefaultFocusShieldState(t0);
    seed.schedules = [
      {
        id: 'sched_work',
        label: 'Work Block',
        startHour: 9,
        startMinute: 0,
        endHour: 12,
        endMinute: 0,
        daysOfWeek: [1, 2, 3, 4, 5],
        enabled: true,
        strictMode: false,
        blockedAppIds: ['com.instagram.android', 'com.zhiliaoapp.musically'],
      },
    ];
    localStorage.setItem(FOCUS_SHIELD_STORAGE_KEY, JSON.stringify(seed));
    hoisted.prefMap.set(FOCUS_SHIELD_STORAGE_KEY, JSON.stringify(seed));

    const hub = mountHub({
      locale: 'en',
      hasProEntitlement: true,
      onOpenPaywall: vi.fn(),
    });
    await flushMicrotasks();

    // Open schedule editor for sched_work
    const editBtn = hub.findButtonByText('Edit');
    expect(editBtn).toBeDefined();
    (editBtn!.props.onClick as () => void)();
    await flushMicrotasks();

    const nameInput = hub.findInputByPlaceholder('Schedule name');
    expect(nameInput).toBeDefined();
    (nameInput!.props.onChange as (e: { target: { value: string } }) => void)({
      target: { value: 'Morning Deep Focus' },
    });
    await flushMicrotasks();

    // Hold toggle's Preferences.set open while handleSaveSchedule is triggered
    let releaseTogglePrefSet!: () => void;
    hoisted.prefSetMock.mockImplementationOnce(
      ({ key, value }: { key: string; value: string }) =>
        new Promise<void>((resolve) => {
          releaseTogglePrefSet = () => {
            hoisted.prefMap.set(key, value);
            resolve();
          };
        })
    );

    const toggleBtn = hub.findButtonByText('On');
    const saveBtn = hub.findButtonByText('Save');
    expect(toggleBtn).toBeDefined();
    expect(saveBtn).toBeDefined();

    const togglePromise = (toggleBtn!.props.onClick as () => Promise<void>)();
    await flushMicrotasks(5);
    const savePromise = (saveBtn!.props.onClick as () => Promise<void>)();
    await flushMicrotasks(5);

    releaseTogglePrefSet();
    await Promise.all([togglePromise, savePromise]);
    await flushMicrotasks();

    const persisted = JSON.parse(localStorage.getItem(FOCUS_SHIELD_STORAGE_KEY)!) as {
      schedules: Array<{
        id: string;
        label: string;
        enabled: boolean;
        blockedAppIds: string[];
      }>;
    };
    const savedSched = persisted.schedules.find((s) => s.id === 'sched_work');
    expect(savedSched).toBeDefined();
    expect(savedSched!.label).toBe('Morning Deep Focus');
    expect(savedSched!.enabled).toBe(false);
    expect(savedSched!.blockedAppIds).toEqual([
      'com.instagram.android',
      'com.zhiliaoapp.musically',
    ]);
    hub.unmount();
  });

  it('Probe 5b: window.focus auto-completion after plannedEndTimestampMs stops soundscape audio and cancels notification 601', async () => {
    const t0 = new Date('2026-11-20T13:30:00Z').getTime();
    vi.useFakeTimers();
    vi.setSystemTime(t0);

    const hub = mountHub({
      locale: 'en',
      hasProEntitlement: true,
      onOpenPaywall: vi.fn(),
    });
    await flushMicrotasks();

    const gammaBtn = hub.findButtonByText('40Hz Gamma Modulation');
    expect(gammaBtn).toBeDefined();
    await (gammaBtn!.props.onClick as () => Promise<void>)();
    await flushMicrotasks();

    const startBtn = hub.findButtonByText('Start Focus Shield');
    expect(startBtn).toBeDefined();
    await (startBtn!.props.onClick as () => Promise<void>)();
    await flushMicrotasks(30);

    expect(hoisted.soundMocks.activeSoundscape).toBe('GAMMA_40HZ');
    expect(hoisted.notifMocks.schedule).toHaveBeenCalled();

    hoisted.soundMocks.stopFocusSoundscape.mockClear();
    hoisted.notifMocks.cancel.mockClear();

    // Simulate backgrounding / screen lock past plannedEndTimestampMs (45m default) before 1s/10s timers fire
    vi.setSystemTime(t0 + 46 * 60_000);
    for (const fn of windowListeners.get('focus') ?? []) {
      fn();
    }
    await flushMicrotasks(40);

    expect(hoisted.soundMocks.stopFocusSoundscape).toHaveBeenCalled();
    expect(hoisted.soundMocks.activeSoundscape).toBe('OFF');
    expect(hoisted.notifMocks.cancel).toHaveBeenCalledWith({
      notifications: [{ id: 601 }],
    });
    expect(hub.getText()).toContain('Start Focus Shield');
    expect(hub.getText()).not.toContain('FOCUS SESSION ACTIVE');
    expect(hub.getText()).not.toContain('Stop Preview');
    hub.unmount();
  });

  it('Probe 5c: handleToggleSchedule right after plannedEndTimestampMs auto-finalizes expired session, stops audio, and cancels notification 601 without disturbing idle preview', async () => {
    const t0 = new Date('2026-11-20T13:35:00Z').getTime();
    vi.useFakeTimers();
    vi.setSystemTime(t0);

    const seed = createDefaultFocusShieldState(t0);
    seed.schedules = [
      {
        id: 'sched_toggle_cleanup',
        label: 'Afternoon Block',
        startHour: 14,
        startMinute: 0,
        endHour: 16,
        endMinute: 0,
        daysOfWeek: [1, 2, 3, 4, 5],
        enabled: true,
        strictMode: false,
        blockedAppIds: ['com.instagram.android'],
      },
    ];
    localStorage.setItem(FOCUS_SHIELD_STORAGE_KEY, JSON.stringify(seed));
    hoisted.prefMap.set(FOCUS_SHIELD_STORAGE_KEY, JSON.stringify(seed));

    const hub = mountHub({
      locale: 'en',
      hasProEntitlement: true,
      onOpenPaywall: vi.fn(),
    });
    await flushMicrotasks();

    const gammaBtn = hub.findButtonByText('40Hz Gamma Modulation');
    expect(gammaBtn).toBeDefined();
    await (gammaBtn!.props.onClick as () => Promise<void>)();
    await flushMicrotasks();

    const startBtn = hub.findButtonByText('Start Focus Shield');
    expect(startBtn).toBeDefined();
    await (startBtn!.props.onClick as () => Promise<void>)();
    await flushMicrotasks(30);

    expect(hoisted.soundMocks.activeSoundscape).toBe('GAMMA_40HZ');

    hoisted.soundMocks.stopFocusSoundscape.mockClear();
    hoisted.notifMocks.cancel.mockClear();

    // Jump clock past plannedEndTimestampMs before 1s/10s timers fire, then toggle schedule
    vi.setSystemTime(t0 + 46 * 60_000);
    const toggleBtn = hub.findButtonByText('On');
    expect(toggleBtn).toBeDefined();
    await (toggleBtn!.props.onClick as () => Promise<void>)();
    await flushMicrotasks(40);

    expect(hoisted.soundMocks.stopFocusSoundscape).toHaveBeenCalled();
    expect(hoisted.soundMocks.activeSoundscape).toBe('OFF');
    expect(hoisted.notifMocks.cancel).toHaveBeenCalledWith({
      notifications: [{ id: 601 }],
    });
    expect(hub.getText()).toContain('Start Focus Shield');
    expect(hub.getText()).not.toContain('FOCUS SESSION ACTIVE');

    const persisted = JSON.parse(localStorage.getItem(FOCUS_SHIELD_STORAGE_KEY)!) as {
      activeSession: unknown;
      schedules: Array<{ id: string; enabled: boolean }>;
      sessions: Array<{ status: string }>;
    };
    expect(persisted.activeSession).toBeNull();
    expect(persisted.sessions).toHaveLength(1);
    expect(persisted.sessions[0]?.status).toBe('completed');
    expect(persisted.schedules.find((s) => s.id === 'sched_toggle_cleanup')?.enabled).toBe(false);

    // Now idle (hadActive === false): starting preview audio and toggling schedule must NOT stop preview
    const previewBtn = hub.findButtonsByAriaLabel('Preview Audio')[0];
    expect(previewBtn).toBeDefined();
    (previewBtn!.props.onClick as () => void)();
    await flushMicrotasks();
    expect(hoisted.soundMocks.activeSoundscape).toBe('BROWN_NOISE');

    hoisted.soundMocks.stopFocusSoundscape.mockClear();
    hoisted.notifMocks.cancel.mockClear();
    const offToggleBtn = hub.findButtonByText('Off');
    expect(offToggleBtn).toBeDefined();
    await (offToggleBtn!.props.onClick as () => Promise<void>)();
    await flushMicrotasks(20);

    expect(hoisted.soundMocks.activeSoundscape).toBe('BROWN_NOISE');
    expect(hoisted.soundMocks.stopFocusSoundscape).not.toHaveBeenCalled();
    expect(hoisted.notifMocks.cancel).not.toHaveBeenCalled();
    hub.unmount();
  });
});
