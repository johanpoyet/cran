import {
  adaptiveTarget,
  addDays,
  type GoalRateKgPerMonth,
  type IntakeDay,
  localDateKey,
  SPARSE_RULES,
  weekStart,
} from '@cran/shared';
import { and, desc, eq, gte, isNull, lt, lte } from 'drizzle-orm';

import { notifyLocalChange } from '../db/changes';
import { stableId } from '../db/id';
import * as schema from '../db/schema';
import type { LocalDatabase } from '../db/types';
import { firstPullDone } from '../sync/apply-pull';
import { recentWeighIns } from './recent';
import { readWeighIns } from './weigh-ins';

/** The first of the weigh-ins used can be 6 weeks before the last one, itself 14 days old. */
const DAYS_READ = SPARSE_RULES.windowDays + SPARSE_RULES.maxAgeDays;

/** No target starts this week yet (or later, if the clock of the phone went back). */
export function weekTargetMissing(db: LocalDatabase, userId: string, now: Date): boolean {
  const monday = weekStart(localDateKey(now));
  return (
    db
      .select({ id: schema.weeklyTargets.id })
      .from(schema.weeklyTargets)
      .where(
        and(eq(schema.weeklyTargets.userId, userId), gte(schema.weeklyTargets.weekStart, monday)),
      )
      .get() === undefined
  );
}

/** Calories and number of different meals of each day logged between two days. */
export function readIntakeDays(
  db: LocalDatabase,
  userId: string,
  from: string,
  to: string,
): IntakeDay[] {
  const entries = db
    .select({
      date: schema.logEntries.date,
      mealType: schema.logEntries.mealType,
      kcal: schema.logEntries.kcal,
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
  const days = new Map<string, { kcal: number; meals: Set<string> }>();
  for (const { date, mealType, kcal } of entries) {
    const day = days.get(date) ?? { kcal: 0, meals: new Set() };
    day.kcal += kcal;
    day.meals.add(mealType);
    days.set(date, day);
  }
  return [...days].map(([date, { kcal, meals }]) => ({ date, kcal, mealCount: meals.size }));
}

function readPrevious(db: LocalDatabase, userId: string, monday: string) {
  return db
    .select()
    .from(schema.weeklyTargets)
    .where(
      and(
        eq(schema.weeklyTargets.userId, userId),
        isNull(schema.weeklyTargets.deletedAt),
        lt(schema.weeklyTargets.weekStart, monday),
      ),
    )
    .orderBy(desc(schema.weeklyTargets.weekStart))
    .get();
}

/**
 * Computes and saves the target of the week from the data up to Sunday, if it is missing (docs/SPEC.md
 * section 6). Returns whether a row was added. Waits for a complete first pull: on a new phone, a
 * partial history would give a wrong target, which would replace the right one on the server.
 */
export async function saveWeekTarget(
  db: LocalDatabase,
  userId: string,
  now = new Date(),
): Promise<boolean> {
  const monday = weekStart(localDateKey(now));
  // The same id on every device: two phones offline on Monday never make two rows for a week.
  const id = await stableId(`weekly_target:${userId}:${monday}`);
  if (!firstPullDone(db) || !weekTargetMissing(db, userId, now)) return false;

  const previous = readPrevious(db, userId, monday);
  const profile = db
    .select()
    .from(schema.profiles)
    .where(and(eq(schema.profiles.userId, userId), isNull(schema.profiles.deletedAt)))
    .get();
  if (!previous || !profile) return false;

  const lastDay = addDays(monday, -1);
  const { status, ...target } = adaptiveTarget({
    previous,
    days: readIntakeDays(db, userId, addDays(lastDay, 1 - DAYS_READ), lastDay),
    weighIns: recentWeighIns(readWeighIns(db, userId), lastDay),
    lastDay,
    goalRateKgMonth: profile.goalRateKgMonth as GoalRateKgPerMonth,
    proteinGPerKg: profile.proteinGPerKg,
    fatGPerKg: profile.fatGPerKg,
  });
  db.insert(schema.weeklyTargets)
    .values({
      id,
      userId,
      weekStart: monday,
      ...target,
      // Without enough data, the target is still the one of the formula or of an earlier week.
      method: status === 'insufficient_data' ? previous.method : 'adaptive',
      status,
      createdAt: now,
      updatedAt: now,
    })
    .run();
  notifyLocalChange();
  return true;
}
