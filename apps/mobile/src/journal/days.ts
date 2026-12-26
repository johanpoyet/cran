import {
  addDays,
  daysBetween,
  type DayStatus,
  dayStatus,
  type DayTarget,
  dayTarget,
  type PeriodDay,
} from '@cran/shared';
import { and, asc, desc, eq, gte, isNull, lte } from 'drizzle-orm';

import * as schema from '../db/schema';
import type { LocalDatabase } from '../db/types';

export interface JournalDay extends PeriodDay {
  target: DayTarget | null;
  /** "empty": finished without anything logged; null: nothing to say (to come, or no target). */
  status: DayStatus | 'today' | 'empty' | null;
}

/** First day with something logged, null when the journal is empty. */
export function readFirstDay(db: LocalDatabase, userId: string): string | null {
  return (
    db
      .select({ date: schema.logEntries.date })
      .from(schema.logEntries)
      .where(and(eq(schema.logEntries.userId, userId), isNull(schema.logEntries.deletedAt)))
      .orderBy(asc(schema.logEntries.date))
      .limit(1)
      .get()?.date ?? null
  );
}

/** Local noon: the day never changes with the daylight saving time. */
function noon(day: string): Date {
  return new Date(`${day}T12:00:00`);
}

/**
 * Every day from `from` to `to`, with what was eaten and the target in force that day. Days before
 * the first one logged have no target: they do not count in the review.
 */
export function readJournalDays(
  db: LocalDatabase,
  userId: string,
  { from, to, today }: { from: string; to: string; today: string },
): JournalDay[] {
  const firstDay = readFirstDay(db, userId);
  const profile = db
    .select()
    .from(schema.profiles)
    .where(and(eq(schema.profiles.userId, userId), isNull(schema.profiles.deletedAt)))
    .get();
  const targets = db
    .select()
    .from(schema.weeklyTargets)
    .where(
      and(
        eq(schema.weeklyTargets.userId, userId),
        isNull(schema.weeklyTargets.deletedAt),
        lte(schema.weeklyTargets.weekStart, to),
      ),
    )
    .orderBy(desc(schema.weeklyTargets.weekStart))
    .all();
  const entries = db
    .select({
      date: schema.logEntries.date,
      kcal: schema.logEntries.kcal,
      proteinG: schema.logEntries.proteinG,
    })
    .from(schema.logEntries)
    .where(
      and(
        eq(schema.logEntries.userId, userId),
        isNull(schema.logEntries.deletedAt),
        gte(schema.logEntries.date, from),
        lte(schema.logEntries.date, to),
      ),
    )
    .all();
  const eaten = new Map<string, { kcal: number; proteinG: number }>();
  for (const { date, kcal, proteinG } of entries) {
    const day = eaten.get(date) ?? { kcal: 0, proteinG: 0 };
    eaten.set(date, { kcal: day.kcal + kcal, proteinG: day.proteinG + proteinG });
  }

  return Array.from({ length: daysBetween(from, to) + 1 }, (_, index) => {
    const date = addDays(from, index);
    const week = targets.find(({ weekStart }) => weekStart <= date);
    const counted = firstDay !== null && date >= firstDay;
    const target = profile && week && counted ? dayTarget(week, profile, noon(date)) : null;
    const day = eaten.get(date);
    const kcal = day?.kcal ?? 0;
    let status: JournalDay['status'] = null;
    if (date === today) status = 'today';
    else if (date < today && target) status = day ? dayStatus(kcal, target.kcal) : 'empty';
    return { date, kcal, proteinG: day?.proteinG ?? 0, logged: day !== undefined, target, status };
  });
}
