import {
  cancelAllScheduledNotificationsAsync,
  getPermissionsAsync,
  scheduleNotificationAsync,
} from 'expo-notifications';

import { reminderPermission, scheduleReminders } from './client';

jest.unmock('./client');
jest.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: { DATE: 'date' },
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  cancelAllScheduledNotificationsAsync: jest.fn(() => Promise.resolve()),
  scheduleNotificationAsync: jest.fn(() => Promise.resolve('id')),
}));

describe('notifications client (S8-1)', () => {
  it('replaces the planned reminders', async () => {
    const at = new Date(2026, 11, 26, 14);
    await scheduleReminders([{ kind: 'meal', at, title: 'Titre', body: 'Texte' }]);

    expect(cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(1);
    expect(scheduleNotificationAsync).toHaveBeenCalledWith({
      content: { title: 'Titre', body: 'Texte', sound: 'default', data: { kind: 'meal' } },
      trigger: { type: 'date', date: at },
    });
  });

  it.each([
    [true, true, 'granted'],
    [false, true, 'undetermined'],
    [false, false, 'denied'],
  ])('reads the permission (%s, %s)', async (granted, canAskAgain, expected) => {
    jest.mocked(getPermissionsAsync).mockResolvedValue({ granted, canAskAgain } as never);
    expect(await reminderPermission()).toBe(expected);
  });
});
