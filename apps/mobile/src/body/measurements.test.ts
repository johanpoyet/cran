import * as schema from '../db/schema';
import type { LocalDatabase } from '../db/types';
import { createLocalDatabase } from '../test/local-database';
import {
  addMeasurement,
  deleteMeasurement,
  readMeasurement,
  readMeasurements,
  updateMeasurement,
} from './measurements';

jest.mock('expo-crypto', () => ({
  getRandomBytes: (count: number) =>
    Uint8Array.from({ length: count }, () => Math.floor(Math.random() * 256)),
}));

const alice = '0192f0c0-0000-7000-8000-00000000a11c';
const bob = '0192f0c0-0000-7000-8000-000000000b0b';
const none = { armCm: null, chestCm: null, waistCm: null, thighCm: null };

let db: LocalDatabase;

const only = () => {
  const [measurement] = readMeasurements(db, alice);
  if (!measurement) throw new Error('No measurement');
  return measurement;
};

beforeEach(async () => {
  db = await createLocalDatabase();
});

describe('measurements (S7-7)', () => {
  it('keeps the measures taken to the millimetre, queued for the server', () => {
    addMeasurement(db, alice, { ...none, date: '2026-12-26', armCm: 36.54 });

    expect(only()).toMatchObject({ ...none, userId: alice, date: '2026-12-26', armCm: 36.5 });
    expect(
      db.select({ table: schema.pendingChanges.tableName }).from(schema.pendingChanges).all(),
    ).toEqual([{ table: 'measurements' }]);
  });

  it('lists the latest day first, for their user only', () => {
    addMeasurement(db, alice, { ...none, date: '2026-12-01', armCm: 36 });
    addMeasurement(db, alice, { ...none, date: '2026-12-26', armCm: 37 });
    addMeasurement(db, alice, { ...none, date: '2026-12-10', armCm: 36.5 });
    addMeasurement(db, bob, { ...none, date: '2026-12-26', armCm: 50 });

    expect(readMeasurements(db, alice).map(({ armCm }) => armCm)).toEqual([37, 36.5, 36]);
  });

  it('changes and deletes, not those of another user', () => {
    addMeasurement(db, alice, { ...none, date: '2026-12-26', armCm: 36 });
    const { id } = only();

    updateMeasurement(db, bob, id, { ...none, date: '2026-12-26', armCm: 10 });
    deleteMeasurement(db, bob, id);
    expect(only().armCm).toBe(36);

    updateMeasurement(db, alice, id, { ...none, date: '2026-12-25', waistCm: 79 });
    expect(only()).toMatchObject({ date: '2026-12-25', armCm: null, waistCm: 79 });

    deleteMeasurement(db, alice, id);
    expect(readMeasurements(db, alice)).toEqual([]);
    expect(readMeasurement(db, alice, id)).toBeNull();
    // Soft delete, for the sync.
    expect(db.select().from(schema.measurements).all()).toHaveLength(1);
  });
});
