import { type Measure, MEASURES } from '@cran/shared';
import { and, desc, eq, isNull } from 'drizzle-orm';

import { notifyLocalChange } from '../db/changes';
import { newId } from '../db/id';
import * as schema from '../db/schema';
import type { LocalDatabase } from '../db/types';

export type Measurement = typeof schema.measurements.$inferSelect;

export type MeasurementInput = { date: string } & Record<Measure, number | null>;

function own(userId: string, id: string) {
  return and(
    eq(schema.measurements.id, id),
    eq(schema.measurements.userId, userId),
    isNull(schema.measurements.deletedAt),
  );
}

/** Stored to the millimetre, as shown. */
function toRow(input: MeasurementInput): MeasurementInput {
  const row = { ...input };
  for (const measure of MEASURES) {
    const cm = input[measure];
    row[measure] = cm === null ? null : Math.round(cm * 10) / 10;
  }
  return row;
}

/** The user's measurements, latest first. */
export function readMeasurements(db: LocalDatabase, userId: string): Measurement[] {
  return db
    .select()
    .from(schema.measurements)
    .where(and(eq(schema.measurements.userId, userId), isNull(schema.measurements.deletedAt)))
    .orderBy(desc(schema.measurements.date), desc(schema.measurements.createdAt))
    .all();
}

export function readMeasurement(db: LocalDatabase, userId: string, id: string): Measurement | null {
  return db.select().from(schema.measurements).where(own(userId, id)).get() ?? null;
}

export function addMeasurement(db: LocalDatabase, userId: string, input: MeasurementInput): void {
  const now = new Date();
  db.insert(schema.measurements)
    .values({ id: newId(), userId, ...toRow(input), createdAt: now, updatedAt: now })
    .run();
  notifyLocalChange();
}

export function updateMeasurement(
  db: LocalDatabase,
  userId: string,
  id: string,
  input: MeasurementInput,
): void {
  db.update(schema.measurements)
    .set({ ...toRow(input), updatedAt: new Date() })
    .where(own(userId, id))
    .run();
  notifyLocalChange();
}

/** Soft delete, for the sync. */
export function deleteMeasurement(db: LocalDatabase, userId: string, id: string): void {
  const now = new Date();
  db.update(schema.measurements)
    .set({ deletedAt: now, updatedAt: now })
    .where(own(userId, id))
    .run();
  notifyLocalChange();
}
