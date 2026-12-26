import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { Linking } from 'react-native';

import ProfileScreen from './app/(tabs)/profile';
import ReminderSheet from './app/reminder/[kind]';
import type { LocalDatabase } from './db/types';
import { readReminders } from './profile/settings';
import { reminderPermission, requestReminderPermission } from './reminders/client';
import { setSession, signedIn } from './test/fake-auth-client';
import { createLocalDatabase } from './test/local-database';
import { insertProfile } from './test/targets';

jest.mock('./auth/client', () => jest.requireActual<object>('./test/fake-auth-client'));
jest.mock('expo-crypto', () => ({ getRandomBytes: (count: number) => new Uint8Array(count) }));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light' },
}));
const mockDb: { current: LocalDatabase | null } = { current: null };
jest.mock('./db/client', () => ({
  get localDb() {
    return mockDb.current;
  },
}));

const userId = signedIn.data?.user.id ?? '';
let db: LocalDatabase;

beforeEach(async () => {
  jest.clearAllMocks();
  jest.mocked(reminderPermission).mockResolvedValue('granted');
  db = await createLocalDatabase();
  mockDb.current = db;
  insertProfile(db, userId);
});

async function open() {
  setSession(signedIn);
  await renderRouter(
    { index: ProfileScreen, 'reminder/[kind]': ReminderSheet },
    { initialUrl: '/' },
  );
  await act(() => Promise.resolve());
}
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const settings = () => readReminders(db, userId);

describe('Rappels (S8-1)', () => {
  it('shows the three reminders and turns one on', async () => {
    await open();
    expect(screen.getByText('Si rien de saisi à 14h')).toBeOnTheScreen();
    expect(screen.getByText('Après 7 jours sans pesée, à 8h')).toBeOnTheScreen();
    expect(screen.queryByText(/ne sont pas autorisées/)).toBeNull();

    await fireEvent(screen.getByRole('switch', { name: 'Bilan du dimanche' }), 'valueChange', true);

    expect(settings()?.weeklyReview).toEqual({ enabled: true, time: '19:00' });
    expect(settings()?.meal.enabled).toBe(true);
    expect(requestReminderPermission).not.toHaveBeenCalled();
  });

  it('changes the time of a reminder', async () => {
    await open();
    await fireEvent.press(button(/^Rappel repas/));
    const time = screen.getByLabelText('Heure');
    expect(time).toHaveDisplayValue('14h');
    expect(button('Enregistrer')).toBeDisabled();

    await fireEvent.changeText(time, 'midi');
    await fireEvent.press(button('Enregistrer'));
    expect(screen.getByText('Écris l’heure comme 14h30.')).toBeOnTheScreen();

    await fireEvent.changeText(time, '9h05');
    await fireEvent.press(button('Enregistrer'));
    expect(settings()?.meal).toEqual({ enabled: true, time: '09:05' });
    expect(screen.getByText('Si rien de saisi à 9h05')).toBeOnTheScreen();
  });

  it('asks for the permission, then hides the warning', async () => {
    jest.mocked(reminderPermission).mockResolvedValue('undetermined');
    jest.mocked(requestReminderPermission).mockResolvedValue('granted');
    await open();
    await fireEvent.press(button('Autoriser les notifications'));
    expect(requestReminderPermission).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/ne sont pas autorisées/)).toBeNull();
  });

  it('opens the settings once refused', async () => {
    jest.mocked(reminderPermission).mockResolvedValue('denied');
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await open();
    await fireEvent.press(button('Ouvrir les réglages'));
    expect(openSettings).toHaveBeenCalled();
    expect(requestReminderPermission).not.toHaveBeenCalled();
  });
});
