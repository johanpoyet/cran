import type { LocalDatabase } from '../db/types';
import { createLocalDatabase } from '../test/local-database';
import { insertProfile, insertWeekTarget } from '../test/targets';
import { readPeriod, savePeriod } from './period';
import { recentWeighIns } from './recent';
import { readWeekTarget } from './target';
import type { WeighIn } from './weigh-ins';

const alice = 'alice';
// Saturday; the week started on Monday 21 December.
const today = '2026-12-26';

let db: LocalDatabase;
beforeEach(async () => {
  db = await createLocalDatabase();
});

describe('readWeekTarget (S7-4)', () => {
  it('is unknown without a profile or a target of this user', () => {
    insertWeekTarget(db, alice, '2026-12-21', 2900);
    expect(readWeekTarget(db, alice, today)).toBeNull();
    insertProfile(db, 'bob');
    expect(readWeekTarget(db, 'bob', today)).toBeNull();
  });

  it('has no change for the first target, set this week', () => {
    insertProfile(db, alice);
    insertWeekTarget(db, alice, '2026-12-21', 2900);
    expect(readWeekTarget(db, alice, today)).toEqual({
      maintenanceKcal: 2650,
      targetKcal: 2900,
      method: 'formula',
      changeKcal: null,
      goalRateKgMonth: 1,
    });
  });

  it('is unchanged while an earlier target is still in force', () => {
    insertProfile(db, alice);
    insertWeekTarget(db, alice, '2026-12-07', 2800);
    insertWeekTarget(db, alice, '2026-12-14', 2900);
    expect(readWeekTarget(db, alice, today)).toMatchObject({ targetKcal: 2900, changeKcal: 0 });
  });

  it('gives the change since the previous target, ignoring weeks to come', () => {
    insertProfile(db, alice);
    insertWeekTarget(db, alice, '2026-12-14', 2900);
    insertWeekTarget(db, alice, '2026-12-21', 2950, 'adaptive');
    insertWeekTarget(db, alice, '2026-12-28', 3000, 'adaptive');
    expect(readWeekTarget(db, alice, today)).toMatchObject({
      targetKcal: 2950,
      method: 'adaptive',
      changeKcal: 50,
    });
  });
});

describe('period of the curve', () => {
  it('is 3 months until another one is chosen', () => {
    expect(readPeriod(db)).toBe('quarter');
    savePeriod(db, 'year');
    savePeriod(db, 'month');
    expect(readPeriod(db)).toBe('month');
  });
});

describe('recentWeighIns', () => {
  const on = (...dates: string[]) => dates.map((date) => ({ date }) as WeighIn);

  it('keeps what the year curve needs', () => {
    expect(recentWeighIns(on('2026-12-25', '2025-11-14', '2025-11-13'), today)).toHaveLength(2);
  });

  it('keeps the last day weighed when it is older', () => {
    expect(recentWeighIns(on('2025-06-02', '2025-06-02', '2025-06-01'), today)).toHaveLength(2);
    expect(recentWeighIns([], today)).toEqual([]);
  });
});
