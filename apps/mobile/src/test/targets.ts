// Profile and weekly targets of the weight tab tests.
import * as schema from '../db/schema';
import type { LocalDatabase } from '../db/types';

export function insertProfile(db: LocalDatabase, userId: string): void {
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
      trainingDays: 0,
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
