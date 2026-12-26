import type { Reminders } from '../schemas/profile';
import { addDays, localDateKey, weekStart } from './week';

/** A weigh-in a week is enough for the trend (ADR 0008): the reminder waits that long. */
export const WEIGH_IN_REMINDER_DAYS = 7;

/**
 * Days planned ahead. The phone cannot check anything when a reminder fires, so they are planned
 * one by one and planned again at each change; without opening the app, they stop after two weeks.
 */
export const REMINDER_DAYS = 14;

export type ReminderKind = keyof Reminders;
export const REMINDER_KINDS = [
  'meal',
  'weighIn',
  'weeklyReview',
] as const satisfies readonly ReminderKind[];

export interface PlannedReminder {
  kind: ReminderKind;
  at: Date;
}

export interface ReminderState {
  now: Date;
  reminders: Reminders;
  /** Something was eaten and logged today. */
  loggedToday: boolean;
  /** Day of the latest weigh-in, null without any. */
  lastWeighIn: string | null;
}

/** Local moment of a day "YYYY-MM-DD" and a time "HH:MM". */
function moment(day: string, time: string): Date {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number);
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return new Date(year, month - 1, date, hours, minutes);
}

/** Reminders to come, from what is known now (S8-1). */
export function planReminders({
  now,
  reminders,
  loggedToday,
  lastWeighIn,
}: ReminderState): PlannedReminder[] {
  const today = localDateKey(now);
  const weighInFrom = lastWeighIn ? addDays(lastWeighIn, WEIGH_IN_REMINDER_DAYS) : today;
  const due: Record<ReminderKind, (day: string) => boolean> = {
    meal: (day) => day !== today || !loggedToday,
    weighIn: (day) => day >= weighInFrom,
    weeklyReview: (day) => day === addDays(weekStart(day), 6),
  };
  const days = Array.from({ length: REMINDER_DAYS }, (_, index) => addDays(today, index));
  return REMINDER_KINDS.filter((kind) => reminders[kind].enabled).flatMap((kind) =>
    days
      .filter((day) => due[kind](day))
      .map((day) => ({ kind, at: moment(day, reminders[kind].time) }))
      .filter(({ at }) => at > now),
  );
}
