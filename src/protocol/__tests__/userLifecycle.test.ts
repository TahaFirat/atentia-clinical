import { describe, expect, it } from 'vitest';
import {
  getTimeOfDayGreeting,
  isReturningUserState,
  resolveInitialAppRoute,
} from '../userLifecycle';

const freshProfile = {
  onboardingCompleted: undefined,
  protocolStartedAtEpochMs: null,
  baselineSessionId: null,
  latestSessionId: null,
};

describe('User Lifecycle — New vs. Returning User Routing', () => {
  it('routes a brand-new user with zero history to WELCOME', () => {
    const decision = resolveInitialAppRoute({
      profile: freshProfile,
      sessionsCount: 0,
      exerciseHistoryCount: 0,
      shieldSessionsCount: 0,
      hasActiveShieldSession: false,
    });

    expect(decision).toEqual({
      isReturningUser: false,
      screen: 'WELCOME',
      initialDashboardTab: 'PROTOCOL',
    });
  });

  it('routes a user who skipped onboarding directly to PROTOCOL_DASHBOARD (Today)', () => {
    const decision = resolveInitialAppRoute({
      profile: {
        ...freshProfile,
        onboardingCompleted: true,
        protocolStartedAtEpochMs: 1_700_000_000_000,
      },
      sessionsCount: 0,
      exerciseHistoryCount: 0,
      shieldSessionsCount: 0,
      hasActiveShieldSession: false,
    });

    expect(decision).toEqual({
      isReturningUser: true,
      screen: 'PROTOCOL_DASHBOARD',
      initialDashboardTab: 'PROTOCOL',
    });
  });

  it('routes a returning user with prior assessment sessions straight to Today', () => {
    expect(
      isReturningUserState({
        profile: freshProfile,
        sessionsCount: 1,
        exerciseHistoryCount: 0,
        shieldSessionsCount: 0,
        hasActiveShieldSession: false,
      })
    ).toBe(true);

    const decision = resolveInitialAppRoute({
      profile: freshProfile,
      sessionsCount: 1,
      exerciseHistoryCount: 2,
      shieldSessionsCount: 0,
      hasActiveShieldSession: false,
    });

    expect(decision.screen).toBe('PROTOCOL_DASHBOARD');
    expect(decision.initialDashboardTab).toBe('PROTOCOL');
  });

  it('routes a returning user with an active Focus Shield session straight to SHIELD tab', () => {
    const decision = resolveInitialAppRoute({
      profile: { ...freshProfile, onboardingCompleted: true },
      sessionsCount: 1,
      exerciseHistoryCount: 3,
      shieldSessionsCount: 1,
      hasActiveShieldSession: true,
    });

    expect(decision).toEqual({
      isReturningUser: true,
      screen: 'PROTOCOL_DASHBOARD',
      initialDashboardTab: 'SHIELD',
    });
  });

  it('detects returning state from completed shield sessions even before cognitive test', () => {
    const decision = resolveInitialAppRoute({
      profile: freshProfile,
      sessionsCount: 0,
      exerciseHistoryCount: 0,
      shieldSessionsCount: 2,
      hasActiveShieldSession: false,
    });

    expect(decision.isReturningUser).toBe(true);
    expect(decision.screen).toBe('PROTOCOL_DASHBOARD');
  });

  it('formats localized time-of-day greetings cleanly with and without display name', () => {
    expect(getTimeOfDayGreeting('tr', 9, 'Taha')).toBe('Günaydın, Taha');
    expect(getTimeOfDayGreeting('tr', 14, '')).toBe('İyi günler');
    expect(getTimeOfDayGreeting('tr', 21)).toBe('İyi akşamlar');
    expect(getTimeOfDayGreeting('en', 8, 'Alex')).toBe('Good morning, Alex');
    expect(getTimeOfDayGreeting('en', 15)).toBe('Good afternoon');
    expect(getTimeOfDayGreeting('en', 22)).toBe('Good evening');
  });
});
