import { addDays, SPARSE_RULES } from '@cran/shared';

import { PERIOD_DAYS } from './period';
import type { WeighIn } from './weigh-ins';

/** The longest curve, and the 6 weeks its first trend is drawn from. */
const DAYS = PERIOD_DAYS.year + SPARSE_RULES.windowDays;

/**
 * Weigh-ins the trend needs, out of years of them: those of the longest curve, or of the
 * last day weighed when it is older. Expects the latest first, as `readWeighIns` gives them.
 */
export function recentWeighIns(weighIns: readonly WeighIn[], today: string): WeighIn[] {
  const since = addDays(today, -DAYS);
  const last = weighIns[0]?.date ?? since;
  const from = last < since ? last : since;
  return weighIns.filter(({ date }) => date >= from);
}
