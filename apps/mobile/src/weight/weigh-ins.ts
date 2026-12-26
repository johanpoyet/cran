import { localDateKey } from '@cran/shared';
import { and, desc, eq, isNull } from 'drizzle-orm';

import { notifyLocalChange } from '../db/changes';
import { newId } from '../db/id';
import * as schema from '../db/schema';
import type { LocalDatabase } from '../db/types';

export type WeighIn = typeof schema.weighIns.$inferSelect;

export interface WeighInInput {
  weightKg: number;
  /** Moment of the weigh-in; its local day is stored with it. */
  measuredAt: Date;
}

function own(userId: string, id: string) {
  return and(
    eq(schema.weighIns.id, id),
    eq(schema.weighIns.userId, userId),
    isNull(schema.weighIns.deletedAt),
  );
}

/** Stored with 2 decimals, as on the server (spec section 4). */
function toRow({ weightKg, measuredAt }: WeighInInput) {
  return {
    weightKg: Math.round(weightKg * 100) / 100,
    measuredAt,
    date: localDateKey(measuredAt),
  };
}

/** The user's weigh-ins, latest first (several a day are kept). */
export function readWeighIns(db: LocalDatabase, userId: string): WeighIn[] {
  return db
    .select()
    .from(schema.weighIns)
    .where(and(eq(schema.weighIns.userId, userId), isNull(schema.weighIns.deletedAt)))
    .orderBy(desc(schema.weighIns.date), desc(schema.weighIns.measuredAt))
    .all();
}

export function readWeighIn(db: LocalDatabase, userId: string, id: string): WeighIn | null {
  return db.select().from(schema.weighIns).where(own(userId, id)).get() ?? null;
}

export function addWeighIn(db: LocalDatabase, userId: string, input: WeighInInput): void {
  const now = new Date();
  db.insert(schema.weighIns)
    .values({
      id: newId(),
      userId,
      ...toRow(input),
      source: 'manual',
      createdAt: now,
      updatedAt: now,
    })
    .run();
  notifyLocalChange();
}

export function updateWeighIn(
  db: LocalDatabase,
  userId: string,
  id: string,
  input: WeighInInput,
): void {
  db.update(schema.weighIns)
    .set({ ...toRow(input), updatedAt: new Date() })
    .where(own(userId, id))
    .run();
  notifyLocalChange();
}

/** Soft delete, for the sync. */
export function deleteWeighIn(db: LocalDatabase, userId: string, id: string): void {
  const now = new Date();
  db.update(schema.weighIns).set({ deletedAt: now, updatedAt: now }).where(own(userId, id)).run();
  notifyLocalChange();
}
