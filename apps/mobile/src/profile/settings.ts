import type { Reminder, ReminderKind, Reminders } from '@cran/shared';
import { and, eq, isNull } from 'drizzle-orm';

import { notifyLocalChange } from '../db/changes';
import * as schema from '../db/schema';
import type { LocalDatabase } from '../db/types';

/**
 * Changes the daily water goal on the phone; the sync sends the profile to the server (its
 * `updated_at` moves, so it wins over the server's older version).
 */
export function setWaterGoal(db: LocalDatabase, userId: string, waterGoalMl: number): void {
  db.update(schema.profiles)
    .set({ waterGoalMl, updatedAt: new Date() })
    .where(and(eq(schema.profiles.userId, userId), isNull(schema.profiles.deletedAt)))
    .run();
  notifyLocalChange();
}

/** Reminder settings of the profile, null until it is on the phone. */
export function readReminders(db: LocalDatabase, userId: string): Reminders | null {
  const profile = db
    .select({ reminders: schema.profiles.reminders })
    .from(schema.profiles)
    .where(and(eq(schema.profiles.userId, userId), isNull(schema.profiles.deletedAt)))
    .get();
  return profile?.reminders ?? null;
}

/** Changes one reminder; the others stay as they are. */
export function setReminder(
  db: LocalDatabase,
  userId: string,
  kind: ReminderKind,
  change: Partial<Reminder>,
): void {
  const reminders = readReminders(db, userId);
  if (!reminders) return;
  db.update(schema.profiles)
    .set({
      reminders: { ...reminders, [kind]: { ...reminders[kind], ...change } },
      updatedAt: new Date(),
    })
    .where(and(eq(schema.profiles.userId, userId), isNull(schema.profiles.deletedAt)))
    .run();
  notifyLocalChange();
}
