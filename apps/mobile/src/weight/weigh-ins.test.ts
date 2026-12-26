import * as schema from '../db/schema';
import type { LocalDatabase } from '../db/types';
import { createLocalDatabase } from '../test/local-database';
import { addWeighIn, deleteWeighIn, readWeighIn, readWeighIns, updateWeighIn } from './weigh-ins';

jest.mock('expo-crypto', () => ({
  getRandomBytes: (count: number) =>
    Uint8Array.from({ length: count }, () => Math.floor(Math.random() * 256)),
}));

const alice = '0192f0c0-0000-7000-8000-00000000a11c';
const bob = '0192f0c0-0000-7000-8000-000000000b0b';
const morning = new Date(2026, 11, 26, 7, 52);
const evening = new Date(2026, 11, 26, 21, 0);
const yesterday = new Date(2026, 11, 25, 8, 5);

let db: LocalDatabase;

const only = () => {
  const [weighIn] = readWeighIns(db, alice);
  if (!weighIn) throw new Error('No weigh-in');
  return weighIn;
};
const queued = () =>
  db.select({ table: schema.pendingChanges.tableName }).from(schema.pendingChanges).all();

beforeEach(async () => {
  db = await createLocalDatabase();
});

describe('weigh-ins (S7-1)', () => {
  it('keeps a manual weigh-in with its local day, queued for the server', () => {
    addWeighIn(db, alice, { weightKg: 68.456, measuredAt: morning });

    expect(only()).toMatchObject({
      userId: alice,
      date: '2026-12-26',
      measuredAt: morning,
      weightKg: 68.46,
      source: 'manual',
      externalId: null,
    });
    expect(queued()).toEqual([{ table: 'weigh_ins' }]);
  });

  it('lists several a day, latest first, for their user only', () => {
    addWeighIn(db, alice, { weightKg: 68.6, measuredAt: morning });
    addWeighIn(db, alice, { weightKg: 68.2, measuredAt: yesterday });
    addWeighIn(db, alice, { weightKg: 69.5, measuredAt: evening });
    addWeighIn(db, bob, { weightKg: 80, measuredAt: morning });

    expect(readWeighIns(db, alice).map(({ weightKg }) => weightKg)).toEqual([69.5, 68.6, 68.2]);
  });

  it('changes the weight and the day', () => {
    addWeighIn(db, alice, { weightKg: 68.6, measuredAt: morning });

    updateWeighIn(db, alice, only().id, { weightKg: 68.4, measuredAt: yesterday });

    expect(only()).toMatchObject({ weightKg: 68.4, date: '2026-12-25', measuredAt: yesterday });
  });

  it('deletes with a soft delete', () => {
    addWeighIn(db, alice, { weightKg: 68.6, measuredAt: morning });
    const { id } = only();

    deleteWeighIn(db, alice, id);

    expect(readWeighIns(db, alice)).toEqual([]);
    expect(readWeighIn(db, alice, id)).toBeNull();
    expect(db.select().from(schema.weighIns).get()?.deletedAt).toBeInstanceOf(Date);
  });

  it("never reads, changes or deletes another user's weigh-in", () => {
    addWeighIn(db, alice, { weightKg: 68.6, measuredAt: morning });
    const { id } = only();

    updateWeighIn(db, bob, id, { weightKg: 50, measuredAt: yesterday });
    deleteWeighIn(db, bob, id);

    expect(readWeighIn(db, bob, id)).toBeNull();
    expect(only()).toMatchObject({ weightKg: 68.6, date: '2026-12-26' });
  });
});
