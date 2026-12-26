import { addDays, formatDayLabel, localDateKey } from '@cran/shared';
import type { TFunction } from 'i18next';

/** Local midnight of a day "YYYY-MM-DD". */
export function dayDate(day: string): Date {
  return new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)));
}

/** "Aujourd’hui", "Hier", "Mardi 27 octobre", with the year when it is not the current one. */
export function dayLabel(t: TFunction, day: string, now: Date): string {
  const today = localDateKey(now);
  if (day === today) return t('weight.today');
  if (day === addDays(today, -1)) return t('weight.yesterday');
  const year = Number(day.slice(0, 4));
  const label = formatDayLabel(dayDate(day));
  return year === now.getFullYear() ? label : `${label} ${String(year)}`;
}
