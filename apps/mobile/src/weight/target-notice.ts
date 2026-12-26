import { weekStart } from '@cran/shared';
import { and, desc, eq, isNull, lte } from 'drizzle-orm';

import { notifyLocalChange } from '../db/changes';
import * as schema from '../db/schema';
import type { LocalDatabase } from '../db/types';

const CLOSED_KEY = 'target_notice_closed';

export interface TargetNotice {
  /** Monday of the week the target is for. */
  weekStart: string;
  targetKcal: number;
  changeKcal: number;
  /**
   * A new rate chosen in "Objectifs"; else the measured rate, when it explains the direction of the
   * change; else the measured maintenance.
   */
  reason: 'settings' | 'too_slow' | 'too_fast' | 'measured';
}

/** Change of target to explain this week; null without one, or once the message was closed. */
export function readTargetNotice(
  db: LocalDatabase,
  userId: string,
  today: string,
): TargetNotice | null {
  const monday = weekStart(today);
  const [current, previous] = db
    .select()
    .from(schema.weeklyTargets)
    .where(
      and(
        eq(schema.weeklyTargets.userId, userId),
        isNull(schema.weeklyTargets.deletedAt),
        lte(schema.weeklyTargets.weekStart, monday),
      ),
    )
    .orderBy(desc(schema.weeklyTargets.weekStart))
    .limit(2)
    .all();
  if (!previous || current?.weekStart !== monday) return null;
  const changeKcal = current.targetKcal - previous.targetKcal;
  if (changeKcal === 0) return null;
  const closed = db
    .select({ value: schema.localMeta.value })
    .from(schema.localMeta)
    .where(eq(schema.localMeta.key, CLOSED_KEY))
    .get();
  if (closed?.value === monday) return null;

  let reason: TargetNotice['reason'] = 'measured';
  if (current.status === 'too_slow' && changeKcal > 0) reason = 'too_slow';
  if (current.status === 'too_fast' && changeKcal < 0) reason = 'too_fast';
  const surplus = (week: typeof current) => week.targetKcal - week.maintenanceKcal;
  if (surplus(current) !== surplus(previous)) reason = 'settings';
  return { weekStart: monday, targetKcal: current.targetKcal, changeKcal, reason };
}

/** Hides the message of that week on this phone. */
export function closeTargetNotice(db: LocalDatabase, monday: string): void {
  db.insert(schema.localMeta)
    .values({ key: CLOSED_KEY, value: monday })
    .onConflictDoUpdate({ target: schema.localMeta.key, set: { value: monday } })
    .run();
  notifyLocalChange();
}
