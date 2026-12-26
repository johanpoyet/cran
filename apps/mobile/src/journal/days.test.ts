import * as schema from '../db/schema';
import type { LocalDatabase } from '../db/types';
import { createLocalDatabase } from '../test/local-database';
import { insertProfile, insertWeekTarget, logMeal } from '../test/targets';
import { readFirstDay, readJournalDays } from './days';

const alice = 'alice';
const today = '2026-12-26';
const week = { from: '2026-12-21', to: '2026-12-27', today };

let db: LocalDatabase;
beforeEach(async () => {
  db = await createLocalDatabase();
});

describe('readFirstDay', () => {
  it("is the oldest day of this user's entries, deleted ones left out", () => {
    expect(readFirstDay(db, alice)).toBeNull();
    logMeal(db, alice, '2026-12-01', 500);
    db.update(schema.logEntries).set({ deletedAt: new Date() }).run();
    logMeal(db, 'bob', '2026-12-02', 500);
    logMeal(db, alice, '2026-12-24', 500);
    logMeal(db, alice, '2026-12-22', 500);
    expect(readFirstDay(db, alice)).toBe('2026-12-22');
  });
});

describe('readJournalDays (S7-6)', () => {
  it('compares each day with the target in force, bonus of the training days included', () => {
    // Wednesday is a training day: 3 050.
    insertProfile(db, alice, { trainingDays: 0b0000100 });
    insertWeekTarget(db, alice, '2026-12-14', 2900);
    logMeal(db, alice, '2026-12-22', 1500);
    logMeal(db, alice, '2026-12-22', 1300);
    logMeal(db, alice, '2026-12-23', 2800);
    logMeal(db, alice, '2026-12-24', 3200);
    logMeal(db, alice, today, 900);
    logMeal(db, 'bob', '2026-12-25', 900);

    const days = readJournalDays(db, alice, week);

    expect(days.map(({ status }) => status)).toEqual([
      null, // before the first day logged
      'on_target',
      'under',
      'over',
      'empty',
      'today',
      null, // to come
    ]);
    expect(days.map(({ target }) => target?.kcal)).toEqual([
      undefined,
      2900,
      3050,
      2900,
      2900,
      2900,
      2900,
    ]);
    expect(days[1]).toMatchObject({ date: '2026-12-22', kcal: 2800, proteinG: 140, logged: true });
    expect(days[4]).toMatchObject({ date: '2026-12-25', kcal: 0, logged: false });
  });

  it('takes the target of each week, and shows the days without one', () => {
    insertProfile(db, alice);
    insertWeekTarget(db, alice, '2026-12-14', 2900);
    insertWeekTarget(db, alice, '2026-12-21', 2950);
    logMeal(db, alice, '2026-12-10', 2000);
    const days = readJournalDays(db, alice, { from: '2026-12-10', to: '2026-12-22', today });
    const target = (date: string) => days.find((day) => day.date === date)?.target?.kcal;
    expect(days[0]).toMatchObject({ kcal: 2000, target: null, status: null });
    expect(target('2026-12-20')).toBe(2900);
    expect(target('2026-12-21')).toBe(2950);
  });
});
