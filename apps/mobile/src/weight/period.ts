import { eq } from 'drizzle-orm';

import { notifyLocalChange } from '../db/changes';
import * as schema from '../db/schema';
import type { LocalDatabase } from '../db/types';

const KEY = 'weight_period';

/** Periods of the weight curve, in days. */
export const PERIOD_DAYS = { month: 30, quarter: 91, year: 365 } as const;
export type Period = keyof typeof PERIOD_DAYS;
export const PERIODS: readonly Period[] = ['month', 'quarter', 'year'];

/** Last period chosen on this phone (kept there only), 3 months at first. */
export function readPeriod(db: LocalDatabase): Period {
  const row = db
    .select({ value: schema.localMeta.value })
    .from(schema.localMeta)
    .where(eq(schema.localMeta.key, KEY))
    .get();
  return PERIODS.find((period) => period === row?.value) ?? 'quarter';
}

export function savePeriod(db: LocalDatabase, period: Period): void {
  db.insert(schema.localMeta)
    .values({ key: KEY, value: period })
    .onConflictDoUpdate({ target: schema.localMeta.key, set: { value: period } })
    .run();
  notifyLocalChange();
}
