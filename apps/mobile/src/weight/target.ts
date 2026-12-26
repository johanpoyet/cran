import { weekStart } from '@cran/shared';
import { and, desc, eq, isNull, lte } from 'drizzle-orm';

import * as schema from '../db/schema';
import type { LocalDatabase } from '../db/types';

export interface WeekTargetSummary {
  maintenanceKcal: number;
  targetKcal: number;
  method: 'formula' | 'adaptive';
  /** Change since last week, null for the very first target, set this week. */
  changeKcal: number | null;
  goalRateKgMonth: number;
}

/** Target in force on a day and the goal of the profile; null until both are on the phone. */
export function readWeekTarget(
  db: LocalDatabase,
  userId: string,
  day: string,
): WeekTargetSummary | null {
  const profile = db
    .select()
    .from(schema.profiles)
    .where(and(eq(schema.profiles.userId, userId), isNull(schema.profiles.deletedAt)))
    .get();
  const [current, previous] = db
    .select()
    .from(schema.weeklyTargets)
    .where(
      and(
        eq(schema.weeklyTargets.userId, userId),
        isNull(schema.weeklyTargets.deletedAt),
        lte(schema.weeklyTargets.weekStart, day),
      ),
    )
    .orderBy(desc(schema.weeklyTargets.weekStart))
    .limit(2)
    .all();
  if (!profile || !current) return null;

  let changeKcal: number | null = 0;
  // A target of an earlier week still in force has not changed this week.
  if (current.weekStart >= weekStart(day)) {
    changeKcal = previous ? current.targetKcal - previous.targetKcal : null;
  }
  return {
    maintenanceKcal: current.maintenanceKcal,
    targetKcal: current.targetKcal,
    method: current.method,
    changeKcal,
    goalRateKgMonth: profile.goalRateKgMonth,
  };
}
