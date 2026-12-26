/** Body measurements in centimetres, in the order of the screen (docs/SPEC.md section 4). */
export const MEASURES = ['armCm', 'chestCm', 'waistCm', 'thighCm'] as const;
export type Measure = (typeof MEASURES)[number];

/** Beyond, it is a typing mistake ("365" for "36,5"). */
export const MEASURE_LIMITS_CM = { min: 10, max: 250 } as const;

export type MeasuredDay = { date: string } & Record<Measure, number | null>;

export interface MeasureProgress {
  valueCm: number;
  /** Day of the first value, from which the change is counted. */
  since: string;
  /** Change since the first value; null while there is only one. */
  changeCm: number | null;
}

/** Latest value of a measure and its change since the first one. Expects the latest day first. */
export function measureProgress(
  days: readonly MeasuredDay[],
  measure: Measure,
): MeasureProgress | null {
  const values = days.flatMap((day) => {
    const valueCm = day[measure];
    return valueCm === null ? [] : [{ date: day.date, valueCm }];
  });
  const latest = values[0];
  const first = values.at(-1);
  if (!latest || !first) return null;
  return {
    valueCm: latest.valueCm,
    since: first.date,
    // Tenths of a centimetre: 36.6 − 36.1 is not exactly 0.5.
    changeCm: values.length === 1 ? null : Math.round((latest.valueCm - first.valueCm) * 10) / 10,
  };
}
