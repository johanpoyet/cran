import { daysBetween, formatKg, formatShortDay, localDateKey } from '@cran/shared';
import type { TFunction } from 'i18next';

import { dayDate } from '../weight/labels';
import { type ProgressPhoto, weightNear } from './photos';

/** "27 oct.", with the year when it is not the current one. */
export function shortDay(day: string, now: Date): string {
  const label = formatShortDay(dayDate(day));
  const year = day.slice(0, 4);
  return year === String(now.getFullYear()) ? label : `${label} ${year}`;
}

/** "27 oct. · 68,4 kg", the day alone without a weigh-in around it. */
export function photoCaption(
  photo: ProgressPhoto,
  weighIns: readonly { date: string; weightKg: number }[],
  now: Date,
): string {
  const weightKg = weightNear(weighIns, photo.date);
  const day = shortDay(photo.date, now);
  return weightKg === null ? day : `${day} · ${formatKg(weightKg)}`;
}

/** "Dernière mesure il y a 12 jours" */
export function lastMeasuredLabel(t: TFunction, day: string | undefined, now: Date): string {
  if (day === undefined) return t('body.neverMeasured');
  const days = daysBetween(day, localDateKey(now));
  if (days <= 0) return t('body.measuredToday');
  if (days === 1) return t('body.measuredYesterday');
  return t('body.measuredAgo', { count: days });
}
