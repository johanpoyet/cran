import { describe, expect, it } from 'vitest';

import {
  adaptiveTarget,
  type AdaptiveTargetInput,
  estimateMaintenance,
  type IntakeDay,
  isCompleteDay,
  rateStatus,
  smoothMaintenance,
  weeklyGoalKg,
} from './adaptive-target';
import type { WeighInPoint } from './trend';
import { addDays } from './week';

// Sunday; the 21 days start on 30 November.
const lastDay = '2026-12-20';
const firstDay = '2026-11-30';

const eaten = (count: number, kcal: number, from = firstDay, mealCount = 4): IntakeDay[] =>
  Array.from({ length: count }, (_, index) => ({ date: addDays(from, index), kcal, mealCount }));
const weighed = (from: string, count: number, startKg: number, perDay: number): WeighInPoint[] =>
  Array.from({ length: count }, (_, index) => {
    const date = addDays(from, index);
    return { date, measuredAt: new Date(`${date}T07:00:00`), weightKg: startKg + index * perDay };
  });
/** Weighed every day from a week before the window: the trend is an average from its first day. */
const daily = (perDay: number) => weighed('2026-11-24', 27, 68, perDay);

describe('isCompleteDay', () => {
  it.each([
    [{ mealCount: 3 }, true],
    [{ mealCount: 2 }, false],
    [{ mealCount: 1, markedComplete: true }, true],
  ])('%j → %s', (day, expected) => {
    expect(isCompleteDay({ date: lastDay, kcal: 2000, ...day })).toBe(expected);
  });
});

describe('weeklyGoalKg', () => {
  it('turns the monthly rate into a weekly one', () => {
    expect(weeklyGoalKg(1)).toBeCloseTo(0.2303, 4);
  });
});

describe('rateStatus', () => {
  it.each([
    [0.28, 'on_track'], // mockup "Poids"
    [weeklyGoalKg(1) + 0.1, 'on_track'],
    [weeklyGoalKg(1) - 0.1, 'on_track'],
    [0.34, 'too_fast'],
    [0.12, 'too_slow'],
    [-0.2, 'too_slow'],
  ] as const)('%f kg per week for +1 kg per month → %s', (rate, status) => {
    expect(rateStatus(rate, 1)).toBe(status);
  });
});

describe('estimateMaintenance', () => {
  it('takes the energy stored as body mass off the mean intake', () => {
    // +0.04 kg a day × 7 700 = 308 kcal stored a day.
    const estimate = estimateMaintenance(eaten(21, 2900), daily(0.04), lastDay);
    expect(estimate?.maintenanceKcal).toBeCloseTo(2592, 6);
    // Mean of the last 7 weigh-ins: 68 + 23 × 0.04.
    expect(estimate?.trendKg).toBeCloseTo(68.92, 10);
  });

  it('adds what a loss of weight gave', () => {
    expect(
      estimateMaintenance(eaten(21, 2300), daily(-0.02), lastDay)?.maintenanceKcal,
    ).toBeCloseTo(2454, 6);
  });

  it('leaves out incomplete days and days out of the window', () => {
    const days = [
      ...eaten(14, 2900),
      ...eaten(7, 500, '2026-12-14', 1),
      ...eaten(5, 9000, '2026-11-25'),
      ...eaten(1, 9000, '2026-12-21'),
    ];
    expect(estimateMaintenance(days, daily(0), lastDay)?.maintenanceKcal).toBeCloseTo(2900, 6);
  });

  it('needs 14 complete days', () => {
    expect(estimateMaintenance(eaten(13, 2900), daily(0), lastDay)).toBeNull();
    expect(estimateMaintenance(eaten(14, 2900), daily(0), lastDay)).not.toBeNull();
  });

  it('needs 8 days with a weigh-in in the window', () => {
    const spread = (count: number) =>
      Array.from({ length: count }, (_, index) =>
        weighed(addDays(firstDay, Math.round((index * 20) / (count - 1))), 1, 68, 0),
      ).flat();
    expect(estimateMaintenance(eaten(21, 2900), spread(7), lastDay)).toBeNull();
    // Twice on the same day counts once.
    expect(estimateMaintenance(eaten(21, 2900), [...spread(7), ...spread(7)], lastDay)).toBeNull();
    expect(estimateMaintenance(eaten(21, 2900), spread(8), lastDay)).not.toBeNull();
  });

  it('is unknown without any weigh-in', () => {
    expect(estimateMaintenance(eaten(21, 2900), [], lastDay)).toBeNull();
  });

  it('needs weigh-ins over at least 14 days', () => {
    expect(
      estimateMaintenance(eaten(21, 2900), weighed('2026-12-10', 11, 68, 0), lastDay),
    ).toBeNull();
  });

  it('ignores a weigh-in made before a long break', () => {
    // 60 kg two months ago: compared with it, the gain would be huge.
    const old = weighed('2026-10-20', 1, 60, 0);
    const estimate = estimateMaintenance(
      eaten(21, 2900),
      [...old, ...weighed('2026-12-02', 19, 68, 0)],
      lastDay,
    );
    expect(estimate?.maintenanceKcal).toBeCloseTo(2900, 6);
  });
});

