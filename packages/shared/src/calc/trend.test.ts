import { describe, expect, it } from 'vitest';

import {
  dailyWeighIns,
  monthGainKg,
  trendOn,
  trendSeries,
  weeklyRateKg,
  type WeighInPoint,
} from './trend';
import { addDays } from './week';

const at = (date: string, weightKg: number, hour = 7): WeighInPoint => ({
  date,
  measuredAt: new Date(`${date}T${String(hour).padStart(2, '0')}:00:00`),
  weightKg,
});
/** One weigh-in every `every` days from a day, going up by `perDay` kg a day. */
const series = (from: string, count: number, startKg: number, perDay: number, every = 1) =>
  Array.from({ length: count }, (_, index) =>
    at(addDays(from, index * every), startKg + index * every * perDay),
  );

describe('dailyWeighIns', () => {
  it('keeps the first weigh-in of each day, by day', () => {
    expect(
      dailyWeighIns([
        at('2026-12-02', 69.5, 21),
        at('2026-12-02', 68.6, 7),
        at('2026-12-01', 68.2, 8),
        at('2026-12-01', 69, 12),
      ]).map(({ weightKg }) => weightKg),
    ).toEqual([68.2, 68.6]);
  });
});

describe('trendOn', () => {
  it('averages the 7 days ending that day', () => {
    // 1 December is out of the window of the 8th.
    const weighIns = [
      at('2026-12-01', 60),
      at('2026-12-02', 68),
      at('2026-12-05', 68.4),
      at('2026-12-08', 68.8),
      at('2026-12-09', 90),
    ];
    const trend = trendOn(weighIns, '2026-12-08');
    expect(trend).toMatchObject({ date: '2026-12-08', averaged: true });
    expect(trend?.weightKg).toBeCloseTo(68.4, 10);
  });

  it('takes the last known weigh-in with fewer than 3 in the window', () => {
    const weighIns = [at('2026-12-01', 68), at('2026-12-02', 68.4)];
    expect(trendOn(weighIns, '2026-12-20')).toEqual({
      weightKg: 68.4,
      date: '2026-12-02',
      averaged: false,
    });
  });

  it('counts several weigh-ins of a day once', () => {
    const sameDay = [at('2026-12-01', 68, 7), at('2026-12-01', 69, 12), at('2026-12-01', 70, 20)];
    expect(trendOn(sameDay, '2026-12-01')).toMatchObject({ weightKg: 68, averaged: false });
  });

  it('is unknown before the first weigh-in', () => {
    expect(trendOn([at('2026-12-02', 68)], '2026-12-01')).toBeNull();
  });
});

describe('weeklyRateKg', () => {
  it('measures a steady gain per week', () => {
    expect(weeklyRateKg(series('2026-12-01', 20, 68, 0.04), '2026-12-20')).toBeCloseTo(0.28, 10);
  });

  it('measures a loss, from three weigh-ins a week', () => {
    // Every other day: windows of 3 or 4 weigh-ins, hence a slightly uneven trend.
    expect(weeklyRateKg(series('2026-12-01', 10, 70, -0.05, 2), '2026-12-19')).toBeCloseTo(
      -0.35,
      1,
    );
  });

  it('is unknown with fewer than 7 averaged days', () => {
    // The average starts on the 3rd weigh-in: 6 averaged days after 8 weigh-ins, 7 after 9.
    expect(weeklyRateKg(series('2026-12-01', 8, 68, 0.04), '2026-12-08')).toBeNull();
    expect(weeklyRateKg(series('2026-12-01', 9, 68, 0.04), '2026-12-09')).not.toBeNull();
    expect(weeklyRateKg([], '2026-12-08')).toBeNull();
  });
});

describe('trendSeries', () => {
  it('gives the weigh-in and the average of each day, null without them', () => {
    const weighIns = [at('2026-12-01', 68), at('2026-12-02', 68.2), at('2026-12-04', 68.7)];
    expect(trendSeries(weighIns, '2026-12-05', 3)).toEqual([
      { date: '2026-12-03', weightKg: null, trendKg: null },
      { date: '2026-12-04', weightKg: 68.7, trendKg: expect.closeTo(68.3, 10) as number },
      { date: '2026-12-05', weightKg: null, trendKg: expect.closeTo(68.3, 10) as number },
    ]);
  });
});

describe('monthGainKg', () => {
  it('compares the trend with the one of the 1st', () => {
    // Weighed every day since 20 November: both ends are 7-day averages.
    expect(monthGainKg(series('2026-11-20', 32, 68, 0.03), '2026-12-21')).toBeCloseTo(0.6, 10);
  });

  it('starts from the first weigh-in of the month without one just before', () => {
    const weighIns = [at('2026-10-10', 60), at('2026-12-05', 68), at('2026-12-15', 68.4)];
    expect(monthGainKg(weighIns, '2026-12-15')).toBeCloseTo(0.4, 10);
  });

  it('is unknown without two days to compare', () => {
    expect(monthGainKg([], '2026-12-15')).toBeNull();
    expect(monthGainKg([at('2026-12-05', 68)], '2026-12-15')).toBeNull();
    expect(monthGainKg(series('2026-11-20', 12, 68, 0.03), '2026-12-01')).toBeNull();
  });
});
