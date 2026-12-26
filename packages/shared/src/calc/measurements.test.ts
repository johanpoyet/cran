import { describe, expect, it } from 'vitest';

import { type MeasuredDay, measureProgress } from './measurements';

const day = (date: string, values: Partial<MeasuredDay>): MeasuredDay => ({
  armCm: null,
  chestCm: null,
  waistCm: null,
  thighCm: null,
  ...values,
  date,
});

describe('measureProgress', () => {
  it('compares the latest value with the first one', () => {
    const days = [
      day('2026-10-27', { armCm: 36.6 }),
      day('2026-10-01', { armCm: 40 }),
      day('2026-09-01', { armCm: 36.1 }),
    ];
    expect(measureProgress(days, 'armCm')).toEqual({
      valueCm: 36.6,
      since: '2026-09-01',
      changeCm: 0.5,
    });
  });

  it('skips the days without this measure', () => {
    const days = [
      day('2026-10-27', { armCm: 36.5 }),
      day('2026-10-01', { waistCm: 79 }),
      day('2026-09-15', { waistCm: 80 }),
      day('2026-09-01', { armCm: 36 }),
    ];
    expect(measureProgress(days, 'waistCm')).toEqual({
      valueCm: 79,
      since: '2026-09-15',
      changeCm: -1,
    });
  });

  it('has no change with a single value, and nothing without any', () => {
    const days = [day('2026-10-27', { armCm: 36.5 })];
    expect(measureProgress(days, 'armCm')).toMatchObject({ valueCm: 36.5, changeCm: null });
    expect(measureProgress(days, 'thighCm')).toBeNull();
  });
});
