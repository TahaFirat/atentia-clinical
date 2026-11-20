import React, { useCallback, useEffect, useRef, useState } from 'react';
import { SplashScreen } from '@capacitor/splash-screen';
import { Capacitor } from '@capacitor/core';
import {
  db,
  ensureUserProfile,
  PRIMARY_PROFILE_ID,
  wipeAllUserData,
} from './db/database';
import { buildFullCompositeReport } from './engine/math/compositeIndex';
import { computePsychometricScores } from './engine/math/psychometrics';
import { hydrateFocusShieldState } from './focus/focusShieldStore';
import { I18nProvider, useI18n } from './i18n/I18nProvider';
import { buildPersonalized21DayProtocol } from './protocol/personalizer';
import {
  applyBehavioralTaskToggle,
  applyExerciseSessionCompletion,
} from './protocol/protocolDaysLogic';
import { resolveInitialAppRoute } from './protocol/userLifecycle';
import { billingService } from './services/billingService';
import { setChronometryHapticsLock } from './services/hapticsService';
import { requestAndScheduleProtocolReminders } from './services/notificationScheduler';
import { WelcomeScreen } from './screens/WelcomeScreen';
import { PostureAndIntentionScreen } from './screens/PostureAndIntentionScreen';
import { SartActiveScreen } from './screens/SartActiveScreen';
import { PvtActiveScreen } from './screens/PvtActiveScreen';
import { TaskSwitchActiveScreen } from './screens/TaskSwitchActiveScreen';
import { ProspectiveMemoryGateScreen } from './screens/ProspectiveMemoryGateScreen';
import { PsychometricScaleScreen } from './screens/PsychometricScaleScreen';
import { TelemetryInputScreen } from './screens/TelemetryInputScreen';
import { TransparencyPaywallScreen } from './screens/TransparencyPaywallScreen';
import { IntegrityReportScreen } from './screens/IntegrityReportScreen';
import {
  ProtocolDashboardScreen,
  type DashboardTab,
} from './screens/ProtocolDashboardScreen';
import {
  buildCaptureFixtureData,
  type CaptureSceneKey,
} from './utils/screenshotSeed';
import type { ProspectiveMemoryResult, RawTrialRecord } from './types/battery';
import type {
  AgeBracket,
  AssessmentSessionRecord,
  CognitiveAxisKey,
  PsychometricResponses,
  TelemetryComputedResult,
  TelemetryInputData,
  UserFocusGoalKey,
  UserProfileRecord,
} from './types/scoring';
import type { ExerciseSessionRecord, ProtocolDayRecord } from './types/protocol';

function mapFocusGoalToDefaultAxis(goal?: UserFocusGoalKey): CognitiveAxisKey {
  switch (goal) {
    case 'SHARP_MEMORY':
      return 'INTENTION_WORKING_MEMORY';
    case 'STUDY_EXAM':
      return 'VIGILANCE_STABILITY';
    case 'WORK_PRODUCTIVITY':
      return 'COGNITIVE_FLEXIBILITY';
    case 'REDUCE_SCROLLING':
    default:
      return 'IMPULSE_INHIBITION';
  }
}

type AppScreenId =
  | 'WELCOME'
  | 'POSTURE_INTENTION'
  | 'SART_ACTIVE'
  | 'PVT_ACTIVE'
  | 'TASK_SWITCH_ACTIVE'
  | 'PM_GATE'
  | 'PSYCHOMETRIC_SCALE'
  | 'TELEMETRY_INPUT'
  | 'TRANSPARENCY_PAYWALL'
  | 'INTEGRITY_REPORT'
  | 'PROTOCOL_DASHBOARD';

interface ActiveAssessmentDraft {
  sessionId: string;
  pmEncodingDurationMs: number;
  detectedHz: number;
  warmupTrials: RawTrialRecord[];
  sartTrials: RawTrialRecord[];
  pvtTrials: RawTrialRecord[];
  switchTrials: RawTrialRecord[];
  pmResult: ProspectiveMemoryResult | null;
  psychometricResponses: PsychometricResponses | null;
}

