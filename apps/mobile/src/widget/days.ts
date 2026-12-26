import { addDays, localDateKey } from '@cran/shared';

import type { LocalDatabase } from '../db/types';
import { readToday } from '../journal/today';

/** Days given ahead: beyond, the widget asks to open Cran. */
export const WIDGET_DAYS = 7;

/** One day of the widget, read by targets/widget/CranWidget.swift. */
export interface WidgetDay {
  date: string;
  targetKcal: number;
  eatenKcal: number;
  targetProteinG: number;
  eatenProteinG: number;
}

/** Today and the days to come, rounded as on "Ta journée"; empty without a target. */
export function readWidgetDays(db: LocalDatabase, userId: string, now: Date): WidgetDay[] {
  const today = localDateKey(now);
  return Array.from({ length: WIDGET_DAYS }, (_, index) => addDays(today, index)).flatMap(
    (date) => {
      // Noon: the day never changes with the daylight saving time.
      const { target, eaten } = readToday(db, userId, new Date(`${date}T12:00:00`));
      if (!target) return [];
      return [
        {
          date,
          targetKcal: target.kcal,
          eatenKcal: Math.round(eaten.kcal),
          targetProteinG: Math.round(target.proteinG),
          eatenProteinG: Math.round(eaten.proteinG),
        },
      ];
    },
  );
}
