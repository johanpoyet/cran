import { addDays, daysBetween } from './week';

export interface WeighInPoint {
  /** Local day, "YYYY-MM-DD". */
  date: string;
  measuredAt: Date;
  weightKg: number;
}

export interface Trend {
  weightKg: number;
  /** Day the weight stands for: the day asked, or that of the last weigh-in without an average. */
  date: string;
  /** Mean of at least 3 weigh-ins over 7 days, else the last known weigh-in. */
  averaged: boolean;
}

export const TREND_RULES = {
  windowDays: 7,
  minWeighIns: 3,
  /** The rate is measured on the trend of the last 14 days. */
  rateDays: 14,
  /** Averaged days needed among them: fewer would measure noise. */
  minRateDays: 7,
} as const;

/** One weigh-in a day, the first one, by day (docs/SPEC.md section 6). */
export function dailyWeighIns<T extends WeighInPoint>(weighIns: readonly T[]): T[] {
  const byDay = new Map<string, T>();
  for (const weighIn of weighIns) {
    const kept = byDay.get(weighIn.date);
    if (!kept || weighIn.measuredAt < kept.measuredAt) byDay.set(weighIn.date, weighIn);
  }
  return [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Trend on a day: 7-day average ending that day, or the last weigh-in known by then. */
export function trendOn(weighIns: readonly WeighInPoint[], day: string): Trend | null {
  const known = dailyWeighIns(weighIns).filter(({ date }) => date <= day);
  const last = known.at(-1);
  if (!last) return null;
  const start = addDays(day, 1 - TREND_RULES.windowDays);
  const recent = known.filter(({ date }) => date >= start);
  if (recent.length < TREND_RULES.minWeighIns) {
    return { weightKg: last.weightKg, date: last.date, averaged: false };
  }
  const total = recent.reduce((sum, { weightKg }) => sum + weightKg, 0);
  return { weightKg: total / recent.length, date: day, averaged: true };
}

/** Slope of the least-squares line through the points (at least two different x). */
function slope(points: readonly { x: number; y: number }[]): number {
  const meanX = points.reduce((sum, { x }) => sum + x, 0) / points.length;
  const meanY = points.reduce((sum, { y }) => sum + y, 0) / points.length;
  const covariance = points.reduce((sum, { x, y }) => sum + (x - meanX) * (y - meanY), 0);
  const variance = points.reduce((sum, { x }) => sum + (x - meanX) ** 2, 0);
  return covariance / variance;
}

/**
 * Real rate in kg per week: linear regression on the trend of the 14 days ending on `day`. Only
 * averaged days count; null when there are fewer than 7 of them.
 */
export function weeklyRateKg(weighIns: readonly WeighInPoint[], day: string): number | null {
  const first = addDays(day, 1 - TREND_RULES.rateDays);
  const points = Array.from({ length: TREND_RULES.rateDays }, (_, index) =>
    trendOn(weighIns, addDays(first, index)),
  ).flatMap((trend) =>
    trend?.averaged ? [{ x: daysBetween(first, trend.date), y: trend.weightKg }] : [],
  );
  return points.length < TREND_RULES.minRateDays ? null : slope(points) * 7;
}
