import { describe, expect, it } from 'vitest';

import {
  formatClock,
  formatDayLabel,
  formatDayRange,
  formatMonth,
  formatMonthYear,
  formatShortDay,
  formatTime,
  formatWeekday,
  parseTime,
} from './date';

describe('formatDayLabel', () => {
  it('formats a capitalised weekday, day and month', () => {
    expect(formatDayLabel(new Date(2026, 9, 27))).toBe('Mardi 27 octobre');
    expect(formatDayLabel(new Date(2026, 0, 1))).toBe('Jeudi 1 janvier');
  });

  it('uses the local date, not UTC', () => {
    expect(formatDayLabel(new Date(2026, 9, 30, 23, 59))).toBe('Vendredi 30 octobre');
  });
});

describe('formatTime', () => {
  it.each([
    [new Date(2026, 9, 27, 8, 10), '8h10'],
    [new Date(2026, 9, 27, 12, 45), '12h45'],
    [new Date(2026, 9, 27, 0, 5), '0h05'],
  ])('writes %s as %s', (date, expected) => {
    expect(formatTime(date)).toBe(expected);
  });
});

describe('parseTime', () => {
  it.each([
    ['7h52', 7, 52],
    ['07:05', 7, 5],
    [' 7 H 52 ', 7, 52],
    ['7h', 7, 0],
    ['23h59', 23, 59],
  ])('reads %j', (text, hours, minutes) => {
    expect(parseTime(text)).toEqual({ hours, minutes });
  });

  it.each(['', '7', '24h00', '7h60', '7h5', 'midi'])('refuses %j', (text) => {
    expect(parseTime(text)).toBeNull();
  });
});

describe('formatShortDay and formatMonth', () => {
  it('writes the labels of the weight screen', () => {
    expect(formatShortDay(new Date(2026, 9, 14))).toBe('14 oct.');
    expect(formatMonth(new Date(2026, 11, 1))).toBe('Décembre');
    expect(formatMonthYear(new Date(2025, 11, 27))).toBe('déc. 2025');
  });
});

describe('formatDayRange and formatWeekday', () => {
  const now = new Date(2026, 11, 26);

  it('writes a week as in the journal mockup', () => {
    const range = (from: Date, to: Date) => formatDayRange(from, to, now);
    expect(range(new Date(2026, 9, 20), new Date(2026, 9, 26))).toBe('20 – 26 octobre');
    expect(range(new Date(2026, 8, 28), new Date(2026, 9, 4))).toBe('28 septembre – 4 octobre');
    expect(range(new Date(2025, 11, 22), new Date(2025, 11, 28))).toBe('22 – 28 décembre 2025');
  });

  it('writes a day of the list', () => {
    expect(formatWeekday(new Date(2026, 9, 25))).toBe('Dimanche 25');
  });
});

describe('formatClock', () => {
  it('leaves out the minutes of a full hour', () => {
    expect(formatClock('14:00')).toBe('14h');
    expect(formatClock('08:30')).toBe('8h30');
  });
});
