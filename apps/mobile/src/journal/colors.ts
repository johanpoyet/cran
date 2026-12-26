import type { MealType } from '@cran/shared';

import type { ColorToken } from '../theme/tokens';
import type { JournalDay } from './days';

interface Colors {
  color: ColorToken;
  background: ColorToken;
}

export const MEAL_COLORS: Record<MealType, Colors> = {
  breakfast: { color: 'protein', background: 'proteinSoft' },
  lunch: { color: 'carbs', background: 'carbsSoft' },
  snack: { color: 'fat', background: 'fatSoft' },
  dinner: { color: 'accent', background: 'accentSoft' },
};
export const EMPTY_MEAL: Colors = { color: 'textMuted', background: 'bg' };

export const STATUS_COLORS: Record<NonNullable<JournalDay['status']>, Colors> = {
  under: { color: 'warning', background: 'warningSoft' },
  on_target: { color: 'success', background: 'successSoft' },
  over: { color: 'fatText', background: 'fatSoft' },
  today: { color: 'accent', background: 'accentSoft' },
  empty: { color: 'textMuted', background: 'bg' },
};
