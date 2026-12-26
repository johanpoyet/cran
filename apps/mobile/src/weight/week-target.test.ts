import { addDays } from '@cran/shared';
import { eq } from 'drizzle-orm';

import * as schema from '../db/schema';
import type { LocalDatabase } from '../db/types';
import { markFirstPullDone } from '../sync/apply-pull';
import { createLocalDatabase } from '../test/local-database';
import { insertProfile, insertWeekTarget } from '../test/targets';
import { closeTargetNotice, readTargetNotice } from './target-notice';
import { readIntakeDays, saveWeekTarget, weekTargetMissing } from './week-target';
import { addWeighIn } from './weigh-ins';

jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  // Not SHA-256, but the same text always gives the same 64 digits, and another one others.
  digestStringAsync: (_: string, text: string) => {
    let hash = 0;
    for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) % 0xffffffff;
    return Promise.resolve(hash.toString(16).padStart(8, '0').repeat(8));
  },
  getRandomBytes: (count: number) =>
    Uint8Array.from({ length: count }, () => Math.floor(Math.random() * 256)),
}));

const alice = '0192f0c0-0000-7000-8000-00000000a11c';
// Monday 28 December 2026; the last full day is Sunday 27.
const monday = new Date(2026, 11, 28, 8, 30);
const sunday = '2026-12-27';

let db: LocalDatabase;
beforeEach(async () => {
  db = await createLocalDatabase();
  markFirstPullDone(db);
});

let entry = 0;
function eat(date: string, kcal: number, meals = 3, userId = alice) {
  (['breakfast', 'lunch', 'dinner', 'snack'] as const).slice(0, meals).forEach((mealType) => {
    entry += 1;
    db.insert(schema.logEntries)
      .values({
        id: `entry-${String(entry)}`,
        userId,
        date,
        mealType,
        label: 'Repas',
        kcal: kcal / meals,
        proteinG: 0,
        carbsG: 0,
        fatG: 0,
        loggedAt: monday,
      })
      .run();
  });
}

/** Weighed on the last 6 Sundays, and 6 weeks fully logged. */
function weeklyHistory(kcalPerDay: number, kgPerWeek: number) {
  for (let week = 0; week < 6; week++) {
    addWeighIn(db, alice, {
      weightKg: 68.6 - week * kgPerWeek,
      measuredAt: new Date(2026, 11, 27 - 7 * week, 8),
    });
  }
  for (let back = 0; back < 42; back++) eat(addDays(sunday, -back), kcalPerDay);
}

const targets = () =>
  db.select().from(schema.weeklyTargets).orderBy(schema.weeklyTargets.weekStart).all();

