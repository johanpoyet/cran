// Profile, weekly targets and meals of the weight and journal tests.
import type { MealType } from '@cran/shared';

import * as schema from '../db/schema';
import type { LocalDatabase } from '../db/types';

export function insertProfile(
  db: LocalDatabase,
  userId: string,
  { trainingDays = 0 }: { trainingDays?: number } = {},
): void {
  db.insert(schema.profiles)
    .values({
      id: `profile-${userId}`,
      userId,
      sex: 'male',
      birthYear: 2005,
      heightCm: 180,
      activityLevel: 3,
      goalRateKgMonth: 1,
      proteinGPerKg: 2.2,
      fatGPerKg: 1.25,
      trainingBonusKcal: 150,
      trainingDays,
      waterGoalMl: 3000,
      reminders: {
        meal: { enabled: true, time: '14:00' },
        weighIn: { enabled: true, time: '08:00' },
        weeklyReview: { enabled: false, time: '19:00' },
      },
    })
    .run();
}

export function insertWeekTarget(
  db: LocalDatabase,
  userId: string,
  weekStart: string,
  targetKcal: number,
  method: 'formula' | 'adaptive' = 'formula',
): void {
  db.insert(schema.weeklyTargets)
    .values({
      id: `target-${weekStart}-${userId}`,
      userId,
      weekStart,
      maintenanceKcal: targetKcal - 250,
      targetKcal,
      proteinG: 150,
      carbsG: 381,
      fatG: 86,
      method,
      status: method === 'formula' ? 'insufficient_data' : 'on_track',
    })
    .run();
}

let meal = 0;
/** Something eaten that day, with 1 g of protein for 20 kcal. */
export function logMeal(
  db: LocalDatabase,
  userId: string,
  date: string,
  kcal: number,
  mealType: MealType = 'lunch',
): string {
  meal += 1;
  const id = `meal-${String(meal)}`;
  db.insert(schema.logEntries)
    .values({
      id,
      userId,
      date,
      mealType,
      label: `Repas ${String(meal)}`,
      kcal,
      proteinG: kcal / 20,
      carbsG: 0,
      fatG: 0,
      loggedAt: new Date(`${date}T12:30:00`),
    })
    .run();
  return id;
}
