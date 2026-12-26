// Shared French number formatting: "2 900 kcal", "68,4 kg".
// Intl uses a narrow no-break space (U+202F) as the thousands separator in fr-FR.

const LOCALE = 'fr-FR';

const integerFormat = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });
const weightFormat = new Intl.NumberFormat(LOCALE, {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const decimalFormat = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 });

/** At most one decimal, French separator: "2,7", "28", "0,4". */
export function formatDecimal(value: number): string {
  return decimalFormat.format(value);
}

const twoDecimalsFormat = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 });

/** Millilitres as litres: "1,5 L", "3 L", "0,25 L"; without the unit for "1,5 / 3 L". */
export function formatLiters(ml: number, { unit = true }: { unit?: boolean } = {}): string {
  const liters = twoDecimalsFormat.format(ml / 1000);
  return unit ? `${liters}\u00a0L` : liters;
}

/** Setting per kilo of body weight: "2,2 g / kg", "1,25 g / kg". */
export function formatGramsPerKg(value: number): string {
  return `${twoDecimalsFormat.format(value)}\u00a0g\u00a0/\u00a0kg`;
}

export function formatInteger(value: number): string {
  return integerFormat.format(value);
}

export function formatKcal(kcal: number): string {
  return `${formatInteger(kcal)}\u00a0kcal`;
}

export function formatGrams(grams: number): string {
  return `${formatInteger(grams)}\u00a0g`;
}

export function formatKg(kg: number): string {
  return `${weightFormat.format(kg)}\u00a0kg`;
}

/** At most one decimal: "36,5 cm", "98 cm". */
export function formatCm(cm: number): string {
  return `${formatDecimal(cm)}\u00a0cm`;
}

/**
 * Number typed on a French keyboard: "2,5" or "2.5", spaces allowed ("1 200"). Null when the text
 * is not a plain non-negative decimal number.
 */
export function parseDecimal(text: string): number | null {
  const normalized = text.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(normalized)) return null;
  return Number(normalized);
}

/** Change with its sign: "+0,28", "−0,3", "+150", "0". */
export function formatSigned(value: number, maxDecimals = 0): string {
  const factor = 10 ** maxDecimals;
  const rounded = Math.round(Math.abs(value) * factor) / factor;
  if (rounded === 0) return '0';
  const digits = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: maxDecimals });
  return `${value > 0 ? '+' : '\u2212'}${digits.format(rounded)}`;
}
