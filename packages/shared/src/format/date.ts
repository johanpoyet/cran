// French date labels: "Vendredi 30 octobre".

const dayLabelFormat = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

export function formatDayLabel(date: Date): string {
  const label = dayLabelFormat.format(date);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Time of day as written in French: "8h10", "12h45". */
export function formatTime(date: Date): string {
  return `${String(date.getHours())}h${String(date.getMinutes()).padStart(2, '0')}`;
}

/** Stored time "HH:MM" as said in a sentence: "14h", "8h30". */
export function formatClock(time: string): string {
  const [hours = '0', minutes = '00'] = time.split(':');
  return `${String(Number(hours))}h${minutes === '00' ? '' : minutes}`;
}

/** Time typed by hand: "7h52", "7:52", "7 h 52" or "7h". Null when it is not a time of day. */
export function parseTime(text: string): { hours: number; minutes: number } | null {
  const match = /^(\d{1,2})\s*[h:]\s*(\d{2})?$/i.exec(text.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2] ?? 0);
  return hours < 24 && minutes < 60 ? { hours, minutes } : null;
}

const shortDayFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });

/** "14 oct." */
export function formatShortDay(date: Date): string {
  return shortDayFormat.format(date);
}

const monthFormat = new Intl.DateTimeFormat('fr-FR', { month: 'long' });

/** "Octobre" */
export function formatMonth(date: Date): string {
  const label = monthFormat.format(date);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

const monthYearFormat = new Intl.DateTimeFormat('fr-FR', { month: 'short', year: 'numeric' });

/** "déc. 2025" */
export function formatMonthYear(date: Date): string {
  return monthYearFormat.format(date);
}

const dayMonthFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' });

/** "20 – 26 octobre", "28 septembre – 4 octobre", with the year when it is not the current one. */
export function formatDayRange(from: Date, to: Date, now: Date): string {
  const start =
    from.getMonth() === to.getMonth() ? String(from.getDate()) : dayMonthFormat.format(from);
  const year = to.getFullYear() === now.getFullYear() ? '' : ` ${String(to.getFullYear())}`;
  return `${start} – ${dayMonthFormat.format(to)}${year}`;
}

const weekdayFormat = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric' });

/** "Dimanche 26" */
export function formatWeekday(date: Date): string {
  const label = weekdayFormat.format(date);
  return label.charAt(0).toUpperCase() + label.slice(1);
}
