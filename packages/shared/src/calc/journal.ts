import { addDays } from './week';

/** A day is "in the target" within ±150 kcal of its target (docs/SPEC.md section 6). */
export const DAY_TOLERANCE_KCAL = 150;

export type DayStatus = 'under' | 'on_target' | 'over';

export function dayStatus(kcal: number, targetKcal: number): DayStatus {
  const gap = Math.round(kcal) - targetKcal;
  if (Math.abs(gap) <= DAY_TOLERANCE_KCAL) return 'on_target';
  return gap < 0 ? 'under' : 'over';
}

export interface PeriodDay {
  date: string;
  kcal: number;
  proteinG: number;
  /** Something was logged that day. */
  logged: boolean;
  target: { kcal: number; proteinG: number } | null;
}

export interface PeriodSummary {
  /** Finished days with a target, logged or not. */
  days: number;
  onTarget: number;
  /** Means over the finished days with something logged; null without any. */
  mean: { kcal: number; proteinG: number; gapKcal: number; targetProteinG: number } | null;
}

/** Review of a week or a month. Today is left out: it is not finished. */
export function periodSummary(days: readonly PeriodDay[], today: string): PeriodSummary {
  const finished = days.flatMap(({ date, target, ...day }) =>
    date < today && target ? [{ ...day, target }] : [],
  );
  const logged = finished.filter((day) => day.logged);
  const mean = (value: (day: (typeof logged)[number]) => number) =>
    logged.reduce((sum, day) => sum + value(day), 0) / logged.length;
  return {
    days: finished.length,
    onTarget: logged.filter(({ kcal, target }) => dayStatus(kcal, target.kcal) === 'on_target')
      .length,
    mean:
      logged.length === 0
        ? null
        : {
            kcal: mean(({ kcal }) => kcal),
            proteinG: mean(({ proteinG }) => proteinG),
            gapKcal: mean(({ kcal, target }) => kcal - target.kcal),
            targetProteinG: mean(({ target }) => target.proteinG),
          },
  };
}

/** First day of the month of a day. */
export function monthStart(day: string): string {
  return `${day.slice(0, 7)}-01`;
}

/** First day of the month `months` after (or before, when negative) the month of a day. */
export function addMonths(day: string, months: number): string {
  const index = Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1 + months;
  return `${String(Math.floor(index / 12))}-${String((index % 12) + 1).padStart(2, '0')}-01`;
}

/** Last day of the month of a day. */
export function monthEnd(day: string): string {
  return addDays(addMonths(day, 1), -1);
}
