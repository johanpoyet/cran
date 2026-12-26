import { describe, expect, it } from 'vitest';

import {
  addMonths,
  dayStatus,
  monthEnd,
  monthStart,
  type PeriodDay,
  periodSummary,
} from './journal';

describe('dayStatus', () => {
  it.each([
    [2750, 'on_target'],
    [3050, 'on_target'],
    [3050.4, 'on_target'],
    [2749, 'under'],
    [2690, 'under'], // mockup "Journal", Sunday 26
    [3120, 'over'], // Saturday 25
  ])('%f kcal for 2 900 → %s', (kcal, status) => {
    expect(dayStatus(kcal, 2900)).toBe(status);
  });
});

describe('periodSummary', () => {
  const day = (date: string, kcal: number, changes: Partial<PeriodDay> = {}): PeriodDay => ({
    date,
    kcal,
    proteinG: kcal / 20,
    logged: kcal > 0,
    target: { kcal: 2900, proteinG: 150 },
    ...changes,
  });

  it('reviews the finished days, each against its own target', () => {
    const days = [
      day('2026-10-19', 5000, { target: null }),
      day('2026-10-20', 2900),
      day('2026-10-21', 3000, { target: { kcal: 3050, proteinG: 150 } }),
      day('2026-10-22', 2500),
      day('2026-10-23', 0),
      day('2026-10-24', 800),
    ];
    // The 24th is today.
    expect(periodSummary(days, '2026-10-24')).toEqual({
      days: 4,
      onTarget: 2,
      mean: { kcal: 2800, proteinG: 140, gapKcal: -150, targetProteinG: 150 },
    });
  });

  it('has no mean without a finished day logged', () => {
    expect(periodSummary([day('2026-10-20', 0), day('2026-10-21', 900)], '2026-10-21')).toEqual({
      days: 1,
      onTarget: 0,
      mean: null,
    });
  });
});

describe('months', () => {
  it('gives the limits of a month', () => {
    expect(monthStart('2026-12-26')).toBe('2026-12-01');
    expect(monthEnd('2028-02-10')).toBe('2028-02-29');
    expect(monthEnd('2026-12-26')).toBe('2026-12-31');
  });

  it('moves over the years', () => {
    expect(addMonths('2026-12-26', 1)).toBe('2027-01-01');
    expect(addMonths('2027-01-31', -1)).toBe('2026-12-01');
    expect(addMonths('2026-03-01', -14)).toBe('2025-01-01');
  });
});