describe('estimateMaintenance, weighed once a week', () => {
  // Sundays from 15 November to 20 December.
  const weekly = (count: number, perDay: number) =>
    Array.from({ length: count }, (_, index) =>
      weighed(addDays(lastDay, -7 * index), 1, 69 - 7 * index * perDay, 0),
    ).flat();

  it('takes the slope of the weigh-ins over their weeks', () => {
    const estimate = estimateMaintenance(eaten(36, 2900, '2026-11-15'), weekly(6, 0.04), lastDay);
    expect(estimate?.maintenanceKcal).toBeCloseTo(2592, 6);
    expect(estimate?.trendKg).toBeCloseTo(69, 10);
  });

  it('looks at 6 weeks at most', () => {
    const days = [...eaten(36, 2900, '2026-11-15'), ...eaten(30, 9000, '2026-10-16')];
    const weighIns = [...weekly(6, 0), ...weighed('2026-11-08', 1, 60, 0)];
    expect(estimateMaintenance(days, weighIns, lastDay)?.maintenanceKcal).toBeCloseTo(2900, 6);
  });

  it('needs 5 weigh-ins and two days out of three complete', () => {
    const days = eaten(36, 2900, '2026-11-15');
    expect(estimateMaintenance(days, weekly(4, 0), lastDay)).toBeNull();
    expect(estimateMaintenance(days, weekly(5, 0), lastDay)).not.toBeNull();
    // 29 days from the first of the 5 weigh-ins: 20 complete ones.
    expect(estimateMaintenance(eaten(19, 2900, '2026-11-22'), weekly(5, 0), lastDay)).toBeNull();
    expect(
      estimateMaintenance(eaten(20, 2900, '2026-11-22'), weekly(5, 0), lastDay),
    ).not.toBeNull();
  });
});

describe('smoothMaintenance', () => {
  it.each([
    [2650, 2592, 2620], // halfway: 2 621
    [2650, 2650, 2650],
    [2650, 3500, 2800], // +150 at most
    [2650, 1500, 2500], // −150 at most
  ])('%i with an estimate of %i → %i', (previous, estimate, expected) => {
    expect(smoothMaintenance(previous, estimate)).toBe(expected);
  });

  it('refuses a wrong previous value', () => {
    expect(() => smoothMaintenance(Number.NaN, 2600)).toThrow(RangeError);
  });
});

describe('adaptiveTarget', () => {
  const previous = {
    maintenanceKcal: 2650,
    targetKcal: 2900,
    proteinG: 150,
    fatG: 86,
    carbsG: 381,
  };
  const input: AdaptiveTargetInput = {
    previous,
    days: eaten(21, 2900),
    weighIns: daily(0.04),
    lastDay,
    goalRateKgMonth: 1,
    proteinGPerKg: 2.2,
    fatGPerKg: 1.25,
  };

  it('moves the target with the measured maintenance, on track', () => {
    // 2 620 + 250; macros for 68.92 kg.
    expect(adaptiveTarget(input)).toEqual({
      maintenanceKcal: 2620,
      targetKcal: 2870,
      proteinG: 152,
      fatG: 86,
      carbsG: 372,
      status: 'on_track',
    });
  });

  it('raises the target when the gain is too slow', () => {
    expect(adaptiveTarget({ ...input, weighIns: daily(0) })).toMatchObject({
      maintenanceKcal: 2780, // halfway to 2 900 is 2 775
      targetKcal: 3030,
      status: 'too_slow',
    });
  });

  it('lowers it when the gain is too fast, by 150 kcal at most', () => {
    expect(adaptiveTarget({ ...input, weighIns: daily(0.1) })).toMatchObject({
      maintenanceKcal: 2500,
      targetKcal: 2750,
      status: 'too_fast',
    });
  });

  it('keeps the maintenance and the calories without enough meals logged', () => {
    // The macros follow the weight: 68.92 kg.
    expect(adaptiveTarget({ ...input, days: eaten(5, 2900) })).toEqual({
      maintenanceKcal: 2650,
      targetKcal: 2900,
      proteinG: 152,
      fatG: 86,
      carbsG: 379,
      status: 'insufficient_data',
    });
  });

  it('keeps them when the recent rate is unknown', () => {
    // Weighed over 8 days, then once at the end: less than 4 weeks.
    const weighIns = [...weighed('2026-12-01', 8, 68, 0), ...weighed(lastDay, 1, 68, 0)];
    expect(estimateMaintenance(input.days, weighIns, lastDay)).not.toBeNull();
    expect(adaptiveTarget({ ...input, weighIns })).toMatchObject({
      maintenanceKcal: 2650,
      targetKcal: 2900,
      status: 'insufficient_data',
    });
  });

  it('applies new settings without enough data', () => {
    const changed = { ...input, days: [], goalRateKgMonth: 1.5, proteinGPerKg: 2 } as const;
    expect(adaptiveTarget({ ...changed, weighIns: weighed(lastDay, 1, 68.4, 0) })).toEqual({
      maintenanceKcal: 2650,
      targetKcal: 3030,
      proteinG: 137,
      fatG: 86,
      carbsG: 427,
      status: 'insufficient_data',
    });
  });

  it('keeps the grams of protein and fat without any weight', () => {
    expect(adaptiveTarget({ ...input, days: [], weighIns: [] })).toEqual({
      ...previous,
      status: 'insufficient_data',
    });
  });
});
