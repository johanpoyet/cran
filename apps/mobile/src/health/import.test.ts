import { syncRowSchemas } from '@cran/shared';

import { clearLocalData } from '../db/local-data';
import * as schema from '../db/schema';
import type { LocalDatabase } from '../db/types';
import { syncNow } from '../sync/engine';
import { toWire } from '../sync/tables';
import { createFakeSyncServer } from '../test/fake-sync-server';
import { createLocalDatabase } from '../test/local-database';
import { me } from '../test/me';
import { deleteWeighIn, readWeighIns, updateWeighIn } from '../weight/weigh-ins';
import {
  healthAvailable,
  type HealthWeight,
  readHealthWeights,
  requestWeightAccess,
  weightAccessRequested,
} from './client';
import {
  enableHealthImport,
  healthImportEnabled,
  importHealthWeights,
  latestHealthWeight,
  weighInId,
} from './import';

jest.mock('../auth/client', () => jest.requireActual<object>('../test/fake-auth-client'));
jest.mock('expo-crypto', () => {
  const { createHash } = jest.requireActual<{
    createHash: (name: string) => {
      update: (value: string) => { digest: (encoding: string) => string };
    };
  }>('node:crypto');
  return {
    CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
    digestStringAsync: (_: string, value: string) =>
      Promise.resolve(createHash('sha256').update(value).digest('hex')),
    getRandomBytes: (count: number) =>
      Uint8Array.from({ length: count }, () => Math.floor(Math.random() * 256)),
  };
});

const alice = me.user.id;
const bob = '0192f0c0-0000-7000-8000-000000000b0b';
const now = new Date(2026, 11, 26, 9, 0);
const today: HealthWeight = {
  uuid: '5F0E8A52-6B0F-4C5E-9C8D-0A1B2C3D4E5F',
  weightKg: 68.6049,
  measuredAt: new Date(2026, 11, 26, 7, 52),
};
const yesterday: HealthWeight = {
  uuid: '6F0E8A52-6B0F-4C5E-9C8D-0A1B2C3D4E5F',
  weightKg: 68.2,
  measuredAt: new Date(2026, 11, 25, 8, 5),
};

let db: LocalDatabase;
const weights = (database = db) => readWeighIns(database, alice).map(({ weightKg }) => weightKg);

beforeEach(async () => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
  db = await createLocalDatabase();
  jest.mocked(healthAvailable).mockReturnValue(true);
  jest.mocked(weightAccessRequested).mockResolvedValue(true);
  jest.mocked(requestWeightAccess).mockResolvedValue();
  jest.mocked(readHealthWeights).mockResolvedValue([today, yesterday]);
});

describe('Apple Health import (S7-2)', () => {
  it('reads nothing before it is turned on', async () => {
    expect(await importHealthWeights(db, alice, now)).toBe(0);
    expect(readHealthWeights).not.toHaveBeenCalled();
    expect(healthImportEnabled(db)).toBe(false);
  });

  it('asks for the permission, then takes the last 90 days', async () => {
    await enableHealthImport(db, now);
    expect(requestWeightAccess).toHaveBeenCalledTimes(1);
    expect(healthImportEnabled(db)).toBe(true);

    expect(await importHealthWeights(db, alice, now)).toBe(2);
    expect(readHealthWeights).toHaveBeenCalledWith(new Date(2026, 8, 27, 9, 0));
    expect(readWeighIns(db, alice)[0]).toMatchObject({
      weightKg: 68.6,
      date: '2026-12-26',
      measuredAt: today.measuredAt,
      source: 'healthkit',
      externalId: today.uuid,
    });
  });

  it('never goes further back than the last 90 days later on', async () => {
    await enableHealthImport(db, now);
    await importHealthWeights(db, alice, new Date(2027, 5, 30, 9, 0));
    expect(readHealthWeights).toHaveBeenCalledWith(new Date(2027, 3, 1, 9, 0));
  });

  it('adds only the new samples, and leaves the changes made in Cran', async () => {
    await enableHealthImport(db, now);
    await importHealthWeights(db, alice, now);
    const [first, second] = readWeighIns(db, alice);
    updateWeighIn(db, alice, first?.id ?? '', { weightKg: 68.5, measuredAt: today.measuredAt });
    deleteWeighIn(db, alice, second?.id ?? '');

    expect(await importHealthWeights(db, alice, now)).toBe(0);
    expect(weights()).toEqual([68.5]);
  });

  it('skips a weight out of bounds or to come', async () => {
    jest.mocked(readHealthWeights).mockResolvedValue([
      { ...today, weightKg: 12 },
      { ...yesterday, measuredAt: new Date(2026, 11, 27) },
    ]);
    await enableHealthImport(db, now);
    expect(await importHealthWeights(db, alice, now)).toBe(0);
    expect(await latestHealthWeight(now)).toBeNull();
  });

  it('builds rows valid for the server, the same on every device', async () => {
    await enableHealthImport(db, now);
    await importHealthWeights(db, alice, now);

    const row = db.select().from(schema.weighIns).get();
    expect(syncRowSchemas.weigh_ins.safeParse(toWire('weigh_ins', row ?? {})).success).toBe(true);
    expect(await weighInId(alice, today.uuid)).toBe(
      await weighInId(alice, today.uuid.toLowerCase()),
    );
    expect(await weighInId(alice, today.uuid)).not.toBe(await weighInId(bob, today.uuid));
  });

  it('keeps the change made on another device when the sample is imported again', async () => {
    const server = createFakeSyncServer([]);
    jest.spyOn(globalThis, 'fetch').mockImplementation(server.fetch);
    await enableHealthImport(db, now);
    await importHealthWeights(db, alice, now);
    const [first, second] = readWeighIns(db, alice);
    updateWeighIn(db, alice, first?.id ?? '', { weightKg: 68.5, measuredAt: today.measuredAt });
    deleteWeighIn(db, alice, second?.id ?? '');
    await syncNow(db);

    // A new phone, importing before its first synchronisation.
    const other = await createLocalDatabase();
    await enableHealthImport(other, now);
    expect(await importHealthWeights(other, alice, now)).toBe(2);
    await syncNow(other);
    await syncNow(db);

    expect(weights(other)).toEqual([68.5]);
    expect(weights()).toEqual([68.5]);
  });

  it('turns itself off when the permission was never asked on this phone', async () => {
    await enableHealthImport(db, now);
    jest.mocked(weightAccessRequested).mockResolvedValue(false);

    expect(await importHealthWeights(db, alice, now)).toBe(0);
    expect(readHealthWeights).not.toHaveBeenCalled();
    expect(healthImportEnabled(db)).toBe(false);
  });

  it('writes nothing when the user signs out meanwhile', async () => {
    await enableHealthImport(db, now);
    jest.mocked(readHealthWeights).mockImplementation(() => {
      clearLocalData(db);
      return Promise.resolve([today]);
    });

    expect(await importHealthWeights(db, alice, now)).toBe(0);
    expect(db.select().from(schema.weighIns).all()).toEqual([]);
  });
});
