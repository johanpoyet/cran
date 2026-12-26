import * as schema from '../db/schema';
import type { LocalDatabase } from '../db/types';
import { setReminder } from '../profile/settings';
import { createLocalDatabase } from '../test/local-database';
import { insertProfile, logMeal } from '../test/targets';
import { addWeighIn } from '../weight/weigh-ins';
import { cancelReminders, reminderPermission, scheduleReminders } from './client';
import { readPlan, refreshReminders, stopReminders } from './plan';

jest.mock('expo-crypto', () => ({
  getRandomBytes: (count: number) =>
    Uint8Array.from({ length: count }, () => Math.floor(Math.random() * 256)),
}));

const alice = '0192f0c0-0000-7000-8000-00000000a11c';
const bob = '0192f0c0-0000-7000-8000-000000000b0b';
const now = new Date(2026, 11, 26, 7);

let db: LocalDatabase;

const next = (kind: string) =>
  readPlan(db, alice, now).find((planned) => planned.kind === kind)?.at;

beforeEach(async () => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now });
  jest.mocked(reminderPermission).mockResolvedValue('granted');
  db = await createLocalDatabase();
  insertProfile(db, alice);
  await stopReminders();
  jest.mocked(cancelReminders).mockClear();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('readPlan (S8-1)', () => {
  it('follows the journal of today, of this user only', () => {
    logMeal(db, bob, '2026-12-26', 500);
    logMeal(db, alice, '2026-12-25', 500);
    expect(next('meal')).toEqual(new Date(2026, 11, 26, 14));

    const id = logMeal(db, alice, '2026-12-26', 500);
    expect(next('meal')).toEqual(new Date(2026, 11, 27, 14));

    // Deleted: nothing is logged any more.
    db.update(schema.logEntries).set({ deletedAt: now }).run();
    expect(id).toBeTruthy();
    expect(next('meal')).toEqual(new Date(2026, 11, 26, 14));
  });

  it('waits a week after the last weigh-in', () => {
    expect(next('weighIn')).toEqual(new Date(2026, 11, 26, 8));
    addWeighIn(db, alice, { weightKg: 68, measuredAt: new Date(2026, 11, 24, 8) });
    addWeighIn(db, alice, { weightKg: 68, measuredAt: new Date(2026, 11, 10, 8) });
    expect(next('weighIn')).toEqual(new Date(2026, 11, 31, 8));
  });

  it('follows the settings, and plans nothing without a profile', () => {
    expect(next('weeklyReview')).toBeUndefined();
    setReminder(db, alice, 'weeklyReview', { enabled: true });
    setReminder(db, alice, 'weeklyReview', { time: '20:30' });
    setReminder(db, alice, 'meal', { enabled: false });
    expect(next('weeklyReview')).toEqual(new Date(2026, 11, 27, 20, 30));
    expect(next('meal')).toBeUndefined();
    expect(readPlan(db, bob, now)).toEqual([]);
    // Sent to the server with the profile.
    expect(
      db.select({ table: schema.pendingChanges.tableName }).from(schema.pendingChanges).all(),
    ).toContainEqual({ table: 'profiles' });
  });
});

describe('refreshReminders (S8-1)', () => {
  it('plans with the French texts, and again only when the plan changes', async () => {
    await refreshReminders(db, alice);
    await refreshReminders(db, alice);
    expect(scheduleReminders).toHaveBeenCalledTimes(1);
    expect(jest.mocked(scheduleReminders).mock.calls[0]?.[0][0]).toEqual({
      kind: 'meal',
      at: new Date(2026, 11, 26, 14),
      title: 'Rien de saisi aujourd’hui',
      body: 'Ajoute ce que tu as mangé, ça prend quelques secondes.',
    });

    logMeal(db, alice, '2026-12-26', 500);
    await refreshReminders(db, alice);
    expect(scheduleReminders).toHaveBeenCalledTimes(2);
  });

  it('plans nothing without the permission, and tries again after a failure', async () => {
    jest.mocked(reminderPermission).mockResolvedValueOnce('undetermined');
    await refreshReminders(db, alice);
    expect(scheduleReminders).not.toHaveBeenCalled();

    jest.mocked(scheduleReminders).mockRejectedValueOnce(new Error('iOS'));
    await expect(refreshReminders(db, alice)).rejects.toThrow('iOS');
    await refreshReminders(db, alice);
    expect(scheduleReminders).toHaveBeenCalledTimes(2);
  });

  it('cancels after a plan still running, when signing out', async () => {
    const order: string[] = [];
    jest.mocked(scheduleReminders).mockImplementationOnce(async () => {
      await Promise.resolve();
      order.push('planned');
    });
    jest.mocked(cancelReminders).mockImplementationOnce(() => {
      order.push('cancelled');
      return Promise.resolve();
    });
    await Promise.all([refreshReminders(db, alice), stopReminders()]);
    expect(order).toEqual(['planned', 'cancelled']);
  });
});
