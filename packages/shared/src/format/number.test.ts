import { describe, expect, it } from 'vitest';

import {
  formatCm,
  formatDecimal,
  formatGrams,
  formatGramsPerKg,
  formatInteger,
  formatKcal,
  formatKg,
  formatLiters,
  formatSigned,
  parseDecimal,
} from './number';

// Normalise every kind of space so assertions read like the spec ("2 900 kcal").
const plain = (value: string) => value.replace(/[\u00a0\u202f]/g, ' ');

describe('formatInteger', () => {
  it('groups thousands the French way', () => {
    expect(plain(formatInteger(2900))).toBe('2 900');
    expect(plain(formatInteger(12345))).toBe('12 345');
  });

  it('rounds to the nearest integer for display', () => {
    expect(formatInteger(149.6)).toBe('150');
  });
});

describe('formatKcal', () => {
  it('formats energy with a non-breaking unit', () => {
    expect(plain(formatKcal(2900))).toBe('2 900 kcal');
    expect(formatKcal(760)).toBe('760\u00a0kcal');
  });
});

describe('formatGrams', () => {
  it('formats grams as an integer', () => {
    expect(plain(formatGrams(381.4))).toBe('381 g');
  });
});

describe('formatCm', () => {
  it('uses a decimal comma, only when needed', () => {
    expect(plain(formatCm(36.5))).toBe('36,5 cm');
    expect(plain(formatCm(98))).toBe('98 cm');
  });
});

describe('formatKg', () => {
  it('uses a decimal comma and one decimal', () => {
    expect(plain(formatKg(68.4))).toBe('68,4 kg');
    expect(plain(formatKg(70))).toBe('70,0 kg');
    expect(plain(formatKg(66.66))).toBe('66,7 kg');
  });
});

describe('parseDecimal', () => {
  it.each([
    ['162', 162],
    ['2,5', 2.5],
    ['2.5', 2.5],
    [' 1 200 ', 1200],
    ['1 200', 1200],
    ['0,', 0],
    [',5', 0.5],
  ])('reads %j', (text, expected) => {
    expect(parseDecimal(text)).toBe(expected);
  });

  it.each(['', 'abc', '-3', '1,2,3', '1e3', '12 kcal'])('refuses %j', (text) => {
    expect(parseDecimal(text)).toBeNull();
  });
});

describe('formatDecimal', () => {
  it.each([
    [2.7, '2,7'],
    [28, '28'],
    [0.44, '0,4'],
    [1234.56, '1 234,6'],
  ])('writes %d as %s', (value, expected) => {
    expect(plain(formatDecimal(value))).toBe(expected);
  });
});

describe('formatLiters', () => {
  it.each([
    [1500, '1,5 L'],
    [3000, '3 L'],
    [250, '0,25 L'],
    [10_000, '10 L'],
  ])('writes %d ml as %s', (ml, expected) => {
    expect(plain(formatLiters(ml))).toBe(expected);
  });

  it('can leave out the unit', () => {
    expect(formatLiters(1500, { unit: false })).toBe('1,5');
  });
});

describe('formatSigned', () => {
  it.each([
    [0.283, 2, '+0,28'],
    [-0.31, 1, '\u22120,3'],
    [1, 1, '+1'],
    [-0.004, 2, '0'],
    [150, 0, '+150'],
  ])('%f with %i decimals → %s', (value, decimals, expected) => {
    expect(formatSigned(value, decimals)).toBe(expected);
  });

  it('rounds to a whole number by default', () => {
    expect(formatSigned(-49.6)).toBe('\u221250');
  });
});

describe('formatGramsPerKg', () => {
  it('keeps two decimals at most', () => {
    expect(plain(formatGramsPerKg(2.2))).toBe('2,2 g / kg');
    expect(plain(formatGramsPerKg(1.25))).toBe('1,25 g / kg');
  });
});