describe('saveWeekTarget (S7-5)', () => {
  it('adapts the target from weekly weigh-ins, and queues it for the server', async () => {
    insertProfile(db, alice);
    insertWeekTarget(db, alice, '2026-12-21', 2900);
    weeklyHistory(2900, 0.1);
    db.delete(schema.pendingChanges).run();

    expect(await saveWeekTarget(db, alice, monday)).toBe(true);

    // 0.1 kg a week stores 110 kcal a day: 2 790, halfway from 2 650 is 2 720.
    expect(targets().at(-1)).toMatchObject({
      weekStart: '2026-12-28',
      maintenanceKcal: 2720,
      targetKcal: 2970,
      method: 'adaptive',
      status: 'too_slow',
    });
    expect(db.select().from(schema.pendingChanges).all()).toMatchObject([
      { tableName: 'weekly_targets' },
    ]);
    expect(readTargetNotice(db, alice, '2026-12-28')).toEqual({
      weekStart: '2026-12-28',
      targetKcal: 2970,
      changeKcal: 70,
      reason: 'too_slow',
    });
  });

  it('keeps the target without enough data', async () => {
    insertProfile(db, alice);
    insertWeekTarget(db, alice, '2026-12-07', 2900);

    expect(await saveWeekTarget(db, alice, monday)).toBe(true);

    expect(targets().at(-1)).toMatchObject({
      weekStart: '2026-12-28',
      targetKcal: 2900,
      method: 'formula',
      status: 'insufficient_data',
    });
    expect(readTargetNotice(db, alice, '2026-12-28')).toBeNull();
  });

  it('applies the settings changed during the week, even without enough data', async () => {
    insertProfile(db, alice);
    insertWeekTarget(db, alice, '2026-12-21', 2900);
    addWeighIn(db, alice, { weightKg: 68.4, measuredAt: new Date(2026, 11, 27, 8) });
    db.update(schema.profiles).set({ goalRateKgMonth: 0.5, proteinGPerKg: 2 }).run();

    await saveWeekTarget(db, alice, monday);

    expect(targets().at(-1)).toMatchObject({
      maintenanceKcal: 2650,
      targetKcal: 2780,
      proteinG: 137,
      fatG: 86,
      carbsG: 364,
      method: 'formula',
      status: 'insufficient_data',
    });
    expect(readTargetNotice(db, alice, '2026-12-28')).toMatchObject({
      changeKcal: -120,
      reason: 'settings',
    });
  });

  it('runs once a week, with the same id on every phone', async () => {
    insertProfile(db, alice);
    insertWeekTarget(db, alice, '2026-12-21', 2900);
    expect(weekTargetMissing(db, alice, monday)).toBe(true);
    await Promise.all([saveWeekTarget(db, alice, monday), saveWeekTarget(db, alice, monday)]);
    expect(weekTargetMissing(db, alice, monday)).toBe(false);
    expect(await saveWeekTarget(db, alice, new Date(2027, 0, 3, 22))).toBe(false);
    const id = targets().at(-1)?.id;
    expect(targets()).toHaveLength(2);

    db = await createLocalDatabase();
    markFirstPullDone(db);
    insertProfile(db, alice);
    insertWeekTarget(db, alice, '2026-12-21', 2900);
    await saveWeekTarget(db, alice, new Date(2026, 11, 30, 12));
    expect(targets().at(-1)?.id).toBe(id);
  });

  it('waits for the profile, a first target and a complete first pull', async () => {
    expect(await saveWeekTarget(db, alice, monday)).toBe(false);
    insertProfile(db, alice);
    expect(await saveWeekTarget(db, alice, monday)).toBe(false);
    insertWeekTarget(db, alice, '2026-12-21', 2900);
    db.delete(schema.localMeta).where(eq(schema.localMeta.key, 'first_pull_done')).run();
    expect(await saveWeekTarget(db, alice, monday)).toBe(false);
    expect(targets()).toHaveLength(1);
  });

  it('never moves the target by more than 150 kcal from one week to the next', async () => {
    insertProfile(db, alice);
    insertWeekTarget(db, alice, '2026-12-21', 2900);
    weeklyHistory(5000, 0);
    await saveWeekTarget(db, alice, monday);
    expect(targets().at(-1)?.targetKcal).toBe(3050);
  });
});

describe('readIntakeDays', () => {
  it('adds up the calories and the different meals of each day', () => {
    eat('2026-12-20', 2100, 3);
    eat('2026-12-20', 300, 1);
    eat('2026-12-21', 900, 1);
    eat('2026-12-22', 900, 1);
    eat('2026-12-20', 5000, 1, 'bob');
    db.update(schema.logEntries)
      .set({ deletedAt: monday })
      .where(eq(schema.logEntries.date, '2026-12-21'))
      .run();
    const days = readIntakeDays(db, alice, '2026-12-20', '2026-12-21');
    expect(days).toEqual([{ date: '2026-12-20', kcal: 2400, mealCount: 3 }]);
  });
});

describe('readTargetNotice', () => {
  const setStatus = (status: 'too_fast' | 'too_slow' | 'on_track') => {
    db.update(schema.weeklyTargets)
      .set({ status })
      .where(eq(schema.weeklyTargets.weekStart, '2026-12-28'))
      .run();
  };

  it('blames the rate only when it goes with the change', () => {
    insertWeekTarget(db, alice, '2026-12-21', 2900);
    insertWeekTarget(db, alice, '2026-12-28', 2850, 'adaptive');
    const reason = () => readTargetNotice(db, alice, '2026-12-30')?.reason;
    expect(reason()).toBe('measured');
    setStatus('too_slow');
    expect(reason()).toBe('measured');
    setStatus('too_fast');
    expect(reason()).toBe('too_fast');
  });

  it('goes away once closed, and at the end of the week', () => {
    insertWeekTarget(db, alice, '2026-12-21', 2900);
    insertWeekTarget(db, alice, '2026-12-28', 2950, 'adaptive');
    expect(readTargetNotice(db, alice, '2027-01-03')).not.toBeNull();
    expect(readTargetNotice(db, alice, '2027-01-04')).toBeNull();
    closeTargetNotice(db, '2026-12-28');
    expect(readTargetNotice(db, alice, '2026-12-28')).toBeNull();
    insertWeekTarget(db, alice, '2027-01-04', 3000, 'adaptive');
    expect(readTargetNotice(db, alice, '2027-01-04')).toMatchObject({ changeKcal: 50 });
  });

  it('says nothing about the first target', () => {
    insertWeekTarget(db, alice, '2026-12-28', 2900);
    expect(readTargetNotice(db, alice, '2026-12-28')).toBeNull();
  });
});
