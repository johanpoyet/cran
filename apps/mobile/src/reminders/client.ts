import type { PlannedReminder } from '@cran/shared';
import {
  cancelAllScheduledNotificationsAsync,
  clearLastNotificationResponse,
  getPermissionsAsync,
  requestPermissionsAsync,
  SchedulableTriggerInputTypes,
  scheduleNotificationAsync,
  setNotificationHandler,
  useLastNotificationResponse,
} from 'expo-notifications';

export type ReminderPermission = 'granted' | 'denied' | 'undetermined';

export interface ReminderText {
  title: string;
  body: string;
}

// A reminder due while the app is open is shown too.
setNotificationHandler({
  handleNotification: () =>
    Promise.resolve({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
});

function toPermission({
  granted,
  canAskAgain,
}: {
  granted: boolean;
  canAskAgain: boolean;
}): ReminderPermission {
  if (granted) return 'granted';
  return canAskAgain ? 'undetermined' : 'denied';
}

export async function reminderPermission(): Promise<ReminderPermission> {
  return toPermission(await getPermissionsAsync());
}

/** Shows the question of iOS, once; afterwards only the settings can change the answer. */
export async function requestReminderPermission(): Promise<ReminderPermission> {
  return toPermission(
    await requestPermissionsAsync({
      ios: { allowAlert: true, allowSound: true, allowBadge: false },
    }),
  );
}

export async function cancelReminders(): Promise<void> {
  await cancelAllScheduledNotificationsAsync();
}

/** Replaces the planned reminders: Cran has no other notification. */
export async function scheduleReminders(
  planned: readonly (PlannedReminder & ReminderText)[],
): Promise<void> {
  await cancelReminders();
  for (const { kind, at, title, body } of planned) {
    await scheduleNotificationAsync({
      content: { title, body, sound: 'default', data: { kind } },
      trigger: { type: SchedulableTriggerInputTypes.DATE, date: at },
    });
  }
}

/** `kind` of the reminder just touched, even when it started the app. */
export function useTappedReminder(): unknown {
  return useLastNotificationResponse()?.notification.request.content.data?.kind ?? null;
}

export function clearTappedReminder(): void {
  clearLastNotificationResponse();
}
