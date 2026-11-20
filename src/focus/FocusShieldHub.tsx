import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import {
  AlertTriangle,
  Check,
  Clock,
  Crown,
  Headphones,
  Lock,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  triggerLightClinicalHaptic,
  triggerSelectionHaptic,
} from '../services/hapticsService';
import {
  playVictoryChord,
  startFocusSoundscape,
  stopFocusSoundscape,
} from '../services/soundService';
import {
  evaluateShieldReadiness,
  nativeShieldService,
  type InstalledAppInfo,
  type ShieldCapabilities,
  type ShieldPermissionType,
} from '../services/nativeShieldService';
import {
  applyAppPickerSelection,
  computeFocusMetrics,
  deleteFocusSchedule,
  formatCountdownClock,
  formatDurationSummary,
  isScheduleActiveAt,
  loadFocusShieldState,
  patchFocusShieldState,
  pauseFocusSession,
  reconcileActiveSessionWithNative,
  resumeFocusSession,
  startFocusSession,
  stopFocusSession,
  toggleFocusSchedule,
  toggleSelectedAppId,
  upsertFocusSchedule,
} from './focusShieldStore';
import {
  DISTRACTOR_APPS_CATALOG,
  FOCUS_DURATION_OPTIONS,
  FOCUS_SOUNDSCAPE_OPTIONS,
  type FocusDurationMinutes,
  type FocusSchedule,
  type FocusSessionRecord,
  type FocusShieldState,
  type SoundscapeId,
} from './focusTypes';
import {
  createFocusNotificationCoordinator,
  deriveFocusSessionDisplayState,
  evaluatePlatformOnboardingState,
  formatShieldFallbackReason,
  type FocusNotificationCoordinator,
} from './focusHubLogic';

export {
  createFocusNotificationCoordinator,
  deriveFocusSessionDisplayState,
  evaluatePlatformOnboardingState,
  formatShieldFallbackReason,
};

