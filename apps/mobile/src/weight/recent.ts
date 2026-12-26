import { addDays } from '@cran/shared';

import type { WeighIn } from './weigh-ins';

/** Longer than the 14-day curve and the month, each with the 7 days of its first average. */
const DAYS = 45;

/**
 * Weigh-ins the trend needs, out of years of them: the last 45 days, or the last day weighed when
 * it is older. Expects the latest first, as `readWeighIns` gives them.
 */
export function recentWeighIns(weighIns: readonly WeighIn[], today: string): WeighIn[] {
  const since = addDays(today, -DAYS);
  const last = weighIns[0]?.date ?? since;
  const from = last < since ? last : since;
  return weighIns.filter(({ date }) => date >= from);
}
