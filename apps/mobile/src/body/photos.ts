import { daysBetween, localDateKey } from '@cran/shared';
import { and, asc, count, eq } from 'drizzle-orm';

import { notifyLocalChange } from '../db/changes';
import { newId } from '../db/id';
import * as schema from '../db/schema';
import type { LocalDatabase } from '../db/types';
import { deletePhotoFile, storePhotoFile } from './photo-files';

export type ProgressPhoto = typeof schema.progressPhotos.$inferSelect;

export const POSES = ['front', 'side', 'back'] as const;
export type Pose = (typeof POSES)[number];

export function isPose(value: string | undefined): value is Pose {
  return POSES.some((pose) => pose === value);
}

function own(userId: string, id: string) {
  return and(eq(schema.progressPhotos.id, id), eq(schema.progressPhotos.userId, userId));
}

/** The user's photos of a pose, oldest first. */
export function readPhotos(db: LocalDatabase, userId: string, pose: Pose): ProgressPhoto[] {
  return db
    .select()
    .from(schema.progressPhotos)
    .where(and(eq(schema.progressPhotos.userId, userId), eq(schema.progressPhotos.pose, pose)))
    .orderBy(asc(schema.progressPhotos.date), asc(schema.progressPhotos.createdAt))
    .all();
}

export function readPhoto(db: LocalDatabase, userId: string, id: string): ProgressPhoto | null {
  return db.select().from(schema.progressPhotos).where(own(userId, id)).get() ?? null;
}

/** Photos on the phone, whoever they belong to: what signing out would delete. */
export function countPhotos(db: LocalDatabase): number {
  return db.select({ value: count() }).from(schema.progressPhotos).get()?.value ?? 0;
}

/** Keeps a photo just taken, whose file is still in the cache. */
export function addPhoto(
  db: LocalDatabase,
  userId: string,
  { pose, cacheUri, takenAt }: { pose: Pose; cacheUri: string; takenAt: Date },
): void {
  const id = newId();
  const localUri = storePhotoFile(cacheUri, id);
  try {
    db.insert(schema.progressPhotos)
      .values({
        id,
        userId,
        date: localDateKey(takenAt),
        pose,
        localUri,
        createdAt: takenAt,
        updatedAt: takenAt,
      })
      .run();
  } catch (error) {
    deletePhotoFile(localUri);
    throw error;
  }
  notifyLocalChange();
}

/** Deleted for good, file included: photos are not synchronised, so nothing has to be told. */
export function deletePhoto(db: LocalDatabase, userId: string, id: string): void {
  const photo = readPhoto(db, userId, id);
  if (!photo) return;
  deletePhotoFile(photo.localUri);
  db.delete(schema.progressPhotos).where(own(userId, id)).run();
  notifyLocalChange();
}

/** A weigh-in says something of a photo when it is at most a week away. */
const WEIGHT_DAYS = 7;

/** Weight of the weigh-in closest to a day, null without any within a week. */
export function weightNear(
  weighIns: readonly { date: string; weightKg: number }[],
  day: string,
): number | null {
  let closest: { gap: number; weightKg: number } | null = null;
  for (const { date, weightKg } of weighIns) {
    const gap = Math.abs(daysBetween(day, date));
    if (gap <= WEIGHT_DAYS && (closest === null || gap < closest.gap)) closest = { gap, weightKg };
  }
  return closest?.weightKg ?? null;
}