const DAY_LABELS_TR = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'] as const;
const DAY_LABELS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export interface FocusShieldHubProps {
  locale: 'tr' | 'en';
  hasProEntitlement: boolean;
  onOpenPaywall: () => void;
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

function formatScheduleWindow(s: FocusSchedule): string {
  return `${pad2(s.startHour)}:${pad2(s.startMinute)} – ${pad2(s.endHour)}:${pad2(s.endMinute)}`;
}

function formatSessionStatus(status: FocusSessionRecord['status'], isTr: boolean): string {
  switch (status) {
    case 'completed':
      return isTr ? 'Tamamlandı' : 'Completed';
    case 'cancelled':
      return isTr ? 'İptal Edildi' : 'Cancelled';
    case 'interrupted':
      return isTr ? 'Kesintiye Uğradı' : 'Interrupted';
    case 'paused':
      return isTr ? 'Duraklatıldı' : 'Paused';
    case 'active':
      return isTr ? 'Aktif' : 'Active';
  }
}

const TR_DEFAULT_SCHEDULE_LABELS: Record<string, string> = {
  morning_focus: 'Sabah Odak Bloğu',
  deep_work: 'Derin Çalışma Protokolü',
  sleep_hygiene: 'Akşam Uyku Hijyeni',
};

const EN_DEFAULT_SCHEDULE_IDS = new Set(['morning_focus', 'deep_work', 'sleep_hygiene']);

function scheduleDisplayLabel(id: string, label: string, isTr: boolean): string {
  if (isTr && EN_DEFAULT_SCHEDULE_IDS.has(id) && TR_DEFAULT_SCHEDULE_LABELS[id]) {
    // Only localize untouched default names (user-renamed labels stay as typed).
    const defaults: Record<string, string> = {
      morning_focus: 'Morning Focus Block',
      deep_work: 'Deep Work Protocol',
      sleep_hygiene: 'Evening Sleep Hygiene',
    };
    if (label === defaults[id]) return TR_DEFAULT_SCHEDULE_LABELS[id];
  }
  return label;
}
export const FocusShieldHub: React.FC<FocusShieldHubProps> = ({
  locale,
  hasProEntitlement,
  onOpenPaywall,
}) => {
  const isTr = locale === 'tr';

  const [shieldState, setShieldState] = useState<FocusShieldState>(() =>
    loadFocusShieldState()
  );
  const [capabilities, setCapabilities] = useState<ShieldCapabilities>(() => ({
    platform: nativeShieldService.getPlatform(),
    familyControlsSupported: false,
    familyControlsEntitlementStatus: 'unsupported',
    authorizationStatus: 'unsupported',
    notificationsGranted: false,
    detailMessage: '',
  }));
  const [installedApps, setInstalledApps] = useState<InstalledAppInfo[]>([]);
  const [appSearch, setAppSearch] = useState('');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [previewSoundscape, setPreviewSoundscape] = useState<SoundscapeId>('OFF');
  const [feedbackBanner, setFeedbackBanner] = useState<{
    tone: 'caution' | 'info' | 'optimal';
    message: string;
  } | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  // Schedule creation / editing form state
  const [scheduleEditorOpen, setScheduleEditorOpen] = useState(false);
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(null);
  const [schedLabel, setSchedLabel] = useState('');
  const [schedStartTime, setSchedStartTime] = useState('09:00');
  const [schedEndTime, setSchedEndTime] = useState('12:00');
  const [schedDays, setSchedDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [schedStrict, setSchedStrict] = useState(false);

  const isMountedRef = useRef(true);
  const shieldStateRef = useRef<FocusShieldState>(shieldState);
  shieldStateRef.current = shieldState;
  const mutationEpochRef = useRef(0);
  const previewSoundscapeRef = useRef<SoundscapeId>(previewSoundscape);
  previewSoundscapeRef.current = previewSoundscape;
  const completionLockRef = useRef(false);
  const pauseResumeLockRef = useRef(false);
  const busyActionRef = useRef(false);

  const notificationCoordinatorRef = useRef<FocusNotificationCoordinator | null>(null);
  if (!notificationCoordinatorRef.current) {
    notificationCoordinatorRef.current = createFocusNotificationCoordinator({
      isNativePlatform: () => Capacitor.isNativePlatform(),
      requestPermissions: () => LocalNotifications.requestPermissions(),
      cancel: (options) => LocalNotifications.cancel(options),
      schedule: (options) => LocalNotifications.schedule(options),
    });
  }

  const commitShieldState = useCallback((next: FocusShieldState) => {
    if (!isMountedRef.current) return;
    const hadActive = Boolean(shieldStateRef.current.activeSession);
    shieldStateRef.current = next;
    setShieldState(next);
    if (hadActive && next.activeSession === null) {
      stopFocusSoundscape();
      previewSoundscapeRef.current = 'OFF';
      setPreviewSoundscape('OFF');
      void notificationCoordinatorRef.current?.cancelCompletionAlert();
    }
  }, []);

  const beginUserMutation = useCallback(() => {
    mutationEpochRef.current += 1;
  }, []);

  const refreshCapabilitiesAndState = useCallback(async () => {
    const startEpoch = mutationEpochRef.current;
    try {
      const { state: reconciled } = await reconcileActiveSessionWithNative(
        nativeShieldService
      );
      if (!isMountedRef.current) return;
      if (mutationEpochRef.current === startEpoch) {
        commitShieldState(reconciled);
      }

      const caps = await nativeShieldService.getCapabilities();
      if (!isMountedRef.current) return;
      setCapabilities(caps);

      if (caps.platform === 'android') {
        const appsRes = await nativeShieldService.getInstalledApps();
        if (!isMountedRef.current) return;
        setInstalledApps(appsRes.apps);
      }
    } catch {
      // Keep last valid state cleanly
    }
  }, [commitShieldState]);

  // Initial mount hydration + window focus / visibilitychange refresh
  useEffect(() => {
    isMountedRef.current = true;
    void refreshCapabilitiesAndState();

    const onFocusOrVisible = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      void refreshCapabilitiesAndState();
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('focus', onFocusOrVisible);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onFocusOrVisible);
    }

    return () => {
      isMountedRef.current = false;
      notificationCoordinatorRef.current?.invalidate();
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', onFocusOrVisible);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onFocusOrVisible);
      }
      stopFocusSoundscape();
    };
  }, [refreshCapabilitiesAndState]);

  const activeSession = shieldState.activeSession;

  // Periodic 10s reconciliation while session is active/paused
  useEffect(() => {
    if (!activeSession) {
      completionLockRef.current = false;
      pauseResumeLockRef.current = false;
      return;
    }

    const interval = window.setInterval(() => {
      const startEpoch = mutationEpochRef.current;
      void (async () => {
        try {
          const { state } = await reconcileActiveSessionWithNative();
          if (!isMountedRef.current) return;
          if (mutationEpochRef.current === startEpoch) {
            commitShieldState(state);
          }
        } catch {
          // Ignore transient bridge errors
        }
      })();
    }, 10_000);

    return () => {
      if (typeof window !== 'undefined') {
        window.clearInterval(interval);
      }
    };
  }, [activeSession?.sessionId, commitShieldState]);

  // 1s ticker while session active or paused
  useEffect(() => {
    if (!activeSession) return;
    setNowMs(Date.now());
    const ticker = window.setInterval(() => {
      const tickNow = Date.now();
      setNowMs(tickNow);

      // Pause expiry auto-resume (ref-locked)
      if (
        activeSession.status === 'paused' &&
        activeSession.pausedUntilMs !== null &&
        tickNow >= activeSession.pausedUntilMs &&
        !pauseResumeLockRef.current
      ) {
        pauseResumeLockRef.current = true;
        beginUserMutation();
        void (async () => {
          try {
            const outcome = await resumeFocusSession();
            if (!isMountedRef.current) {
              stopFocusSoundscape();
              return;
            }
            commitShieldState(outcome.state);
            if (outcome.resumed && outcome.state.activeSession) {
              const sc = outcome.state.activeSession.soundscapeId;
              if (sc !== 'OFF') {
                startFocusSoundscape(sc);
              } else {
                stopFocusSoundscape();
              }
              const remSec = Math.max(
                1,
                Math.ceil((outcome.state.activeSession.plannedEndTimestampMs - Date.now()) / 1000)
              );
              void notificationCoordinatorRef.current?.scheduleCompletionAlert(
                remSec,
                locale,
                () => isMountedRef.current
              );
            }
          } finally {
            pauseResumeLockRef.current = false;
          }
        })();
      }

      // Active session expiry auto-completion (ref-locked)
      if (
        activeSession.status === 'active' &&
        tickNow >= activeSession.plannedEndTimestampMs &&
        !completionLockRef.current
      ) {
        completionLockRef.current = true;
        beginUserMutation();
        void (async () => {
          try {
            const { state } = await reconcileActiveSessionWithNative();
            if (!isMountedRef.current) {
              stopFocusSoundscape();
              void notificationCoordinatorRef.current?.cancelCompletionAlert();
              return;
            }
            commitShieldState(state);
            playVictoryChord();
            void triggerLightClinicalHaptic();
          } finally {
            completionLockRef.current = false;
          }
        })();
      }
    }, 1000);

    return () => {
      if (typeof window !== 'undefined') {
        window.clearInterval(ticker);
      }
    };
  }, [activeSession, beginUserMutation, commitShieldState, locale]);

  const readiness = useMemo(() => evaluateShieldReadiness(capabilities), [capabilities]);
  const onboarding = useMemo(
    () => evaluatePlatformOnboardingState(capabilities, readiness),
    [capabilities, readiness]
  );
  const displayState = useMemo(
    () => deriveFocusSessionDisplayState(activeSession, nowMs),
    [activeSession, nowMs]
  );
  const metrics = useMemo(
    () => computeFocusMetrics(shieldState, nowMs),
    [shieldState, nowMs]
  );

  const showStrictNotice = useCallback(() => {
    if (!isMountedRef.current) return;
    setFeedbackBanner({
      tone: 'caution',
      message: isTr
        ? 'Katı Mod aktif: Oturum veya aktif katı program bitene kadar değişiklikler kilitlidir.'
        : 'Strict Mode active: Changes that weaken an active session or strict schedule are locked.',
    });
  }, [isTr]);

  const handleRequestAuth = async () => {
    if (busyAction || busyActionRef.current) return;
    busyActionRef.current = true;
    setBusyAction(true);
    try {
      void triggerSelectionHaptic();
      const res = await nativeShieldService.requestAuthorization();
      await refreshCapabilitiesAndState();
      if (isMountedRef.current && !res.granted && res.detailMessage) {
        setFeedbackBanner({ tone: 'caution', message: res.detailMessage });
      }
    } finally {
      busyActionRef.current = false;
      if (isMountedRef.current) {
        setBusyAction(false);
      }
    }
  };

  const handleOpenPermission = async (permission: ShieldPermissionType) => {
    void triggerSelectionHaptic();
    await nativeShieldService.openPermissionSettings(permission);
  };

  const handlePresentAppPicker = async () => {
    if (busyAction || busyActionRef.current) return;
    beginUserMutation();
    busyActionRef.current = true;
    setBusyAction(true);
    try {
      void triggerSelectionHaptic();
      const pickerRes = await nativeShieldService.presentAppPicker({
        selectedIds: shieldStateRef.current.selectedAppIds,
      });
      if (!pickerRes.cancelled) {
        const outcome = await applyAppPickerSelection(pickerRes, nativeShieldService);
        if (!isMountedRef.current) return;
        commitShieldState(outcome.state);
        if (outcome.blockedByStrictMode) {
          showStrictNotice();
        }
      }
    } finally {
      busyActionRef.current = false;
      if (isMountedRef.current) {
        setBusyAction(false);
      }
    }
  };

  const handleToggleAppId = async (appId: string) => {
    void triggerSelectionHaptic();
    beginUserMutation();
    const outcome = await toggleSelectedAppId(appId, nativeShieldService);
    if (!isMountedRef.current) return;
    commitShieldState(outcome.state);
    if (outcome.blockedByStrictMode) {
      showStrictNotice();
    }
  };

  const handleSelectDuration = async (minutes: FocusDurationMinutes) => {
    void triggerSelectionHaptic();
    beginUserMutation();
    const saved = await patchFocusShieldState((latest) => ({
      ...latest,
      selectedDurationMin: minutes,
    }));
    commitShieldState(saved);
  };

  const handleTogglePreStrictMode = async () => {
    void triggerSelectionHaptic();
    if (!hasProEntitlement && !shieldStateRef.current.strictMode) {
      onOpenPaywall();
      return;
    }
    beginUserMutation();
    const saved = await patchFocusShieldState((latest) => ({
      ...latest,
      strictMode: !latest.strictMode,
    }));
    commitShieldState(saved);
  };

  const handleSelectSoundscape = async (soundscapeId: SoundscapeId) => {
    void triggerSelectionHaptic();
    const meta = FOCUS_SOUNDSCAPE_OPTIONS.find((s) => s.id === soundscapeId);
    if (meta?.proOnly && !hasProEntitlement) {
      onOpenPaywall();
      return;
    }

    beginUserMutation();
    const saved = await patchFocusShieldState((latest) => {
      if (latest.activeSession) {
        return {
          ...latest,
          selectedSoundscape: soundscapeId,
          activeSession: {
            ...latest.activeSession,
            soundscapeId,
          },
        };
      }
      return {
        ...latest,
        selectedSoundscape: soundscapeId,
      };
    });

    if (!isMountedRef.current) {
      stopFocusSoundscape();
      return;
    }
    commitShieldState(saved);

    if (saved.activeSession) {
      if (saved.activeSession.status === 'active') {
        if (soundscapeId === 'OFF') {
          stopFocusSoundscape();
        } else {
          startFocusSoundscape(soundscapeId);
        }
      }
    } else if (previewSoundscapeRef.current !== 'OFF') {
      if (soundscapeId === 'OFF') {
        stopFocusSoundscape();
        previewSoundscapeRef.current = 'OFF';
        setPreviewSoundscape('OFF');
      } else {
        startFocusSoundscape(soundscapeId);
        previewSoundscapeRef.current = soundscapeId;
        setPreviewSoundscape(soundscapeId);
      }
    }
  };

  const handleTogglePreviewSoundscape = (soundscapeId: SoundscapeId) => {
    if (busyAction || busyActionRef.current || shieldStateRef.current.activeSession) return;
    void triggerSelectionHaptic();
    const meta = FOCUS_SOUNDSCAPE_OPTIONS.find((s) => s.id === soundscapeId);
    if (meta?.proOnly && !hasProEntitlement) {
      onOpenPaywall();
      return;
    }
    if (previewSoundscapeRef.current === soundscapeId || soundscapeId === 'OFF') {
      stopFocusSoundscape();
      previewSoundscapeRef.current = 'OFF';
      setPreviewSoundscape('OFF');
    } else {
      startFocusSoundscape(soundscapeId);
      previewSoundscapeRef.current = soundscapeId;
      setPreviewSoundscape(soundscapeId);
    }
  };

  const handleStartSession = async () => {
    if (busyAction || busyActionRef.current) return;
    const iosSel = shieldStateRef.current.iosSelection;
    if (
      onboarding.platform === 'ios' &&
      readiness.canEnforceOsBlock &&
      iosSel.selectionCount === 0 &&
      !iosSel.selectionToken
    ) {
      setFeedbackBanner({
        tone: 'info',
        message: isTr
          ? 'Önce Ekran Süresi seçicisinden engellenecek uygulamaları seçin.'
          : 'Select apps in Screen Time picker before starting an OS-enforced session.',
      });
      await handlePresentAppPicker();
      return;
    }

    const hadPreview = previewSoundscapeRef.current !== 'OFF';
    beginUserMutation();
    busyActionRef.current = true;
    setBusyAction(true);
    setFeedbackBanner(null);
    let startedWithAudio = false;
    let handledAudio = false;
    try {
      void triggerLightClinicalHaptic();
      previewSoundscapeRef.current = 'OFF';
      setPreviewSoundscape('OFF');
      const outcome = await startFocusSession(
        {
          label: isTr ? 'Odak Kalkanı Oturumu' : 'Focus Shield Session',
        },
        nativeShieldService
      );
      if (!isMountedRef.current) {
        handledAudio = true;
        stopFocusSoundscape();
        return;
      }
      commitShieldState(outcome.state);
      if (outcome.started && outcome.session) {
        handledAudio = true;
        previewSoundscapeRef.current = 'OFF';
        setPreviewSoundscape('OFF');
        if (outcome.session.soundscapeId !== 'OFF') {
          startedWithAudio = true;
          startFocusSoundscape(outcome.session.soundscapeId);
        } else {
          stopFocusSoundscape();
        }
        void notificationCoordinatorRef.current?.scheduleCompletionAlert(
          outcome.session.plannedMin * 60,
          locale,
          () => isMountedRef.current
        );
        if (!outcome.session.osEnforced && outcome.session.fallbackReason) {
          setFeedbackBanner({
            tone: 'info',
            message: formatShieldFallbackReason(outcome.session.fallbackReason, locale),
          });
        }
      }
    } finally {
      const hasResidualPreview = hadPreview || previewSoundscapeRef.current !== 'OFF';
      if (!startedWithAudio) {
        previewSoundscapeRef.current = 'OFF';
        if (isMountedRef.current) {
          setPreviewSoundscape('OFF');
        }
        if (hasResidualPreview && !handledAudio) {
          stopFocusSoundscape();
        }
      }
      busyActionRef.current = false;
      if (isMountedRef.current) {
        setBusyAction(false);
      }
    }
  };

  const handlePauseSession = async () => {
    if (busyAction || busyActionRef.current || !shieldStateRef.current.activeSession) return;
    beginUserMutation();
    busyActionRef.current = true;
    setBusyAction(true);
    try {
      void triggerSelectionHaptic();
      const outcome = await pauseFocusSession(5, nativeShieldService);
      if (outcome.paused) {
        stopFocusSoundscape();
        void notificationCoordinatorRef.current?.cancelCompletionAlert();
      }
      if (!isMountedRef.current) return;
      commitShieldState(outcome.state);
      if (!outcome.paused && outcome.reason === 'STRICT_MODE_ENABLED') {
        showStrictNotice();
      }
    } finally {
      busyActionRef.current = false;
      if (isMountedRef.current) {
        setBusyAction(false);
      }
    }
  };

  const handleResumeSession = async () => {
    if (busyAction || busyActionRef.current || !shieldStateRef.current.activeSession) return;
    beginUserMutation();
    busyActionRef.current = true;
    setBusyAction(true);
    try {
      void triggerLightClinicalHaptic();
      const outcome = await resumeFocusSession(nativeShieldService);
      if (!isMountedRef.current) {
        stopFocusSoundscape();
        return;
      }
      commitShieldState(outcome.state);
      if (outcome.resumed && outcome.state.activeSession) {
        const sc = outcome.state.activeSession.soundscapeId;
        if (sc !== 'OFF') {
          startFocusSoundscape(sc);
        } else {
          stopFocusSoundscape();
        }
        const remSec = Math.max(
          1,
          Math.ceil((outcome.state.activeSession.plannedEndTimestampMs - Date.now()) / 1000)
        );
        void notificationCoordinatorRef.current?.scheduleCompletionAlert(
          remSec,
          locale,
          () => isMountedRef.current
        );
      }
    } finally {
      busyActionRef.current = false;
      if (isMountedRef.current) {
        setBusyAction(false);
      }
    }
  };

  const handleStopSession = async () => {
    if (busyAction || busyActionRef.current || !shieldStateRef.current.activeSession) return;
    beginUserMutation();
    busyActionRef.current = true;
    setBusyAction(true);
    try {
      void triggerSelectionHaptic();
      const outcome = await stopFocusSession('cancelled', nativeShieldService);
      if (!isMountedRef.current) {
        if (outcome.stopped) {
          stopFocusSoundscape();
          void notificationCoordinatorRef.current?.cancelCompletionAlert();
        }
        return;
      }
      commitShieldState(outcome.state);
      if (!outcome.stopped && outcome.reason === 'STRICT_MODE_ENABLED') {
        showStrictNotice();
      }
    } finally {
      busyActionRef.current = false;
      if (isMountedRef.current) {
        setBusyAction(false);
      }
    }
  };

  const handleToggleSchedule = async (scheduleId: string) => {
    void triggerSelectionHaptic();
    beginUserMutation();
    const outcome = await toggleFocusSchedule(scheduleId, undefined, nativeShieldService);
    if (!isMountedRef.current) return;
    commitShieldState(outcome.state);
    if (outcome.blockedByStrictMode) {
      showStrictNotice();
    }
  };

  const handleDeleteSchedule = async (scheduleId: string) => {
    void triggerSelectionHaptic();
    beginUserMutation();
    const outcome = await deleteFocusSchedule(scheduleId, nativeShieldService);
    if (!isMountedRef.current) return;
    commitShieldState(outcome.state);
    if (outcome.blockedByStrictMode) {
      showStrictNotice();
    }
  };

  const openNewScheduleEditor = () => {
    setEditingScheduleId(null);
    setSchedLabel(isTr ? 'Derin Odak Bloğu' : 'Deep Focus Block');
    setSchedStartTime('09:00');
    setSchedEndTime('11:30');
    setSchedDays([1, 2, 3, 4, 5]);
    setSchedStrict(false);
    setScheduleEditorOpen(true);
  };

  const openEditScheduleEditor = (s: FocusSchedule) => {
    setEditingScheduleId(s.id);
    setSchedLabel(scheduleDisplayLabel(s.id, s.label, isTr));
    setSchedStartTime(`${pad2(s.startHour)}:${pad2(s.startMinute)}`);
    setSchedEndTime(`${pad2(s.endHour)}:${pad2(s.endMinute)}`);
    setSchedDays([...s.daysOfWeek]);
    setSchedStrict(s.strictMode);
    setScheduleEditorOpen(true);
  };

  const handleSaveSchedule = async () => {
    beginUserMutation();
    const [shRaw, smRaw] = schedStartTime.split(':');
    const [ehRaw, emRaw] = schedEndTime.split(':');
    const startHour = Math.min(23, Math.max(0, Number.parseInt(shRaw ?? '9', 10) || 0));
    const startMinute = Math.min(59, Math.max(0, Number.parseInt(smRaw ?? '0', 10) || 0));
    const endHour = Math.min(23, Math.max(0, Number.parseInt(ehRaw ?? '12', 10) || 0));
    const endMinute = Math.min(59, Math.max(0, Number.parseInt(emRaw ?? '0', 10) || 0));

    const nextSchedule: FocusSchedule = {
      id: editingScheduleId ?? `sched_${Date.now().toString(36)}`,
      label: schedLabel.trim() || (isTr ? 'Odak Programı' : 'Focus Schedule'),
      startHour,
      startMinute,
      endHour,
      endMinute,
      daysOfWeek: schedDays.length > 0 ? [...schedDays] : [1, 2, 3, 4, 5],
      enabled: true,
      strictMode: schedStrict,
      blockedAppIds: [],
    };

    const outcome = await upsertFocusSchedule(
      nextSchedule,
      nativeShieldService,
      undefined,
      { preserveExistingActivation: Boolean(editingScheduleId) }
    );
    if (!isMountedRef.current) return;
    commitShieldState(outcome.state);
    if (outcome.blockedByStrictMode) {
      showStrictNotice();
      return;
    }
    setScheduleEditorOpen(false);
  };

  // Determine hero shield status badge
  const heroStatusBadge = useMemo(() => {
    if (displayState.mode === 'paused') {
      return {
        label: isTr ? 'Kalkan Duraklatıldı' : 'Shield Paused',
        cls: 'bg-amber-400/20 text-amber-200 border-amber-300/30',
      };
    }
    if (displayState.mode === 'active') {
      return displayState.osEnforced
        ? {
            label: isTr ? 'OS Kalkanı Aktif' : 'OS Shield Enforced',
            cls: 'bg-emerald-400/20 text-emerald-200 border-emerald-300/30',
          }
        : {
            label: isTr ? 'Yerel Odak Sayacı' : 'Local Focus Timer',
            cls: 'bg-sky-400/20 text-sky-200 border-sky-300/30',
          };
    }
    if (onboarding.showEntitlementPendingBanner) {
      return {
        label: isTr ? 'Apple Yetki Onayı Bekleniyor' : 'Pending Apple Entitlement',
        cls: 'bg-amber-400/20 text-amber-200 border-amber-300/30',
      };
    }
    if (onboarding.showAndroidPermissionCards || onboarding.showIosAuthCta) {
      return {
        label: isTr ? 'İzin Gerekli' : 'Permissions Needed',
        cls: 'bg-amber-400/20 text-amber-200 border-amber-300/30',
      };
    }
    if (onboarding.showWebNotice) {
      return {
        label: isTr ? 'Web Yerel Modu' : 'Web Local Timer',
        cls: 'bg-sky-400/20 text-sky-200 border-sky-300/30',
      };
    }
    return {
      label: onboarding.canEnforceOsBlock
        ? isTr
          ? 'OS Kalkanı Hazır'
          : 'OS Shield Ready'
        : isTr
          ? 'Kalkan Hazır'
          : 'Shield Idle',
      cls: 'bg-white/15 text-slate-100 border-white/20',
    };
  }, [displayState.mode, displayState.osEnforced, onboarding, isTr]);

  const filteredAndroidApps = useMemo(() => {
    const q = appSearch.trim().toLowerCase();
    const list = installedApps;
    if (!q) return list;
    return list.filter(
      (a) => a.label.toLowerCase().includes(q) || a.id.toLowerCase().includes(q)
    );
  }, [installedApps, appSearch]);

  const dayLabels = isTr ? DAY_LABELS_TR : DAY_LABELS_EN;
  const nowDate = new Date(nowMs);

  return (
    <div className="space-y-4">
      {/* 1. CLINICAL HERO TELEMETRY CARD */}
      <section className="clinical-hero-surface p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-300" />
            <h1 className="text-[18px] font-extrabold tracking-tight text-white">
              {isTr ? 'Atentia Odak Kalkanı' : 'Atentia Focus Shield'}
            </h1>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-extrabold ${heroStatusBadge.cls}`}
          >
            <Shield className="h-3.5 w-3.5" />
            <span>{heroStatusBadge.label}</span>
          </span>
        </div>

        <p className="mt-1.5 text-[12.5px] font-medium text-slate-300">
          {isTr
            ? 'Doğrulanmış odak süresi, engellenen dikkat dağıtıcı girişimler ve klinik ses modülasyonu.'
            : 'Verified focus duration, OS-intercepted distractor attempts, and clinical acoustic modulation.'}
        </p>

        {/* Authentic Focus Metrics Grid */}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl border border-white/10 bg-white/[0.07] p-3">
            <div className="text-[11px] font-bold text-slate-300">
              {isTr ? 'Bugün Doğrulanan Odak' : "Today's Verified Focus"}
            </div>
            <div className="clinical-metric mt-1 text-[20px] font-extrabold text-white">
              {formatDurationSummary(metrics.verifiedFocusSecondsToday, locale)}
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.07] p-3">
            <div className="text-[11px] font-bold text-slate-300">
              {isTr ? '7 Günlük Doğrulanan Odak' : '7-Day Verified Focus'}
            </div>
            <div className="clinical-metric mt-1 text-[20px] font-extrabold text-white">
              {formatDurationSummary(metrics.verifiedFocusSeconds7d, locale)}
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.07] p-3">
            <div className="text-[11px] font-bold text-slate-300">
              {isTr ? 'Engellenen Girişim (Bugün / Top.)' : 'Blocked Attempts (Today / Total)'}
            </div>
            <div className="clinical-metric mt-1 text-[18px] font-extrabold text-emerald-300">
              {metrics.blockedAttemptsToday}{' '}
              <span className="text-xs font-bold text-slate-300">
                / {metrics.blockedAttemptsTotal}
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.07] p-3">
            <div className="text-[11px] font-bold text-slate-300">
              {isTr ? 'Oturum Tamamlama Oranı' : 'Session Completion Rate'}
            </div>
            <div className="clinical-metric mt-1 text-[18px] font-extrabold text-sky-300">
              {metrics.completionRatePercent !== null
                ? `%${metrics.completionRatePercent}`
                : '—'}
            </div>
          </div>
        </div>
      </section>

      {feedbackBanner && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-2xl border p-3.5 text-xs font-bold ${
            feedbackBanner.tone === 'caution'
              ? 'border-caution/40 bg-cautionSoft text-caution'
              : feedbackBanner.tone === 'optimal'
                ? 'border-optimal/40 bg-optimalSoft text-optimal'
                : 'border-accent/35 bg-accentSoft text-accent'
          }`}
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="flex-1">{feedbackBanner.message}</span>
        </div>
      )}

      {/* 2. PLATFORM READINESS & BLOCKED APPS SELECTOR */}
      <section className="clinical-card space-y-3.5 p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[15.5px] font-extrabold text-ink">
              {isTr ? 'OS Kalkan Durumu & Hedef Uygulamalar' : 'OS Shield Readiness & Blocked Apps'}
            </h2>
            <p className="text-xs font-medium text-muted">
              {onboarding.platform === 'ios'
                ? 'Apple Family Controls · ManagedSettings'
                : onboarding.platform === 'android'
                  ? 'Android UsageStats & Overlay Guard'
                  : isTr
                    ? 'Web Yerel Zamanlayıcı Modu'
                    : 'Web Local Timer Mode'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              void refreshCapabilitiesAndState();
            }}
            aria-label={isTr ? 'Durumu Yenile' : 'Refresh Status'}
            className="rounded-xl border border-hairline bg-surface p-2 text-muted hover:text-ink"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>

        {/* iOS Entitlement Pending Clinical Banner */}
        {onboarding.showEntitlementPendingBanner && (
          <div className="rounded-2xl border border-caution/40 bg-cautionSoft p-4 text-xs leading-relaxed text-ink">
            <div className="flex items-center gap-2 font-extrabold text-caution">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>
                {isTr
                  ? 'Apple Family Controls Dağıtım Yetkisi Onay Bekliyor'
                  : 'Apple Family Controls Entitlement Pending Approval'}
              </span>
            </div>
            <p className="mt-1.5 font-medium text-muted">
              {isTr
                ? `Apple Developer Ekibi (${onboarding.teamId}) için ${onboarding.entitlementId} yetkisi dağıtım onayı aşamasındadır. Onay tamamlanana kadar odak oturumları yerel klinik zamanlayıcı olarak güvenle çalışır.`
                : `Distribution entitlement ${onboarding.entitlementId} is pending Apple approval for Team ${onboarding.teamId}. Focus sessions operate safely as local clinical timers until distribution approval is granted.`}
            </p>
          </div>
        )}

        {/* iOS < 16 unsupported-OS notice */}
        {onboarding.platform === 'ios' && capabilities.authorizationStatus === 'unsupported' && (
          <div className="rounded-2xl border border-hairline bg-surface p-4 text-xs leading-relaxed text-ink">
            <div className="font-extrabold text-ink">
              {isTr ? 'OS Düzeyinde Engelleme Desteklenmiyor' : 'OS-level app blocking not supported'}
            </div>
            <p className="mt-1.5 font-medium text-muted">
              {isTr
                ? 'Uygulama engelleme iOS 16 veya üzeri gerektirir. Odak oturumları yerel zamanlayıcı olarak çalışır.'
                : 'App blocking requires iOS 16 or newer. Focus sessions still run as local timers without OS enforcement.'}
            </p>
          </div>
        )}
        {/* iOS Authorization CTA */}
        {onboarding.showIosAuthCta && (
          <div className="rounded-2xl border border-accent/30 bg-accentSoft p-4 space-y-2.5">
            <div className="text-xs font-extrabold text-accent">
              {onboarding.iosAuthDenied
                ? isTr
                  ? 'Ekran Süresi Yetkisi Reddedildi'
                  : 'Screen Time Permission Denied'
                : isTr
                  ? 'iOS Ekran Süresi Kalkanı Yetkilendirmesi'
                  : 'Authorize Apple Screen Time Shield'}
            </div>
            <p className="text-xs font-medium text-ink">
              {onboarding.iosAuthDenied
                ? isTr
                  ? 'Uygulama engelleme için Ayarlar > Ekran Süresi üzerinden izin verin.'
                  : 'Please enable Screen Time access in iOS Settings to enforce app blocking.'
                : isTr
                  ? 'Seçtiğiniz dikkat dağıtıcı uygulamaları oturum süresince OS düzeyinde kilitlemek için izin verin.'
                  : 'Grant Family Controls authorization so Atentia can shield selected apps at the OS level.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busyAction}
                onClick={() => {
                  void handleRequestAuth();
                }}
                className="clinical-cta px-4 py-2.5 text-xs font-extrabold"
              >
                {isTr ? 'Ekran Süresi İzni Ver' : 'Request Screen Time Access'}
              </button>
              {onboarding.iosAuthDenied && (
                <button
                  type="button"
                  onClick={() => {
                    void handleOpenPermission('app_settings');
                  }}
                  className="rounded-xl border border-hairline bg-card px-3.5 py-2.5 text-xs font-bold text-ink"
                >
                  {isTr ? 'Ayarları Aç' : 'Open Settings'}
                </button>
              )}
            </div>
          </div>
        )}

        {/* iOS FamilyActivityPicker Controls */}
        {onboarding.platform === 'ios' && !onboarding.showEntitlementPendingBanner && (
          <div className="rounded-2xl border border-hairline bg-surface p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-extrabold text-ink">
                  {isTr ? 'Screen Time Uygulama Seçimi' : 'Screen Time App Selection'}
                </div>
                <div className="clinical-metric text-xs font-bold text-muted">
                  {shieldState.iosSelection.selectionCount > 0
                    ? isTr
                      ? `${shieldState.iosSelection.selectionCount} uygulama / kategori seçili`
                      : `${shieldState.iosSelection.selectionCount} apps / categories selected`
                    : isTr
                      ? 'Henüz uygulama seçilmedi'
                      : 'No apps selected yet'}
                </div>
              </div>
              <button
                type="button"
                disabled={busyAction || !readiness.canEnforceOsBlock}
                onClick={() => {
                  void handlePresentAppPicker();
                }}
                className="rounded-xl bg-actionFill px-3.5 py-2 text-xs font-extrabold text-white disabled:opacity-50"
              >
                {isTr ? 'Uygulamaları Seç' : 'Select Blocked Apps'}
              </button>
            </div>
            {shieldState.iosSelection.selectedApps.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {shieldState.iosSelection.selectedApps.map((a) => (
                  <span key={a.id} className="clinical-badge-teal clinical-badge">
                    {a.label}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Android Step-by-Step OS Permission Onboarding Cards */}
        {onboarding.showAndroidPermissionCards && (
          <div className="space-y-2.5 rounded-2xl border border-caution/35 bg-cautionSoft p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-caution">
                {isTr
                  ? 'Android OS Engelleme İzinleri Gerekli'
                  : 'Android OS Blocking Permissions Required'}
              </div>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => {
                  void handleRequestAuth();
                }}
                className="rounded-xl bg-actionFill px-3 py-1.5 text-[11px] font-extrabold text-white"
              >
                {isTr ? 'İzin Akışını Başlat' : 'Authorize Shield'}
              </button>
            </div>

            <div className="space-y-2">
              {onboarding.missingAndroidPermissions.map((perm, idx) => {
                const copy =
                  perm === 'usage_stats'
                    ? {
                        title: isTr ? 'Kullanım Erişimi (Usage Access)' : 'Usage Access',
                        desc: isTr
                          ? 'Ön planda açılan dikkat dağıtıcı uygulamaları algılamak için gereklidir.'
                          : 'Required to detect foreground launches of blocked apps.',
                      }
                    : perm === 'overlay'
                      ? {
                          title: isTr
                            ? 'Diğer Uygulamaların Üzerinde Göster'
                            : 'Display Over Other Apps',
                          desc: isTr
                            ? 'Engellenen uygulama açıldığında Atentia kalkan ekranını gösterir.'
                            : 'Displays the Atentia intercept screen over blocked apps.',
                        }
                      : {
                          title: isTr ? 'Bildirim İzni' : 'Notifications',
                          desc: isTr
                            ? 'Arka plan koruma servisini ve oturum bitiş uyarılarını aktif tutar.'
                            : 'Keeps the foreground shield service active and alerts on completion.',
                        };
                return (
                  <div
                    key={perm}
                    className="flex items-center justify-between gap-3 rounded-xl border border-hairline bg-card p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-extrabold text-ink">
                        {idx + 1}. {copy.title}
                      </div>
                      <div className="mt-0.5 text-[11px] font-medium text-muted">
                        {copy.desc}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void handleOpenPermission(perm);
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-accent bg-accentSoft px-3 py-1.5 text-[11px] font-extrabold text-accent"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      <span>{isTr ? 'Aç' : 'Grant'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Android Launchable App Selector */}
        {onboarding.platform === 'android' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                <input
                  type="text"
                  value={appSearch}
                  onChange={(e) => setAppSearch(e.target.value)}
                  placeholder={isTr ? 'Yüklü uygulama ara...' : 'Search installed apps...'}
                  className="w-full rounded-xl border border-hairline bg-surface py-2 pl-8 pr-3 text-xs font-semibold text-ink outline-none focus:border-accent"
                />
              </div>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => {
                  void handlePresentAppPicker();
                }}
                className="shrink-0 rounded-xl border border-hairline bg-surface px-3 py-2 text-xs font-bold text-ink"
              >
                {isTr ? 'Sistem Seçici' : 'System Picker'}
              </button>
            </div>

            {installedApps.length === 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {DISTRACTOR_APPS_CATALOG.map((app) => {
                  const selected = shieldState.selectedAppIds.includes(app.id);
                  return (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => {
                        void handleToggleAppId(app.id);
                      }}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${
                        selected
                          ? 'border-accent bg-actionFill text-white'
                          : 'border-hairline bg-surface text-ink'
                      }`}
                    >
                      {app.label}
                    </button>
                  );
                })}
              </div>
            ) : filteredAndroidApps.length > 0 ? (
              <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                {filteredAndroidApps.map((app) => {
                  const selected = shieldState.selectedAppIds.includes(app.id);
                  return (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => {
                        void handleToggleAppId(app.id);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                        selected
                          ? 'border-accent bg-accentSoft'
                          : 'border-hairline bg-surface'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-xs font-extrabold text-ink">
                            {app.label}
                          </span>
                          {app.isRecommendedDistractor && (
                            <span className="clinical-badge-teal clinical-badge !py-0.5 !text-[10px]">
                              {isTr ? 'Önerilen' : 'Recommended'}
                            </span>
                          )}
                        </div>
                        <div className="truncate text-[10.5px] font-medium text-muted">
                          {app.id}
                        </div>
                      </div>
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                          selected
                            ? 'border-accent bg-actionFill text-white'
                            : 'border-hairline bg-card'
                        }`}
                      >
                        {selected && <Check className="h-3.5 w-3.5" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="rounded-xl border border-hairline bg-surface px-3 py-4 text-center text-xs font-semibold text-muted">
                {isTr ? 'Eşleşen uygulama bulunamadı.' : 'No matching apps found.'}
              </p>
            )}
          </div>
        )}

        {/* Web Fallback Notice + Catalog Targets */}
        {onboarding.showWebNotice && (
          <div className="space-y-3">
            <div className="rounded-2xl border border-hairline bg-surface p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2 font-extrabold text-ink">
                <span>
                  {isTr ? 'Web Yerel Odak Zamanlayıcısı' : 'Web Local Focus Timer'}
                </span>
                <span className="clinical-badge text-[10px]">
                  {isTr ? 'Yerel Zamanlayıcı' : 'Local Timer'}
                </span>
              </div>
              <p className="mt-1 font-medium text-muted">
                {isTr
                  ? 'Web modu oturumları yerel olarak zamanlar ve kaydeder. Gerçek işletim sistemi düzeyinde uygulama engelleme için iOS veya Android uygulamasını kullanın.'
                  : 'Web mode runs a local focus timer. OS-level app blocking requires the iOS or Android app.'}
              </p>
            </div>

            <div>
              <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                {isTr ? 'Hedef Uygulama Etiketleri' : 'Focus Target App Labels'}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {DISTRACTOR_APPS_CATALOG.map((app) => {
                  const selected = shieldState.selectedAppIds.includes(app.id);
                  return (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => {
                        void handleToggleAppId(app.id);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                        selected
                          ? 'border-accent bg-accentSoft text-accent'
                          : 'border-hairline bg-surface text-muted'
                      }`}
                    >
                      {selected && <Check className="h-3.5 w-3.5" />}
                      <span>{app.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 3. ACTIVE / PAUSED SESSION CONSOLE OR IDLE LAUNCHER */}
      {activeSession ? (
        <section className="clinical-hero-surface space-y-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
              <Clock className="h-4 w-4" />
              <span>
                {displayState.mode === 'paused'
                  ? isTr
                    ? 'DURAKLATILDI'
                    : 'PAUSED'
                  : isTr
                    ? 'ODAK OTURUMU AKTİF'
                    : 'FOCUS SESSION ACTIVE'}
              </span>
            </div>

            <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[11px] font-extrabold text-white">
              {displayState.osEnforced
                ? isTr
                  ? 'OS Kalkanı Devrede'
                  : 'OS-Enforced'
                : isTr
                  ? 'Yerel Zamanlayıcı'
                  : 'Local Timer'}
            </span>
          </div>

          <div className="text-center">
            <div className="clinical-metric text-[46px] font-extrabold leading-none text-white">
              {displayState.mode === 'paused'
                ? formatCountdownClock(displayState.pauseRemainingSeconds)
                : formatCountdownClock(displayState.remainingFocusSeconds)}
            </div>
            <div className="mt-1.5 text-xs font-semibold text-slate-300">
              {displayState.mode === 'paused'
                ? isTr
                  ? `Mola kalan süresi · Odak kalan: ${formatCountdownClock(displayState.remainingFocusSeconds)}`
                  : `Pause remaining · Focus left: ${formatCountdownClock(displayState.remainingFocusSeconds)}`
                : isTr
                  ? `Planlanan süre: ${activeSession.plannedMin} dk · Engellenen girişim: ${displayState.blockedAttemptCount}`
                  : `Planned: ${activeSession.plannedMin}m · Blocked attempts: ${displayState.blockedAttemptCount}`}
            </div>
          </div>

          {/* Live Soundscape Switcher during active session */}
          <div className="rounded-2xl border border-white/12 bg-white/[0.06] p-3">
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-slate-300">
              <Headphones className="h-3.5 w-3.5 text-emerald-300" />
              <span>{isTr ? 'Canlı Ses Modülasyonu' : 'Live Focus Soundscape'}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {FOCUS_SOUNDSCAPE_OPTIONS.map((opt) => {
                const selected = activeSession.soundscapeId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      void handleSelectSoundscape(opt.id);
                    }}
                    className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold ${
                      selected
                        ? 'border-emerald-400 bg-emerald-400/20 text-emerald-200'
                        : 'border-white/15 bg-white/5 text-slate-200'
                    }`}
                  >
                    {opt.proOnly && !hasProEntitlement && <Crown className="h-3 w-3" />}
                    <span>{isTr ? opt.labelTr : opt.labelEn}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Controls keyed strictly on displayState.mode ('paused' vs 'active') */}
          {displayState.mode === 'paused' ? (
            <button
              type="button"
              disabled={busyAction}
              onClick={() => {
                void handleResumeSession();
              }}
              className="clinical-cta flex w-full items-center justify-center gap-2 py-3.5 text-sm font-extrabold"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>{isTr ? 'Odak Kalkanını Sürdür' : 'Resume Focus Shield'}</span>
            </button>
          ) : displayState.isStrictLocked ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/10 px-4 py-3 text-xs font-extrabold text-slate-200">
              <Lock className="h-4 w-4 text-amber-300" />
              <span>
                {isTr
                  ? 'Katı Mod Aktif — Duraklatma ve Erken Durdurma Kilitli'
                  : 'Strict Mode Active — Pause & Early Stop Locked'}
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={busyAction}
                onClick={() => {
                  void handlePauseSession();
                }}
                className="flex items-center justify-center gap-1.5 rounded-2xl border border-white/20 bg-white/10 py-3 text-xs font-extrabold text-white"
              >
                <Pause className="h-4 w-4" />
                <span>{isTr ? '5 dk Duraklat' : 'Pause 5m'}</span>
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => {
                  void handleStopSession();
                }}
                className="flex items-center justify-center gap-1.5 rounded-2xl border border-rose-400/35 bg-rose-500/20 py-3 text-xs font-extrabold text-rose-200"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>{isTr ? 'Oturumu Bitir' : 'End Session'}</span>
              </button>
            </div>
          )}
        </section>
      ) : (
        <section className="clinical-card space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[15.5px] font-extrabold text-ink">
              {isTr ? 'Odak Oturumu Başlat' : 'Launch Focus Session'}
            </h2>
            <button
              type="button"
              onClick={() => {
                void handleTogglePreStrictMode();
              }}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-extrabold ${
                shieldState.strictMode
                  ? 'border-caution bg-cautionSoft text-caution'
                  : 'border-hairline bg-surface text-muted'
              }`}
            >
              <Lock className="h-3.5 w-3.5" />
              <span>{isTr ? 'Katı Mod' : 'Strict Mode'}</span>
              {!hasProEntitlement && <Crown className="h-3 w-3 text-amber-500" />}
            </button>
          </div>

          {/* Duration Presets */}
          <div>
            <div className="mb-1.5 text-xs font-bold text-muted">
              {isTr ? 'Süre Seçimi' : 'Session Duration'}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {FOCUS_DURATION_OPTIONS.map((opt) => {
                const selected = shieldState.selectedDurationMin === opt.minutes;
                return (
                  <button
                    key={opt.minutes}
                    type="button"
                    onClick={() => {
                      void handleSelectDuration(opt.minutes);
                    }}
                    className={`clinical-metric rounded-xl border py-2.5 text-xs font-extrabold transition-colors ${
                      selected
                        ? 'border-accent bg-actionFill text-white shadow-sm'
                        : 'border-hairline bg-surface text-ink'
                    }`}
                  >
                    {isTr ? opt.labelTr : opt.labelEn}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Clinical Soundscape Selector + Preview */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-bold text-muted">
                {isTr ? 'Klinik Ses Atmosferi (40Hz / Akustik)' : 'Focus Soundscape (40Hz / Acoustic)'}
              </span>
              {previewSoundscape !== 'OFF' && (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => handleTogglePreviewSoundscape('OFF')}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-accent"
                >
                  <VolumeX className="h-3.5 w-3.5" />
                  <span>{isTr ? 'Önizlemeyi Durdur' : 'Stop Preview'}</span>
                </button>
              )}
            </div>
            <div className="space-y-1.5">
              {FOCUS_SOUNDSCAPE_OPTIONS.map((opt) => {
                const selected = shieldState.selectedSoundscape === opt.id;
                const isPreviewing = previewSoundscape === opt.id;
                return (
                  <div
                    key={opt.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${
                      selected
                        ? 'border-accent bg-accentSoft'
                        : 'border-hairline bg-surface'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        void handleSelectSoundscape(opt.id);
                      }}
                      className="flex flex-1 items-center gap-2.5 text-left"
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                          selected
                            ? 'border-accent bg-actionFill text-white'
                            : 'border-hairline bg-card'
                        }`}
                      >
                        {selected && <Check className="h-3 w-3" />}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-extrabold text-ink">
                          <span>{isTr ? opt.labelTr : opt.labelEn}</span>
                          {opt.proOnly && (
                            <span className="clinical-badge !py-0 !text-[10px]">Pro</span>
                          )}
                        </div>
                        <div className="text-[11px] font-medium text-muted">
                          {isTr ? opt.sublabelTr : opt.sublabelEn}
                        </div>
                      </div>
                    </button>
                    {opt.id !== 'OFF' && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => handleTogglePreviewSoundscape(opt.id)}
                        aria-label={isTr ? 'Sesi Önizle' : 'Preview Audio'}
                        className={`rounded-lg border px-2 py-1 text-[11px] font-bold ${
                          isPreviewing
                            ? 'border-accent bg-actionFill text-white'
                            : 'border-hairline bg-card text-muted'
                        }`}
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            disabled={busyAction}
            onClick={() => {
              void handleStartSession();
            }}
            className="clinical-cta flex w-full items-center justify-center gap-2 py-4 text-[15.5px] font-extrabold"
          >
            <ShieldCheck className="h-5 w-5" />
            <span>{isTr ? 'Odak Kalkanını Başlat' : 'Start Focus Shield'}</span>
          </button>
        </section>
      )}

      {/* 4. AUTOMATED BLOCKING SCHEDULES */}
      <section className="clinical-card space-y-3 p-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[15.5px] font-extrabold text-ink">
              {isTr ? 'Otomatik Engelleme Programları' : 'Automated Blocking Schedules'}
            </h2>
            <p className="text-xs font-medium text-muted">
              {isTr
                ? `${metrics.activeScheduleCount} aktif program OS kalkanına senkronize`
                : `${metrics.activeScheduleCount} active schedules synced to OS shield`}
            </p>
          </div>
          <button
            type="button"
            onClick={openNewScheduleEditor}
            className="inline-flex items-center gap-1 rounded-xl bg-accentSoft px-3 py-2 text-xs font-extrabold text-accent"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{isTr ? 'Ekle' : 'Add'}</span>
          </button>
        </div>

        {scheduleEditorOpen && (
          <div className="space-y-3 rounded-2xl border border-accent/35 bg-surface p-4">
            <div className="text-xs font-extrabold text-ink">
              {editingScheduleId
                ? isTr
                  ? 'Programı Düzenle'
                  : 'Edit Schedule'
                : isTr
                  ? 'Yeni Odak Programı'
                  : 'New Focus Schedule'}
            </div>
            <input
              type="text"
              value={schedLabel}
              onChange={(e) => setSchedLabel(e.target.value)}
              placeholder={isTr ? 'Program adı' : 'Schedule name'}
              className="w-full rounded-xl border border-hairline bg-card px-3 py-2 text-xs font-bold text-ink"
            />
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[11px] font-bold text-muted">
                {isTr ? 'Başlangıç' : 'Start'}
                <input
                  type="time"
                  value={schedStartTime}
                  onChange={(e) => setSchedStartTime(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-hairline bg-card px-2.5 py-1.5 text-xs font-bold text-ink"
                />
              </label>
              <label className="text-[11px] font-bold text-muted">
                {isTr ? 'Bitiş' : 'End'}
                <input
                  type="time"
                  value={schedEndTime}
                  onChange={(e) => setSchedEndTime(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-hairline bg-card px-2.5 py-1.5 text-xs font-bold text-ink"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {dayLabels.map((lbl, dIdx) => {
                const active = schedDays.includes(dIdx);
                return (
                  <button
                    key={dIdx}
                    type="button"
                    onClick={() =>
                      setSchedDays((prev) =>
                        prev.includes(dIdx) ? prev.filter((x) => x !== dIdx) : [...prev, dIdx]
                      )
                    }
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-extrabold ${
                      active
                        ? 'border-accent bg-actionFill text-white'
                        : 'border-hairline bg-card text-muted'
                    }`}
                  >
                    {lbl}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setSchedStrict((s) => !s)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                  schedStrict
                    ? 'border-caution bg-cautionSoft text-caution'
                    : 'border-hairline bg-card text-muted'
                }`}
              >
                <Lock className="h-3.5 w-3.5" />
                <span>{isTr ? 'Katı Mod Kilidi' : 'Strict Mode Lock'}</span>
              </button>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setScheduleEditorOpen(false)}
                  className="rounded-xl border border-hairline bg-card px-3 py-1.5 text-xs font-bold text-muted"
                >
                  {isTr ? 'Vazgeç' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void handleSaveSchedule();
                  }}
                  className="rounded-xl bg-actionFill px-3.5 py-1.5 text-xs font-extrabold text-white"
                >
                  {isTr ? 'Kaydet' : 'Save'}
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="space-y-2">
          {shieldState.schedules.map((sched) => {
            const activeNow = isScheduleActiveAt(sched, nowDate);
            return (
              <div
                key={sched.id}
                className="rounded-2xl border border-hairline bg-surface p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-extrabold text-ink">{scheduleDisplayLabel(sched.id, sched.label, isTr)}</span>
                      {activeNow && (
                        <span className="clinical-badge clinical-badge-teal !py-0 !text-[10px]">
                          {isTr ? 'ŞU AN AKTİF' : 'ACTIVE NOW'}
                        </span>
                      )}
                      {sched.strictMode && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-cautionSoft px-2 py-0.5 text-[10px] font-bold text-caution">
                          <Lock className="h-2.5 w-2.5" />
                          <span>{isTr ? 'Katı' : 'Strict'}</span>
                        </span>
                      )}
                    </div>
                    <div className="clinical-metric mt-1 text-xs font-bold text-muted">
                      {formatScheduleWindow(sched)} ·{' '}
                      {sched.daysOfWeek.map((d) => dayLabels[d]).join(', ')}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      void handleToggleSchedule(sched.id);
                    }}
                    className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-extrabold ${
                      sched.enabled
                        ? 'bg-optimal text-white'
                        : 'border border-hairline bg-card text-muted'
                    }`}
                  >
                    {sched.enabled ? (isTr ? 'Açık' : 'On') : isTr ? 'Kapalı' : 'Off'}
                  </button>
                </div>

                <div className="mt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => openEditScheduleEditor(sched)}
                    className="text-[11px] font-bold text-accent hover:underline"
                  >
                    {isTr ? 'Düzenle' : 'Edit'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void handleDeleteSchedule(sched.id);
                    }}
                    aria-label={isTr ? 'Programı Sil' : 'Delete Schedule'}
                    className="inline-flex items-center gap-0.5 text-[11px] font-bold text-deviation hover:underline"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>{isTr ? 'Sil' : 'Delete'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. RECENT VERIFIED FOCUS SESSIONS LOG */}
      <section className="clinical-card space-y-2.5 p-5">
        <h2 className="text-[15.5px] font-extrabold text-ink">
          {isTr ? 'Son Doğrulanmış Odak Oturumları' : 'Recent Verified Focus Sessions'}
        </h2>
        {shieldState.sessions.length === 0 ? (
          <p className="text-xs font-medium text-muted">
            {isTr
              ? 'Henüz tamamlanan odak oturumu yok. İlk oturumunuzu yukarıdan başlatabilirsiniz.'
              : 'No completed focus sessions recorded yet. Start your first session above.'}
          </p>
        ) : (
          <div className="divide-y divide-hairline">
            {shieldState.sessions.slice(0, 5).map((sess) => (
              <div
                key={sess.sessionId}
                className="flex items-center justify-between gap-2 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 font-extrabold text-ink">
                    <span>{formatSessionStatus(sess.status, isTr)}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        sess.osEnforced
                          ? 'bg-optimalSoft text-optimal'
                          : 'bg-surface text-muted'
                      }`}
                    >
                      {sess.osEnforced
                        ? isTr
                          ? 'OS-Korumalı'
                          : 'OS-Enforced'
                        : isTr
                          ? 'Yerel'
                          : 'Local'}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] font-medium text-muted">
                    {new Date(sess.startTimestampMs).toLocaleDateString(
                      isTr ? 'tr-TR' : 'en-US',
                      { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }
                    )}{' '}
                    · {sess.blockedAttemptCount}{' '}
                    {isTr ? 'engellenen girişim' : 'blocked'}
                  </div>
                </div>
                <div className="clinical-metric shrink-0 text-sm font-extrabold text-accent">
                  {formatDurationSummary(sess.verifiedFocusSeconds, locale)}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
