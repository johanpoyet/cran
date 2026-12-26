import { describe, expect, it } from 'vitest';

import {
  currentTrend,
  dailyWeighIns,
  monthGainKg,
  trendOn,
  trendSeries,
  weeklyRateKg,
  type WeighInPoint,
  weightLine,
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

describe('weighed once a week', () => {
  it('measures the rate from 5 weigh-ins over 4 weeks', () => {
    expect(weeklyRateKg(series('2026-11-22', 5, 68, 0.04, 7), '2026-12-20')).toBeCloseTo(0.28, 10);
    expect(weeklyRateKg(series('2026-11-22', 4, 68, 0.04, 7), '2026-12-20')).toBeNull();
  });

  it('evens out a heavy day', () => {
    // 1 kg of water on the last of 6 weigh-ins: the line moves by about half of it.
    const weighIns = [...series('2026-11-15', 5, 68, 0, 7), at('2026-12-20', 69)];
    expect(currentTrend(weighIns, '2026-12-20')?.weightKg).toBeCloseTo(68.524, 3);
  });

  it('needs weigh-ins over 4 weeks, a few days short at most', () => {
    expect(weightLine(series('2026-12-01', 7, 68, 0.04, 4), '2026-12-25')).toBeNull();
    const short = [...series('2026-11-24', 4, 68, 0, 7), at('2026-12-19', 68)];
    expect(weightLine(short, '2026-12-19')).not.toBeNull();
  });

  it('forgets a line that stopped more than 14 days ago', () => {
    const weighIns = series('2026-11-01', 5, 68, 0.04, 7);
    expect(weightLine(weighIns, '2026-12-13')).toMatchObject({
      firstDate: '2026-11-01',
      lastDate: '2026-11-29',
    });
    expect(weightLine(weighIns, '2026-12-14')).toBeNull();
    expect(weightLine([], '2026-12-14')).toBeNull();
  });
});

describe('currentTrend', () => {
  it('takes the 7-day average, else the line, else the last weigh-in', () => {
    const last = '2026-12-20';
    expect(currentTrend(series('2026-12-11', 10, 68, 0), last)).toMatchObject({ basis: 'week' });
    expect(currentTrend(series('2026-11-22', 5, 68, 0, 7), last)).toMatchObject({ basis: 'line' });
    expect(currentTrend(series('2026-12-13', 2, 68, 0, 7), last)).toEqual({
      weightKg: 68,
      date: last,
      basis: 'last',
    });
    expect(currentTrend([], last)).toBeNull();
  });
});

describe('trendSeries', () => {
  it('gives the weigh-in and the trend of each day, null without them', () => {
    const weighIns = [at('2026-12-01', 68), at('2026-12-02', 68.2), at('2026-12-04', 68.7)];
    expect(trendSeries(weighIns, '2026-12-05', 3)).toEqual([
      { date: '2026-12-03', weightKg: null, trendKg: null },
      { date: '2026-12-04', weightKg: 68.7, trendKg: expect.closeTo(68.3, 10) as number },
      { date: '2026-12-05', weightKg: null, trendKg: null },
    ]);
  });

  it('starts at the first weigh-in when it is more recent than the period', () => {
    const points = trendSeries([at('2026-12-18', 68), at('2026-12-25', 69)], '2026-12-20', 30);
    expect(points.map(({ date }) => date)).toEqual(['2026-12-18', '2026-12-19', '2026-12-20']);
    expect(trendSeries([], '2026-12-20', 30)).toEqual([]);
  });

  it('draws the trend of weekly weigh-ins, up to the current one', () => {
    // 13 weeks at 40 g a day, 300 g too high every other week.
    const weighIns = series('2026-09-27', 13, 68, 0.04, 7).map((point, index) => ({
      ...point,
      weightKg: point.weightKg + (index % 2) * 0.3,
    }));
    const drawn = trendSeries(weighIns, '2026-12-20', 91).flatMap(({ trendKg }) => trendKg ?? []);
    expect(drawn).toHaveLength(13);
    expect(drawn.at(-1)).toBeCloseTo(currentTrend(weighIns, '2026-12-20')?.weightKg ?? 0, 10);
    // Always up, though the weigh-ins go up and down.
    expect(drawn.every((weight, index) => index === 0 || weight > (drawn[index - 1] ?? 0))).toBe(
      true,
    );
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

  it('follows the line of weekly weigh-ins', () => {
    // The 29 November weigh-in stands for the 1st; 3 weeks later, 0.84 kg more.
    expect(monthGainKg(series('2026-11-15', 6, 68, 0.04, 7), '2026-12-20')).toBeCloseTo(0.84, 10);
  });

  it('is unknown without two days to compare', () => {
    expect(monthGainKg([], '2026-12-15')).toBeNull();
    expect(monthGainKg([at('2026-12-05', 68)], '2026-12-15')).toBeNull();
    expect(monthGainKg(series('2026-11-20', 12, 68, 0.03), '2026-12-01')).toBeNull();
  });
});
