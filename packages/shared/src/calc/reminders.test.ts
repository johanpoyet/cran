import { describe, expect, it } from 'vitest';

import { DEFAULT_REMINDERS, type Reminders } from '../schemas/profile';
import { planReminders, REMINDER_DAYS, type ReminderKind, type ReminderState } from './reminders';

// Saturday 26 December 2026, 10:00.
const now = new Date(2026, 11, 26, 10);

function only(kind: ReminderKind, state: Partial<ReminderState> = {}): Date[] {
  const off = { enabled: false, time: '08:00' };
  const reminders: Reminders = {
    meal: off,
    weighIn: off,
    weeklyReview: off,
    [kind]: { ...DEFAULT_REMINDERS[kind], enabled: true },
  };
  return planReminders({ now, reminders, loggedToday: false, lastWeighIn: null, ...state }).map(
    ({ at }) => at,
  );
}

describe('planReminders', () => {
  it('reminds of the meals every day, not today once something is logged', () => {
    expect(only('meal')).toHaveLength(REMINDER_DAYS);
    expect(only('meal')[0]).toEqual(new Date(2026, 11, 26, 14));
    expect(only('meal', { loggedToday: true })[0]).toEqual(new Date(2026, 11, 27, 14));
  });

  it('leaves out a time already past', () => {
    expect(only('meal', { now: new Date(2026, 11, 26, 14) })[0]).toEqual(
      new Date(2026, 11, 27, 14),
    );
  });

  it('reminds of the weigh-in 7 days after the last one, then each morning', () => {
    expect(only('weighIn', { lastWeighIn: '2026-12-26' }).slice(0, 2)).toEqual([
      new Date(2027, 0, 2, 8),
      new Date(2027, 0, 3, 8),
    ]);
  });

  it('reminds of a weigh-in overdue, or never made, from the next morning', () => {
    const next = new Date(2026, 11, 27, 8);
    expect(only('weighIn', { lastWeighIn: '2026-11-01' })[0]).toEqual(next);
    expect(only('weighIn')[0]).toEqual(next);
  });

  it('announces the review on Sundays only', () => {
    expect(only('weeklyReview')).toEqual([new Date(2026, 11, 27, 19), new Date(2027, 0, 3, 19)]);
  });

  it('plans nothing when all are off, and stays under the 64 of iOS when all are on', () => {
    const all = (enabled: boolean) =>
      planReminders({
        now,
        loggedToday: false,
        lastWeighIn: null,
        reminders: {
          meal: { enabled, time: '14:00' },
          weighIn: { enabled, time: '08:00' },
          weeklyReview: { enabled, time: '19:00' },
        },
      });
    expect(all(false)).toEqual([]);
    expect(all(true).length).toBeLessThan(64);
  });
});