const createFreshDraft = (): ActiveAssessmentDraft => ({
  sessionId: `ses-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
  pmEncodingDurationMs: 2500,
  detectedHz: 60,
  warmupTrials: [],
  sartTrials: [],
  pvtTrials: [],
  switchTrials: [],
  pmResult: null,
  psychometricResponses: null,
});

const AppShell: React.FC = () => {
  const { locale, setLocale, t } = useI18n();
  const [bootstrapped, setBootstrapped] = useState(false);
  const [screen, setScreen] = useState<AppScreenId>('WELCOME');
  const [initialDashboardTab, setInitialDashboardTab] =
    useState<DashboardTab>('PROTOCOL');
  const [captureScene, setCaptureScene] = useState<CaptureSceneKey | null>(null);
  const hasBootRoutedRef = useRef(false);

  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [sessions, setSessions] = useState<AssessmentSessionRecord[]>([]);
  const [protocolDays, setProtocolDays] = useState<ProtocolDayRecord[]>([]);
  const [exerciseHistory, setExerciseHistory] = useState<ExerciseSessionRecord[]>([]);
  const [hasProEntitlement, setHasProEntitlement] = useState<boolean>(false);

  const [draft, setDraft] = useState<ActiveAssessmentDraft>(() => createFreshDraft());
  const [batteryReturnScreen, setBatteryReturnScreen] = useState<
    'WELCOME' | 'PROTOCOL_DASHBOARD'
  >('WELCOME');

  const reloadLocalDatabaseState = useCallback(async () => {
    const prof = await ensureUserProfile(locale);
    const [allSessions, allProtocolDays, allExercises, entitlement] = await Promise.all([
      db.assessmentSessions.orderBy('createdAtEpochMs').toArray(),
      db.protocolDays.orderBy('dayNumber').toArray(),
      db.exerciseSessions.orderBy('completedAtEpochMs').reverse().toArray(),
      billingService.checkEntitlementStatus(),
    ]);

    setProfile(prof);
    setSessions(allSessions);
    setProtocolDays(allProtocolDays);
    setExerciseHistory(allExercises);
    setHasProEntitlement(entitlement.isActive);
    return {
      prof,
      allSessions,
      allProtocolDays,
      allExercises,
      isProActive: entitlement.isActive,
    };
  }, [locale]);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      if (
        !Capacitor.isNativePlatform() &&
        typeof window !== 'undefined' &&
        (window.location.hostname === '127.0.0.1' ||
          window.location.hostname === 'localhost')
      ) {
        const params = new URLSearchParams(window.location.search);
        const sceneParam = params.get('atentia_capture_scene') as CaptureSceneKey | null;
        const langParam = params.get('lang');
        if (sceneParam) {
          const targetLang: 'tr' | 'en' = langParam === 'en' ? 'en' : 'tr';
          await setLocale(targetLang);
          const fixture = buildCaptureFixtureData(targetLang);
          if (!mounted) return;
          hasBootRoutedRef.current = true;
          setProfile(fixture.profile);
          setSessions(fixture.sessions);
          setProtocolDays(fixture.protocolDays);
          setExerciseHistory(fixture.exerciseHistory);
          setHasProEntitlement(true);
          setCaptureScene(sceneParam);
          setBootstrapped(true);
          return;
        }
      }

      const [loaded, shieldState] = await Promise.all([
        reloadLocalDatabaseState(),
        hydrateFocusShieldState(),
      ]);
      if (!mounted) return;

      if (!hasBootRoutedRef.current) {
        hasBootRoutedRef.current = true;
        const bootDecision = resolveInitialAppRoute({
          profile: loaded.prof,
          sessionsCount: loaded.allSessions.length,
          exerciseHistoryCount: loaded.allExercises.length,
          shieldSessionsCount: shieldState.sessions.length,
          hasActiveShieldSession: shieldState.activeSession !== null,
        });
        setInitialDashboardTab(bootDecision.initialDashboardTab);
        setScreen(bootDecision.screen);
      }

      setBootstrapped(true);
      if (Capacitor.isNativePlatform()) {
        void SplashScreen.hide().catch(() => undefined);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [reloadLocalDatabaseState, setLocale]);

  const handleSelectAgeBracket = async (next: AgeBracket) => {
    await db.userProfile.update(PRIMARY_PROFILE_ID, { ageBracket: next });
    setProfile((prev) => (prev ? { ...prev, ageBracket: next } : prev));
  };

  const handleSelectFocusGoal = async (goal: UserFocusGoalKey) => {
    await db.userProfile.update(PRIMARY_PROFILE_ID, { focusGoal: goal });
    setProfile((prev) => (prev ? { ...prev, focusGoal: goal } : prev));
  };

  const handleSkipOnboardingToApp = async () => {
    if (!profile) return;
    const nowEpoch = Date.now();
    const defaultAxis =
      profile.primaryWeakAxis ?? mapFocusGoalToDefaultAxis(profile.focusGoal);

    await db.transaction('rw', [db.userProfile, db.protocolDays], async () => {
      const existingCount = await db.protocolDays.count();
      if (existingCount === 0) {
        const personalizedDays = buildPersonalized21DayProtocol(defaultAxis);
        await db.protocolDays.bulkPut(personalizedDays);
      }
      await db.userProfile.update(PRIMARY_PROFILE_ID, {
        onboardingCompleted: true,
        protocolStartedAtEpochMs: profile.protocolStartedAtEpochMs ?? nowEpoch,
        primaryWeakAxis: defaultAxis,
      });
    });

    await reloadLocalDatabaseState();
    setInitialDashboardTab('PROTOCOL');
    setScreen('PROTOCOL_DASHBOARD');
  };

  const handleStartNewAssessment = (
    returnTo: 'WELCOME' | 'PROTOCOL_DASHBOARD' = 'WELCOME'
  ) => {
    setBatteryReturnScreen(returnTo);
    setDraft(createFreshDraft());
    setScreen('POSTURE_INTENTION');
  };

  const handleCancelBattery = () => {
    setChronometryHapticsLock(false);
    setDraft(createFreshDraft());
    setScreen(batteryReturnScreen);
  };

  const handleTelemetryAndSynthesize = async (
    source: 'VISION_OCR' | 'MANUAL_OFFLINE' | 'SKIPPED',
    telemetryInput: TelemetryInputData | null,
    telemetryComputed: TelemetryComputedResult | null,
    detectedOs?: string
  ) => {
    if (!profile || !draft.pmResult || !draft.psychometricResponses) return;

    const allRawTrials: RawTrialRecord[] = [
      ...draft.warmupTrials,
      ...draft.sartTrials,
      ...draft.pvtTrials,
      ...draft.switchTrials,
    ];

    const psychoScores = computePsychometricScores(draft.psychometricResponses);
    const baselineSession = sessions[0] ?? null;
    const retestIndex = sessions.length; // 0 for baseline, 1 for first retest, etc.
    const nowEpoch = Date.now();
    const createdAtIso = new Date(nowEpoch).toISOString();

    const report = buildFullCompositeReport({
      sessionId: draft.sessionId,
      createdAtIso,
      ageBracket: profile.ageBracket,
      rawTrials: allRawTrials,
      prospectiveMemory: draft.pmResult,
      psychometrics: psychoScores,
      telemetry: telemetryComputed,
      telemetryInput,
      baselineCiiForRci: baselineSession ? baselineSession.compositeCii : null,
      retestIndex,
    });

    const sessionRecord: AssessmentSessionRecord = {
      sessionId: draft.sessionId,
      createdAtEpochMs: nowEpoch,
      createdAtIso,
      weekIndex: retestIndex,
      retestIndex,
      ageBracket: profile.ageBracket,
      compositeCii: report.compositeCii,
      primaryWeakAxis: report.primaryWeakAxis,
      telemetrySkipped: source === 'SKIPPED',
      psychometricResponses: draft.psychometricResponses,
      report,
    };

    await db.transaction(
      'rw',
      [
        db.rawTrials,
        db.telemetryLogs,
        db.assessmentSessions,
        db.userProfile,
        db.protocolDays,
      ],
      async () => {
        if (allRawTrials.length > 0) {
          await db.rawTrials.bulkAdd(allRawTrials);
        }
        await db.telemetryLogs.put({
          id: `tel-${draft.sessionId}`,
          sessionId: draft.sessionId,
          createdAtEpochMs: nowEpoch,
          source,
          detectedOs,
          input: telemetryInput,
          computed: telemetryComputed,
        });
        await db.assessmentSessions.put(sessionRecord);

        await db.userProfile.update(PRIMARY_PROFILE_ID, {
          onboardingCompleted: true,
          baselineSessionId: profile.baselineSessionId ?? draft.sessionId,
          latestSessionId: draft.sessionId,
          primaryWeakAxis: profile.primaryWeakAxis ?? report.primaryWeakAxis,
        });

        // Initialize 21-day personalized protocol if not yet created
        const existingCount = await db.protocolDays.count();
        if (existingCount === 0) {
          const personalizedDays = buildPersonalized21DayProtocol(
            report.primaryWeakAxis
          );
          await db.protocolDays.bulkPut(personalizedDays);
        } else if (retestIndex >= 1) {
          // Mark corresponding weekly milestone retest completed (Day 7 / 14 / 21)
          const milestoneDay = retestIndex === 1 ? 7 : retestIndex === 2 ? 14 : 21;
          const row = await db.protocolDays.get(milestoneDay);
          if (row) {
            const done = row.exerciseCompleted && row.behavioralTaskCompleted;
            await db.protocolDays.update(milestoneDay, {
              retestCompleted: true,
              isCompleted: done,
              completedAtEpochMs: done ? nowEpoch : row.completedAtEpochMs,
            });
          }
        }
      }
    );

    await reloadLocalDatabaseState();
    const entitlement = await billingService.checkEntitlementStatus();
    if (entitlement.isActive) {
      setScreen('INTEGRITY_REPORT');
    } else {
      setScreen('TRANSPARENCY_PAYWALL');
    }
  };

  const handlePaywallUnlocked = async (usedFreeTrial: boolean) => {
    setHasProEntitlement(true);
    if (usedFreeTrial) {
      const granted = await requestAndScheduleProtocolReminders(t, true);
      if (granted) {
        await db.userProfile.update(PRIMARY_PROFILE_ID, { notificationsEnabled: true });
      }
    }
    const loaded = await reloadLocalDatabaseState();
    setScreen(loaded.allSessions.length > 0 ? 'INTEGRITY_REPORT' : 'PROTOCOL_DASHBOARD');
  };

  const handleStartOrOpenProtocol = async () => {
    setInitialDashboardTab('PROTOCOL');
    if (profile && profile.protocolStartedAtEpochMs === null) {
      const granted = await requestAndScheduleProtocolReminders(t, false);
      await db.userProfile.update(PRIMARY_PROFILE_ID, {
        onboardingCompleted: true,
        protocolStartedAtEpochMs: Date.now(),
        notificationsEnabled: granted,
      });
      await reloadLocalDatabaseState();
      setScreen('PROTOCOL_DASHBOARD');
      return;
    }
    setScreen('PROTOCOL_DASHBOARD');
    if (profile && !profile.onboardingCompleted) {
      void db.userProfile
        .update(PRIMARY_PROFILE_ID, { onboardingCompleted: true })
        .then(() => reloadLocalDatabaseState());
    }
  };

  const handleContinueBasicFree = async () => {
    if (profile) {
      await db.userProfile.update(PRIMARY_PROFILE_ID, {
        onboardingCompleted: true,
        protocolStartedAtEpochMs: profile.protocolStartedAtEpochMs ?? Date.now(),
      });
      await reloadLocalDatabaseState();
    }
    setInitialDashboardTab('PROTOCOL');
    setScreen('PROTOCOL_DASHBOARD');
  };

  const handleToggleBehavioralTask = async (dayNumber: number) => {
    const row = await db.protocolDays.get(dayNumber);
    if (!row) return;
    const updated = applyBehavioralTaskToggle(row);
    await db.protocolDays.update(dayNumber, {
      behavioralTaskCompleted: updated.behavioralTaskCompleted,
      isCompleted: updated.isCompleted,
      completedAtEpochMs: updated.completedAtEpochMs,
    });
    await reloadLocalDatabaseState();
  };

  const handleCompleteExerciseSession = async (record: ExerciseSessionRecord) => {
    await db.exerciseSessions.put(record);
    const row = await db.protocolDays.get(record.dayNumber);
    if (row) {
      const updated = applyExerciseSessionCompletion(row, record);
      await db.protocolDays.update(record.dayNumber, {
        exerciseCompleted: updated.exerciseCompleted,
        completedGameIds: updated.completedGameIds,
        isCompleted: updated.isCompleted,
        completedAtEpochMs: updated.completedAtEpochMs,
      });
    }
    await reloadLocalDatabaseState();
  };

  const handleUpdateProfileFields = async (patch: Partial<UserProfileRecord>) => {
    await db.userProfile.update(PRIMARY_PROFILE_ID, patch);
    setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const handleToggleNotificationsPref = async (enabled: boolean) => {
    await db.userProfile.update(PRIMARY_PROFILE_ID, { notificationsEnabled: enabled });
    await reloadLocalDatabaseState();
  };

  const handleWipeAllData = async () => {
    await wipeAllUserData();
    await billingService.clearLocalEntitlementCache();
    setBatteryReturnScreen('WELCOME');
    setInitialDashboardTab('PROTOCOL');
    setDraft(createFreshDraft());
    await reloadLocalDatabaseState();
    setScreen('WELCOME');
  };

  if (!bootstrapped || !profile) {
    return <div className="safe-screen bg-surface" />;
  }

  if (captureScene !== null && sessions.length > 0) {
    if (captureScene === '01_welcome_lab') {
      return (
        <WelcomeScreen
          ageBracket={profile.ageBracket}
          onSelectAgeBracket={() => undefined}
          focusGoal={profile.focusGoal}
          onSelectFocusGoal={() => undefined}
          hasExistingReport={false}
          hasActiveProtocol={false}
          onStartAssessment={() => undefined}
          onOpenExistingReport={() => undefined}
          onOpenProtocolDashboard={() => undefined}
          onSkipToApp={() => undefined}
        />
      );
    }
    if (captureScene === '02_active_sart_switch') {
      return (
        <ProtocolDashboardScreen
          profile={profile}
          protocolDays={protocolDays}
          sessions={sessions}
          exerciseHistory={exerciseHistory}
          hasProEntitlement={true}
          initialTab="SHIELD"
          onToggleBehavioralTask={async () => undefined}
          onCompleteExerciseSession={async () => undefined}
          onUpdateProfileFields={async () => undefined}
          onOpenPaywall={() => undefined}
          onStartWeeklyRetest={() => undefined}
          onOpenLatestReport={() => undefined}
          onToggleNotificationsPref={async () => undefined}
          onWipeAllData={async () => undefined}
        />
      );
    }
    if (captureScene === '03_integrity_report') {
      return (
        <IntegrityReportScreen
          report={sessions[0]!.report}
          sessionNumber={1}
          hasActiveProtocol={false}
          onProceedToProtocol={() => undefined}
        />
      );
    }
    if (captureScene === '04_protocol_exercise') {
      return (
        <ProtocolDashboardScreen
          profile={profile}
          protocolDays={protocolDays}
          sessions={sessions}
          exerciseHistory={exerciseHistory}
          hasProEntitlement={true}
          initialTab="EXERCISES"
          onToggleBehavioralTask={async () => undefined}
          onCompleteExerciseSession={async () => undefined}
          onUpdateProfileFields={async () => undefined}
          onOpenPaywall={() => undefined}
          onStartWeeklyRetest={() => undefined}
          onOpenLatestReport={() => undefined}
          onToggleNotificationsPref={async () => undefined}
          onWipeAllData={async () => undefined}
        />
      );
    }
    if (captureScene === '05_rci_chart') {
      return (
        <ProtocolDashboardScreen
          profile={profile}
          protocolDays={protocolDays}
          sessions={sessions}
          exerciseHistory={exerciseHistory}
          hasProEntitlement={true}
          initialTab="PROTOCOL"
          initialSelectedDay={5}
          onToggleBehavioralTask={async () => undefined}
          onCompleteExerciseSession={async () => undefined}
          onUpdateProfileFields={async () => undefined}
          onOpenPaywall={() => undefined}
          onStartWeeklyRetest={() => undefined}
          onOpenLatestReport={() => undefined}
          onToggleNotificationsPref={async () => undefined}
          onWipeAllData={async () => undefined}
        />
      );
    }
    if (captureScene === '06_paywall_review') {
      return (
        <TransparencyPaywallScreen
          report={sessions[0]!.report}
          onUnlocked={() => undefined}
          onContinueBasicFree={() => undefined}
        />
      );
    }
  }

  const latestSession = sessions[sessions.length - 1] ?? null;

  switch (screen) {
    case 'WELCOME':
      return (
        <WelcomeScreen
          ageBracket={profile.ageBracket}
          onSelectAgeBracket={(b) => {
            void handleSelectAgeBracket(b);
          }}
          focusGoal={profile.focusGoal}
          onSelectFocusGoal={(g) => {
            void handleSelectFocusGoal(g);
          }}
          hasExistingReport={Boolean(latestSession)}
          hasActiveProtocol={Boolean(profile.protocolStartedAtEpochMs !== null)}
          onStartAssessment={() => handleStartNewAssessment('WELCOME')}
          onOpenExistingReport={() => {
            if (!latestSession) return;
            setScreen(hasProEntitlement ? 'INTEGRITY_REPORT' : 'TRANSPARENCY_PAYWALL');
          }}
          onOpenProtocolDashboard={() => setScreen('PROTOCOL_DASHBOARD')}
          onSkipToApp={() => {
            void handleSkipOnboardingToApp();
          }}
        />
      );

    case 'POSTURE_INTENTION':
      return (
        <PostureAndIntentionScreen
          onBack={() => setScreen(batteryReturnScreen)}
          onStartCalibratedBattery={(pmEncodingDurationMs) => {
            setDraft((prev) => ({ ...prev, pmEncodingDurationMs }));
            setScreen('SART_ACTIVE');
          }}
        />
      );

    case 'SART_ACTIVE':
      return (
        <SartActiveScreen
          sessionId={draft.sessionId}
          onCancel={handleCancelBattery}
          onCompleteSart={(warmupTrials, sartTrials, detectedHz) => {
            setDraft((prev) => ({
              ...prev,
              warmupTrials,
              sartTrials,
              detectedHz,
            }));
            setScreen('PVT_ACTIVE');
          }}
        />
      );

    case 'PVT_ACTIVE':
      return (
        <PvtActiveScreen
          sessionId={draft.sessionId}
          initialHz={draft.detectedHz}
          onCancel={handleCancelBattery}
          onCompletePvt={(pvtTrials, detectedHz) => {
            setDraft((prev) => ({
              ...prev,
              pvtTrials,
              detectedHz,
            }));
            setScreen('TASK_SWITCH_ACTIVE');
          }}
        />
      );

    case 'TASK_SWITCH_ACTIVE':
      return (
        <TaskSwitchActiveScreen
          sessionId={draft.sessionId}
          initialHz={draft.detectedHz}
          onCancel={handleCancelBattery}
          onCompleteTaskSwitch={(switchTrials, detectedHz) => {
            setDraft((prev) => ({
              ...prev,
              switchTrials,
              detectedHz,
            }));
            setScreen('PM_GATE');
          }}
        />
      );

    case 'PM_GATE':
      return (
        <ProspectiveMemoryGateScreen
          encodingDurationMs={draft.pmEncodingDurationMs}
          sartCount={draft.sartTrials.length}
          pvtCount={
            draft.pvtTrials.filter((tr) => tr.actualResponse !== 'FALSE_START').length
          }
          switchCount={draft.switchTrials.length}
          onResolved={(pmResult) => {
            setDraft((prev) => ({ ...prev, pmResult }));
            setScreen('PSYCHOMETRIC_SCALE');
          }}
        />
      );

    case 'PSYCHOMETRIC_SCALE':
      return (
        <PsychometricScaleScreen
          onCompleteScale={(psychometricResponses) => {
            setDraft((prev) => ({ ...prev, psychometricResponses }));
            setScreen('TELEMETRY_INPUT');
          }}
        />
      );

    case 'TELEMETRY_INPUT':
      return (
        <TelemetryInputScreen
          onSubmitTelemetry={(source, input, computed, detectedOs) => {
            void handleTelemetryAndSynthesize(source, input, computed, detectedOs);
          }}
        />
      );

    case 'TRANSPARENCY_PAYWALL':
      return (
        <TransparencyPaywallScreen
          report={latestSession?.report ?? null}
          onUnlocked={(usedTrial) => {
            void handlePaywallUnlocked(usedTrial);
          }}
          onContinueBasicFree={() => {
            void handleContinueBasicFree();
          }}
        />
      );

    case 'INTEGRITY_REPORT':
      if (!latestSession) {
        return null;
      }
      return (
        <IntegrityReportScreen
          report={latestSession.report}
          sessionNumber={sessions.length}
          hasActiveProtocol={profile.protocolStartedAtEpochMs !== null}
          onProceedToProtocol={() => {
            void handleStartOrOpenProtocol();
          }}
        />
      );

    case 'PROTOCOL_DASHBOARD':
      return (
        <ProtocolDashboardScreen
          profile={profile}
          protocolDays={protocolDays}
          sessions={sessions}
          exerciseHistory={exerciseHistory}
          hasProEntitlement={hasProEntitlement}
          initialTab={initialDashboardTab}
          onEntitlementRestored={() => setHasProEntitlement(true)}
          onToggleBehavioralTask={handleToggleBehavioralTask}
          onCompleteExerciseSession={handleCompleteExerciseSession}
          onUpdateProfileFields={handleUpdateProfileFields}
          onOpenPaywall={() => setScreen('TRANSPARENCY_PAYWALL')}
          onStartWeeklyRetest={() => handleStartNewAssessment('PROTOCOL_DASHBOARD')}
          onOpenLatestReport={() => {
            if (latestSession) {
              setScreen('INTEGRITY_REPORT');
            } else {
              handleStartNewAssessment('PROTOCOL_DASHBOARD');
            }
          }}
          onToggleNotificationsPref={handleToggleNotificationsPref}
          onWipeAllData={handleWipeAllData}
        />
      );
  }
};

export const App: React.FC = () => {
  return (
    <I18nProvider>
      <AppShell />
    </I18nProvider>
  );
};

export default App;
