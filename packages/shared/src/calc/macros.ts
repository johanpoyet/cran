import { assertPositive } from './assert';
import { KCAL_PER_GRAM, PROFILE_DEFAULTS } from './constants';
import type { Macros } from './types';

export interface MacrosInput {
  targetKcal: number;
  /** Trend weight (7-day average), or the last weigh-in when there is no trend yet. */
  weightKg: number;
  proteinGPerKg?: number;
  fatGPerKg?: number;
}

/**
 * Protein and fat come from body weight (rounded to the gram); carbs take the remaining
 * calories, rounded down so the macros never exceed the target. The training bonus therefore
 * lands entirely in carbs.
 */
export function macrosForTarget({
  targetKcal,
  weightKg,
  proteinGPerKg = PROFILE_DEFAULTS.proteinGPerKg,
  fatGPerKg = PROFILE_DEFAULTS.fatGPerKg,
}: MacrosInput): Macros {
  assertPositive('targetKcal', targetKcal);
  assertPositive('weightKg', weightKg);
  assertPositive('proteinGPerKg', proteinGPerKg);
  assertPositive('fatGPerKg', fatGPerKg);

  const proteinG = Math.round(proteinGPerKg * weightKg);
  const fatG = Math.round(fatGPerKg * weightKg);
  const remainingKcal = targetKcal - KCAL_PER_GRAM.protein * proteinG - KCAL_PER_GRAM.fat * fatG;
  if (remainingKcal < 0) {
    throw new RangeError('targetKcal is too low for the protein and fat settings');
  }
  return { proteinG, fatG, carbsG: Math.floor(remainingKcal / KCAL_PER_GRAM.carbs) };
}

/**
 * Carbs left by some protein and fat. When they no longer fit in the target (lower rate, heavier
 * body), fat gives way first, then protein: a new week always gets a target.
 */
export function fitMacros(targetKcal: number, wanted: Omit<Macros, 'carbsG'>): Macros {
  assertPositive('targetKcal', targetKcal);
  const proteinG = Math.min(wanted.proteinG, Math.floor(targetKcal / KCAL_PER_GRAM.protein));
  const afterProtein = targetKcal - KCAL_PER_GRAM.protein * proteinG;
  const fatG = Math.min(wanted.fatG, Math.floor(afterProtein / KCAL_PER_GRAM.fat));
  const carbsG = Math.floor((afterProtein - KCAL_PER_GRAM.fat * fatG) / KCAL_PER_GRAM.carbs);
  return { proteinG, fatG, carbsG };
}

/** Share of the calories of each macro in whole percents, adding up to 100. */
export function macroShares({ proteinG, carbsG, fatG }: Macros): Macros {
  const kcal = {
    proteinG: proteinG * KCAL_PER_GRAM.protein,
    carbsG: carbsG * KCAL_PER_GRAM.carbs,
    fatG: fatG * KCAL_PER_GRAM.fat,
  };
  const total = kcal.proteinG + kcal.carbsG + kcal.fatG;
  assertPositive('macros', total);
  const shares = (['proteinG', 'carbsG', 'fatG'] as const).map((macro) => {
    const exact = (kcal[macro] * 100) / total;
    return { macro, percent: Math.floor(exact), rest: exact - Math.floor(exact) };
  });
  const missing = 100 - shares.reduce((sum, { percent }) => sum + percent, 0);
  // The percents lost by rounding down go to the largest remainders.
  const rounded = [...shares].sort((a, b) => b.rest - a.rest);
  const result: Macros = { proteinG: 0, carbsG: 0, fatG: 0 };
  rounded.forEach(({ macro, percent }, index) => {
    result[macro] = percent + (index < missing ? 1 : 0);
  });
  return result;
}
