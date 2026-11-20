import type { DashboardTab } from '../screens/ProtocolDashboardScreen';
import type { UserProfileRecord } from '../types/scoring';

export type InitialBootScreen = 'WELCOME' | 'PROTOCOL_DASHBOARD';

export interface UserLifecycleInputs {
  profile: Pick<
    UserProfileRecord,
    'onboardingCompleted' | 'protocolStartedAtEpochMs' | 'baselineSessionId' | 'latestSessionId'
  >;
  sessionsCount: number;
  exerciseHistoryCount: number;
  shieldSessionsCount: number;
  hasActiveShieldSession: boolean;
}

export interface BootRouteDecision {
  isReturningUser: boolean;
  screen: InitialBootScreen;
  initialDashboardTab: DashboardTab;
}

/**
 * Distinguishes an existing/returning user from a brand-new first-launch user
 * using persisted local signals across IndexedDB and FocusShieldStore.
 */
export function isReturningUserState(inputs: UserLifecycleInputs): boolean {
  const {
    profile,
    sessionsCount,
    exerciseHistoryCount,
    shieldSessionsCount,
    hasActiveShieldSession,
  } = inputs;

  return Boolean(
    profile.onboardingCompleted === true ||
      profile.protocolStartedAtEpochMs !== null ||
      profile.baselineSessionId !== null ||
      profile.latestSessionId !== null ||
      sessionsCount > 0 ||
      exerciseHistoryCount > 0 ||
      shieldSessionsCount > 0 ||
      hasActiveShieldSession
  );
}

/**
 * Computes the deterministic initial screen & dashboard tab on app launch:
 * - Brand-new user -> calm `WELCOME` onboarding screen.
 * - Returning user with an active/paused Focus Shield -> `PROTOCOL_DASHBOARD` (`SHIELD` tab).
 * - Returning user in normal daily flow -> `PROTOCOL_DASHBOARD` (`PROTOCOL` / Today tab).
 */
export function resolveInitialAppRoute(inputs: UserLifecycleInputs): BootRouteDecision {
  const returning = isReturningUserState(inputs);
  if (!returning) {
    return {
      isReturningUser: false,
      screen: 'WELCOME',
      initialDashboardTab: 'PROTOCOL',
    };
  }

  return {
    isReturningUser: true,
    screen: 'PROTOCOL_DASHBOARD',
    initialDashboardTab: inputs.hasActiveShieldSession ? 'SHIELD' : 'PROTOCOL',
  };
}

/**
 * Produces a concise, time-of-day aware greeting for returning users.
 */
export function getTimeOfDayGreeting(
  locale: 'tr' | 'en',
  hour24: number,
  displayName?: string
): string {
  const cleanName = displayName?.trim() ?? '';
  const base =
    hour24 >= 5 && hour24 < 12
      ? locale === 'tr'
        ? 'Günaydın'
        : 'Good morning'
      : hour24 >= 12 && hour24 < 18
        ? locale === 'tr'
          ? 'İyi günler'
          : 'Good afternoon'
        : locale === 'tr'
          ? 'İyi akşamlar'
          : 'Good evening';

  return cleanName ? `${base}, ${cleanName}` : base;
}
