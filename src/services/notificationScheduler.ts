import { Capacitor } from '@capacitor/core';
import {
  LocalNotifications,
  Weekday,
  type LocalNotificationSchema,
} from '@capacitor/local-notifications';
import type { TranslationSchema } from '../i18n/schema';

export const NOTIFICATION_IDS = {
  BATCH_MORNING: 101,
  BATCH_AFTERNOON: 102,
  BATCH_EVENING: 103,
  DAILY_EXERCISE: 201,
  WEEKLY_RCI_SUNDAY: 301,
  FREE_TRIAL_TRANSPARENCY: 401,
} as const;

export async function requestAndScheduleProtocolReminders(
  t: TranslationSchema,
  includeTrialTransparencyReminder: boolean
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

    const notifications: LocalNotificationSchema[] = [
      {
        id: NOTIFICATION_IDS.BATCH_MORNING,
        title: t.notifications.batchMorningTitle,
        body: t.notifications.batchMorningBody,
        schedule: { on: { hour: 11, minute: 30 }, repeats: true, allowWhileIdle: false },
      },
      {
        id: NOTIFICATION_IDS.BATCH_AFTERNOON,
        title: t.notifications.batchAfternoonTitle,
        body: t.notifications.batchAfternoonBody,
        schedule: { on: { hour: 16, minute: 30 }, repeats: true, allowWhileIdle: false },
      },
      {
        id: NOTIFICATION_IDS.BATCH_EVENING,
        title: t.notifications.batchEveningTitle,
        body: t.notifications.batchEveningBody,
        schedule: { on: { hour: 20, minute: 0 }, repeats: true, allowWhileIdle: false },
      },
      {
        id: NOTIFICATION_IDS.DAILY_EXERCISE,
        title: t.notifications.dailyExerciseTitle,
        body: t.notifications.dailyExerciseBody,
        schedule: { on: { hour: 9, minute: 30 }, repeats: true, allowWhileIdle: false },
      },
      {
        id: NOTIFICATION_IDS.WEEKLY_RCI_SUNDAY,
        title: t.notifications.weeklyRciTitle,
        body: t.notifications.weeklyRciBody,
        schedule: {
          on: { weekday: Weekday.Sunday, hour: 10, minute: 30 },
          repeats: true,
          allowWhileIdle: false,
        },
      },
    ];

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

    await LocalNotifications.schedule({ notifications });
    return true;
  } catch {
    return false;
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
