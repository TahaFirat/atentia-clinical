import { Capacitor } from '@capacitor/core';
import {
  LocalNotifications,
  Weekday,
  type LocalNotificationSchema,
} from '@capacitor/local-notifications';
import type { TranslationSchema } from '../i18n/schema';

export const NOTIFICATION_IDS = {
  SOCIAL_MIDDAY_NUDGE: 101,
  SOCIAL_AFTERNOON_NUDGE: 102,
  SOCIAL_NIGHT_SHIELD: 103,
  DAILY_WORKOUT_MORNING: 201,
  WEEKLY_RCI_SUNDAY: 301,
  FREE_TRIAL_TRANSPARENCY: 401,
  SOCIAL_BREAK_DONE: 501,
} as const;

export interface SocialShieldSchedulePrefs {
  morningWorkout: boolean;
  middayScrollCheck: boolean;
  afternoonEyeReset: boolean;
  nightScreenShield: boolean;
}

export const DEFAULT_SOCIAL_SHIELD_PREFS: SocialShieldSchedulePrefs = {
  morningWorkout: true,
  middayScrollCheck: true,
  afternoonEyeReset: true,
  nightScreenShield: true,
};

export async function requestAndScheduleProtocolReminders(
  t: TranslationSchema,
  includeTrialTransparencyReminder: boolean,
  prefs: SocialShieldSchedulePrefs = DEFAULT_SOCIAL_SHIELD_PREFS
): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) {
    return true;
  }

  try {
    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') {
      return false;
    }

    const existing = await LocalNotifications.getPending();
    if (existing.notifications.length > 0) {
      await LocalNotifications.cancel({ notifications: existing.notifications });
    }

    const notifications: LocalNotificationSchema[] = [];

    if (prefs.morningWorkout) {
      notifications.push({
        id: NOTIFICATION_IDS.DAILY_WORKOUT_MORNING,
        title: t.notifications.dailyExerciseTitle,
        body: t.notifications.dailyExerciseBody,
        schedule: { on: { hour: 9, minute: 30 }, repeats: true, allowWhileIdle: false },
      });
    }

    if (prefs.middayScrollCheck) {
      notifications.push({
        id: NOTIFICATION_IDS.SOCIAL_MIDDAY_NUDGE,
        title: t.notifications.batchMorningTitle,
        body: t.notifications.batchMorningBody,
        schedule: { on: { hour: 13, minute: 15 }, repeats: true, allowWhileIdle: false },
      });
    }

    if (prefs.afternoonEyeReset) {
      notifications.push({
        id: NOTIFICATION_IDS.SOCIAL_AFTERNOON_NUDGE,
        title: t.notifications.batchAfternoonTitle,
        body: t.notifications.batchAfternoonBody,
        schedule: { on: { hour: 17, minute: 45 }, repeats: true, allowWhileIdle: false },
      });
    }

    if (prefs.nightScreenShield) {
      notifications.push({
        id: NOTIFICATION_IDS.SOCIAL_NIGHT_SHIELD,
        title: t.notifications.batchEveningTitle,
        body: t.notifications.batchEveningBody,
        schedule: { on: { hour: 22, minute: 30 }, repeats: true, allowWhileIdle: false },
      });
    }

    notifications.push({
      id: NOTIFICATION_IDS.WEEKLY_RCI_SUNDAY,
      title: t.notifications.weeklyRciTitle,
      body: t.notifications.weeklyRciBody,
      schedule: {
        on: { weekday: Weekday.Sunday, hour: 11, minute: 0 },
        repeats: true,
        allowWhileIdle: false,
      },
    });

    if (includeTrialTransparencyReminder) {
      notifications.push({
        id: NOTIFICATION_IDS.FREE_TRIAL_TRANSPARENCY,
        title: t.notifications.trialReminderTitle,
        body: t.notifications.trialReminderBody,
        schedule: {
          at: new Date(Date.now() + 48 * 3600 * 1000),
          repeats: false,
          allowWhileIdle: false,
        },
      });
    }

    if (notifications.length > 0) {
      await LocalNotifications.schedule({ notifications });
    }
    return true;
  } catch {
    return false;
  }
}

export async function scheduleSocialBreakCompletionAlert(
  minutes: number,
  locale: 'tr' | 'en'
): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') return;
    await LocalNotifications.schedule({
      notifications: [
        {
          id: NOTIFICATION_IDS.SOCIAL_BREAK_DONE,
          title:
            locale === 'tr'
              ? 'Harika! Odak Molasını Tamamladın 🎯'
              : 'Awesome! Focus Break Complete 🎯',
          body:
            locale === 'tr'
              ? `${minutes} dakika boyunca sosyal medyadan uzak kalarak zihnini dinlendirdin!`
              : `You stayed away from distracting feeds for ${minutes} minutes!`,
          schedule: {
            at: new Date(Date.now() + minutes * 60 * 1000),
            repeats: false,
            allowWhileIdle: false,
          },
        },
      ],
    });
  } catch {
    // Ignore on unsupported environments
  }
}

export async function cancelAllProtocolReminders(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({ notifications: pending.notifications });
    }
  } catch {
    // Ignore when unavailable
  }
}
