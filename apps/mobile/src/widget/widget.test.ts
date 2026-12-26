import { act, renderHook } from '@testing-library/react-native';

import type { AuthStatus } from '../auth';
import { notifyLocalChange } from '../db/changes';
import type { LocalDatabase } from '../db/types';
import { createLocalDatabase } from '../test/local-database';
import { insertProfile, insertWeekTarget, logMeal } from '../test/targets';
import { writeWidget } from './client';
import { readWidgetDays, WIDGET_DAYS } from './days';
import { useWidget } from './use-widget';

const alice = '0192f0c0-0000-7000-8000-00000000a11c';
const bob = '0192f0c0-0000-7000-8000-000000000b0b';
// A Saturday; Monday (bit 0) is a training day.
const now = new Date(2026, 11, 26, 13);

let db: LocalDatabase;

beforeEach(async () => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now });
  db = await createLocalDatabase();
  insertProfile(db, alice, { trainingDays: 1 });
  insertWeekTarget(db, alice, '2026-12-21', 2900);
});
afterEach(() => {
  jest.useRealTimers();
});

describe('readWidgetDays (S8-2)', () => {
  it('gives today with what was eaten, then the days to come with their own target', () => {
    logMeal(db, alice, '2026-12-26', 500.4);
    logMeal(db, alice, '2026-12-25', 900);
    logMeal(db, bob, '2026-12-26', 900);

    const days = readWidgetDays(db, alice, now);

    expect(days).toHaveLength(WIDGET_DAYS);
    expect(days[0]).toEqual({
      date: '2026-12-26',
      targetKcal: 2900,
      eatenKcal: 500,
      targetProteinG: 150,
      eatenProteinG: 25,
    });
    // Monday 28: training bonus.
    expect(days[2]).toMatchObject({ date: '2026-12-28', targetKcal: 3050, eatenKcal: 0 });
  });

  it('is empty without a target', () => {
    expect(readWidgetDays(db, bob, now)).toEqual([]);
  });
});

describe('useWidget (S8-2)', () => {
  const start = (status: AuthStatus, databaseReady = true) =>
    renderHook(() => {
      useWidget(db, status === 'ready' ? alice : null, status, databaseReady);
    });

  it('redraws when something is logged, not for the rest, and empties once signed out', async () => {
    await start('loading');
    await start('ready', false);
    expect(writeWidget).not.toHaveBeenCalled();

    const { unmount } = await start('ready');
    expect(writeWidget).toHaveBeenCalledTimes(1);
    await act(() => {
      notifyLocalChange();
    });
    expect(writeWidget).toHaveBeenCalledTimes(1);

    logMeal(db, alice, '2026-12-26', 500);
    await act(() => {
      notifyLocalChange();
    });
    expect(writeWidget).toHaveBeenCalledTimes(2);
    expect(jest.mocked(writeWidget).mock.calls[1]?.[0]).toContain('"eatenKcal":500');

    await unmount();
    await start('signedOut');
    expect(writeWidget).toHaveBeenLastCalledWith(null);
  });
});
