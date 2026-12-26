import { localDateKey, type PlannedReminder, planReminders } from '@cran/shared';
import { and, desc, eq, isNull } from 'drizzle-orm';

import * as schema from '../db/schema';
import type { LocalDatabase } from '../db/types';
import i18n from '../i18n';
import { readReminders } from '../profile/settings';
import { cancelReminders, reminderPermission, scheduleReminders } from './client';

/** Reminders to come, from the settings, the journal of today and the last weigh-in. */
export function readPlan(db: LocalDatabase, userId: string, now: Date): PlannedReminder[] {
  const reminders = readReminders(db, userId);
  if (!reminders) return [];
  const logged = db
    .select({ id: schema.logEntries.id })
    .from(schema.logEntries)
    .where(
      and(
        eq(schema.logEntries.userId, userId),
        eq(schema.logEntries.date, localDateKey(now)),
        isNull(schema.logEntries.deletedAt),
      ),
    )
    .limit(1)
    .get();
  const weighIn = db
    .select({ date: schema.weighIns.date })
    .from(schema.weighIns)
    .where(and(eq(schema.weighIns.userId, userId), isNull(schema.weighIns.deletedAt)))
    .orderBy(desc(schema.weighIns.date))
    .limit(1)
    .get();
  return planReminders({
    now,
    reminders,
    loggedToday: logged !== undefined,
    lastWeighIn: weighIn?.date ?? null,
  });
}

/** The plan the phone holds, to leave it alone when a change does not touch it (a glass of water). */
let current: string | null = null;
// One at a time: signing out while reminders are being planned must have the last word.
let queue: Promise<void> = Promise.resolve();

function enqueue(job: () => Promise<void>): Promise<void> {
  const done = queue.then(job);
  queue = done.catch(() => undefined);
  return done;
}

export function refreshReminders(db: LocalDatabase, userId: string): Promise<void> {
  return enqueue(async () => {
    if ((await reminderPermission()) !== 'granted') {
      current = null;
      return;
    }
    const plan = readPlan(db, userId, new Date());
    const key = JSON.stringify(plan);
    if (key === current) return;
    current = null;
    await scheduleReminders(
      plan.map((reminder) => ({
        ...reminder,
        title: i18n.t(`reminders.${reminder.kind}.notificationTitle`),
        body: i18n.t(`reminders.${reminder.kind}.notificationBody`),
      })),
    );
    current = key;
  });
}

/** Nobody signed in: no reminder. */
export function stopReminders(): Promise<void> {
  return enqueue(async () => {
    current = null;
    await cancelReminders();
  });
}
