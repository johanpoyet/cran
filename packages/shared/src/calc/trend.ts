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

/** Weigh-ins too far apart for a 7-day average, once a week for instance (docs/adr/0008). */
export const SPARSE_RULES = {
  windowDays: 42,
  minWeighIns: 5,
  /** Four weeks, give or take a few days: 5 weigh-ins one week apart rarely fall on the same day. */
  minSpanDays: 25,
  /** Without a weigh-in for longer, the line says nothing about today. */
  maxAgeDays: 14,
} as const;

/** One weigh-in a day, the first one, by day (docs/SPEC.md section 6). */
export function dailyWeighIns<T extends WeighInPoint>(weighIns: readonly T[]): T[] {
  const byDay = new Map<string, T>();
  for (const weighIn of weighIns) {
    const kept = byDay.get(weighIn.date);
    if (!kept || weighIn.measuredAt < kept.measuredAt) byDay.set(weighIn.date, weighIn);
  }
  return [...byDay.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}

const between = (daily: readonly WeighInPoint[], from: string, to: string) =>
  daily.filter(({ date }) => date >= from && date <= to);

const mean = (values: readonly number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

/** 7-day average ending on a day, null with fewer than 3 weigh-ins. */
function averageOn(daily: readonly WeighInPoint[], day: string): number | null {
  const recent = between(daily, addDays(day, 1 - TREND_RULES.windowDays), day);
  return recent.length < TREND_RULES.minWeighIns
    ? null
    : mean(recent.map(({ weightKg }) => weightKg));
}

/** Trend on a day: 7-day average ending that day, or the last weigh-in known by then. */
export function trendOn(weighIns: readonly WeighInPoint[], day: string): Trend | null {
  const daily = dailyWeighIns(weighIns).filter(({ date }) => date <= day);
  const last = daily.at(-1);
  if (!last) return null;
  const average = averageOn(daily, day);
  return average === null
    ? { weightKg: last.weightKg, date: last.date, averaged: false }
    : { weightKg: average, date: day, averaged: true };
}

/** Least-squares line through the points (at least two different x). */
function regression(points: readonly { x: number; y: number }[]) {
  const meanX = mean(points.map(({ x }) => x));
  const meanY = mean(points.map(({ y }) => y));
  const covariance = points.reduce((sum, { x, y }) => sum + (x - meanX) * (y - meanY), 0);
  const variance = points.reduce((sum, { x }) => sum + (x - meanX) ** 2, 0);
  const slope = covariance / variance;
  return { slope, at: (x: number) => meanY + slope * (x - meanX) };
}

export interface WeightLine {
  kgPerDay: number;
  /** First and last weigh-in the line goes through. */
  firstDate: string;
  lastDate: string;
  weightOn: (date: string) => number;
}

/** Line through the weigh-ins, null when they are too few or too close to each other. */
function fitLine(daily: readonly WeighInPoint[]): WeightLine | null {
  const first = daily[0];
  const last = daily.at(-1);
  if (
    !first ||
    !last ||
    daily.length < SPARSE_RULES.minWeighIns ||
    daysBetween(first.date, last.date) < SPARSE_RULES.minSpanDays
  ) {
    return null;
  }
  const { slope, at } = regression(
    daily.map(({ date, weightKg }) => ({ x: daysBetween(first.date, date), y: weightKg })),
  );
  return {
    kgPerDay: slope,
    firstDate: first.date,
    lastDate: last.date,
    weightOn: (date) => at(daysBetween(first.date, date)),
  };
}

/** Line through the 6 weeks before the last weigh-in, null when it is older than 14 days. */
export function weightLine(weighIns: readonly WeighInPoint[], day: string): WeightLine | null {
  const daily = dailyWeighIns(weighIns).filter(({ date }) => date <= day);
  const last = daily.at(-1);
  if (!last || daysBetween(last.date, day) > SPARSE_RULES.maxAgeDays) return null;
  return fitLine(between(daily, addDays(last.date, 1 - SPARSE_RULES.windowDays), last.date));
}

/**
 * Weight on the line through the 6 weeks around a day, moved inside the history at both ends: on
 * the last weigh-in, it is the end of `weightLine`.
 */
function smoothedOn(daily: readonly WeighInPoint[], day: string): number | null {
  const first = daily.reduce((oldest, { date }) => (date < oldest ? date : oldest), day);
  const last = daily.reduce((newest, { date }) => (date > newest ? date : newest), day);
  const middle = addDays(day, SPARSE_RULES.windowDays / 2);
  const latest = addDays(middle < last ? middle : last, 1 - SPARSE_RULES.windowDays);
  const from = latest > first ? latest : first;
  const line = fitLine(between(daily, from, addDays(from, SPARSE_RULES.windowDays - 1)));
  return line ? line.weightOn(day) : null;
}

/** Regression on the 7-day averages of the last 14 days, null with fewer than 7 of them. */
function frequentRateKg(weighIns: readonly WeighInPoint[], day: string): number | null {
  const daily = dailyWeighIns(weighIns);
  const first = addDays(day, 1 - TREND_RULES.rateDays);
  const points = Array.from({ length: TREND_RULES.rateDays }, (_, x) => ({
    x,
    y: averageOn(daily, addDays(first, x)),
  })).flatMap(({ x, y }) => (y === null ? [] : [{ x, y }]));
  return points.length < TREND_RULES.minRateDays ? null : regression(points).slope * 7;
}

/**
 * Real rate in kg per week: over the last 14 days when weighed often enough, else over the last 6
 * weeks. Null without enough weigh-ins for either.
 */
export function weeklyRateKg(weighIns: readonly WeighInPoint[], day: string): number | null {
  const frequent = frequentRateKg(weighIns, day);
  if (frequent !== null) return frequent;
  const line = weightLine(weighIns, day);
  return line ? line.kgPerDay * 7 : null;
}

export interface CurrentTrend {
  weightKg: number;
  /** Day the weight stands for. */
  date: string;
  /** 7-day average, 6-week line, or only the last weigh-in. */
  basis: 'week' | 'line' | 'last';
}

/** Best trend weight known on a day, null before the first weigh-in. */
export function currentTrend(weighIns: readonly WeighInPoint[], day: string): CurrentTrend | null {
  const trend = trendOn(weighIns, day);
  if (!trend) return null;
  const { weightKg, date, averaged } = trend;
  if (averaged) return { weightKg, date, basis: 'week' };
  const line = weightLine(weighIns, day);
  return line
    ? { weightKg: line.weightOn(date), date, basis: 'line' }
    : { weightKg, date, basis: 'last' };
}

export interface TrendPoint {
  date: string;
  /** Weigh-in of the day, null without one. */
  weightKg: number | null;
  /** Trend on the day of a weigh-in, null without one or without enough of them around. */
  trendKg: number | null;
}

/**
 * Every day of the curve: the `days` days ending on `lastDay`, or fewer when the first weigh-in is
 * more recent.
 */
export function trendSeries(
  weighIns: readonly WeighInPoint[],
  lastDay: string,
  days: number,
): TrendPoint[] {
  const daily = dailyWeighIns(weighIns).filter(({ date }) => date <= lastDay);
  const oldest = daily[0];
  if (!oldest) return [];
  const start = addDays(lastDay, 1 - days);
  const first = oldest.date > start ? oldest.date : start;
  const weights = new Map(daily.map(({ date, weightKg }) => [date, weightKg]));
  return Array.from({ length: daysBetween(first, lastDay) + 1 }, (_, index) => {
    const date = addDays(first, index);
    const weightKg = weights.get(date) ?? null;
    return {
      date,
      weightKg,
      trendKg: weightKg === null ? null : (averageOn(daily, date) ?? smoothedOn(daily, date)),
    };
  });
}

/**
 * Trend gained since the 1st of the month of `day`, or since the first weigh-in of the month when
 * none was made in the week before. Null until two different days can be compared.
 */
export function monthGainKg(weighIns: readonly WeighInPoint[], day: string): number | null {
  const firstDay = `${day.slice(0, 7)}-01`;
  const daily = dailyWeighIns(weighIns).filter(({ date }) => date <= day);
  const recent = between(daily, addDays(firstDay, 1 - TREND_RULES.windowDays), day);
  const [oldest] = recent;
  if (!oldest) return null;
  const start = trendOn(recent, oldest.date > firstDay ? oldest.date : firstDay);
  const end = trendOn(recent, day);
  if (!start || !end || end.date <= start.date) return null;
  const weightOf = ({ averaged, date, weightKg }: Trend) =>
    averaged ? weightKg : (smoothedOn(daily, date) ?? weightKg);
  return weightOf(end) - weightOf(start);
}
