import { act, renderHook } from '@testing-library/react-native';
import { router } from 'expo-router';
import { AppState } from 'react-native';

import type { AuthStatus } from '../auth';
import { notifyLocalChange } from '../db/changes';
import type { LocalDatabase } from '../db/types';
import { clearTappedReminder, useTappedReminder } from './client';
import { refreshReminders, stopReminders } from './plan';
import { useReminderTap } from './use-reminder-tap';
import { useReminders } from './use-reminders';

jest.mock('./plan', () => ({
  refreshReminders: jest.fn(() => Promise.resolve()),
  stopReminders: jest.fn(() => Promise.resolve()),
}));
jest.mock('expo-router', () => ({ router: { navigate: jest.fn() } }));

const db = {} as LocalDatabase;

beforeEach(() => {
  jest.clearAllMocks();
});

const start = (status: AuthStatus, databaseReady = true) =>
  renderHook(() => {
    useReminders(db, status === 'ready' ? 'alice' : null, status, databaseReady);
  });

describe('useReminders', () => {
  it('plans at launch, at each local change and when the app comes back', async () => {
    const listen = jest.spyOn(AppState, 'addEventListener');
    const { unmount } = await start('ready');
    expect(refreshReminders).toHaveBeenCalledTimes(1);
    await act(() => {
      notifyLocalChange();
    });
    expect(refreshReminders).toHaveBeenCalledTimes(2);
    const onChange = listen.mock.calls.find(([event]) => event === 'change')?.[1];
    await act(() => {
      onChange?.('background');
      onChange?.('active');
    });
    expect(refreshReminders).toHaveBeenCalledTimes(3);

    await unmount();
    notifyLocalChange();
    expect(refreshReminders).toHaveBeenCalledTimes(3);
  });

  it('cancels them once signed out, and waits while the app starts', async () => {
    await start('loading');
    await start('ready', false);
    expect(refreshReminders).not.toHaveBeenCalled();
    expect(stopReminders).not.toHaveBeenCalled();
    await start('signedOut');
    expect(stopReminders).toHaveBeenCalledTimes(1);
  });
});

describe('useReminderTap', () => {
  const tap = (kind: unknown, enabled = true) => {
    jest.mocked(useTappedReminder).mockReturnValue(kind);
    return renderHook(() => {
      useReminderTap(enabled);
    });
  };

  it.each([
    ['meal', '/add'],
    ['weighIn', '/weigh-in'],
    ['weeklyReview', '/journal'],
  ])('opens the screen of %s', async (kind, href) => {
    await tap(kind);
    expect(router.navigate).toHaveBeenCalledWith(href);
    expect(clearTappedReminder).toHaveBeenCalled();
  });

  it('waits for the app, and ignores anything else', async () => {
    await tap('meal', false);
    expect(clearTappedReminder).not.toHaveBeenCalled();
    await tap('other');
    await tap(null);
    expect(router.navigate).not.toHaveBeenCalled();
  });
});
