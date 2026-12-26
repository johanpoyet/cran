import { localDateKey, WEIGHT_LIMITS_KG } from '@cran/shared';
import { and, eq, inArray } from 'drizzle-orm';
import * as Crypto from 'expo-crypto';

import { notifyLocalChange } from '../db/changes';
import * as schema from '../db/schema';
import type { LocalDatabase } from '../db/types';
import {
  healthAvailable,
  type HealthWeight,
  readHealthWeights,
  requestWeightAccess,
  weightAccessRequested,
} from './client';

/** Past weigh-ins taken at the first import (decision of Johan, S7-2). */
export const HISTORY_DAYS = 90;
const SINCE_KEY = 'health_import_since';

function daysAgo(now: Date, days: number): Date {
  const date = new Date(now);
  date.setDate(date.getDate() - days);
  return date;
}

function readSince(db: LocalDatabase): Date | null {
  const row = db
    .select({ value: schema.localMeta.value })
    .from(schema.localMeta)
    .where(eq(schema.localMeta.key, SINCE_KEY))
    .get();
  return row ? new Date(row.value) : null;
}

/** The import was turned on on this phone (kept there only, erased when signing out). */
export function healthImportEnabled(db: LocalDatabase): boolean {
  return readSince(db) !== null;
}

/**
 * Id of the weigh-in of a sample: the same on every device and after signing in again, so that the
 * server never holds a sample twice (UUID version 8, from a hash of the user and the sample).
 */
export async function weighInId(userId: string, uuid: string): Promise<string> {
  const hash = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `${userId}:${uuid.toLowerCase()}`,
  );
  const variant = ((parseInt(hash.charAt(16), 16) & 0x3) | 0x8).toString(16);
  return [
    hash.slice(0, 8),
    hash.slice(8, 12),
    `8${hash.slice(13, 16)}`,
    `${variant}${hash.slice(17, 20)}`,
    hash.slice(20, 32),
  ].join('-');
}

function importable({ weightKg, measuredAt }: HealthWeight, now: Date): boolean {
  return weightKg >= WEIGHT_LIMITS_KG.min && weightKg <= WEIGHT_LIMITS_KG.max && measuredAt <= now;
}

/**
 * Adds the samples not imported yet and returns how many. One changed or deleted in Cran is left as
 * it is. A row is dated from its measure, not from the import: a change made in Cran on another
 * device is always newer and wins the sync.
 */
async function saveHealthWeights(
  db: LocalDatabase,
  userId: string,
  weights: readonly HealthWeight[],
  now: Date,
): Promise<number> {
  const rows = await Promise.all(
    weights
      .filter((weight) => importable(weight, now))
      .map(async ({ uuid, weightKg, measuredAt }) => ({
        id: await weighInId(userId, uuid),
        userId,
        date: localDateKey(measuredAt),
        measuredAt,
        weightKg: Math.round(weightKg * 100) / 100,
        source: 'healthkit' as const,
        externalId: uuid,
        createdAt: measuredAt,
        updatedAt: measuredAt,
      })),
  );
  if (rows.length === 0) return 0;
  const added = db.transaction((tx) => {
    // Signed out while Apple Health was read: the local data is gone, nothing is written.
    if (!readSince(tx)) return 0;
    const known = new Set(
      tx
        .select({ id: schema.weighIns.id })
        .from(schema.weighIns)
        .where(
          and(
            eq(schema.weighIns.userId, userId),
            inArray(
              schema.weighIns.id,
              rows.map(({ id }) => id),
            ),
          ),
        )
        .all()
        .map(({ id }) => id),
    );
    const fresh = rows.filter(({ id }) => !known.has(id));
    for (const row of fresh) {
      tx.insert(schema.weighIns).values(row).onConflictDoNothing().run();
    }
    return fresh.length;
  });
  if (added > 0) notifyLocalChange();
  return added;
}

/** Imports the new weights, if the import is on. Returns how many were added. */
export async function importHealthWeights(
  db: LocalDatabase,
  userId: string,
  now = new Date(),
): Promise<number> {
  const since = readSince(db);
  if (!since || !healthAvailable()) return 0;
  // The database restored on a new iPhone, where the permission was never asked: the import is
  // turned off, and offered again.
  if (!(await weightAccessRequested())) {
    db.delete(schema.localMeta).where(eq(schema.localMeta.key, SINCE_KEY)).run();
    notifyLocalChange();
    return 0;
  }
  const window = daysAgo(now, HISTORY_DAYS);
  const weights = await readHealthWeights(since > window ? since : window);
  return saveHealthWeights(db, userId, weights, now);
}

/** Asks for the permission, then turns the import on, from 90 days ago. */
export async function enableHealthImport(db: LocalDatabase, now = new Date()): Promise<void> {
  await requestWeightAccess();
  const value = daysAgo(now, HISTORY_DAYS).toISOString();
  db.insert(schema.localMeta).values({ key: SINCE_KEY, value }).onConflictDoNothing().run();
  notifyLocalChange();
}

/** Latest weight known by Apple Health over the last 90 days, null if none can be read. */
export async function latestHealthWeight(now = new Date()): Promise<number | null> {
  const weights = await readHealthWeights(daysAgo(now, HISTORY_DAYS));
  return weights.find((weight) => importable(weight, now))?.weightKg ?? null;
}
