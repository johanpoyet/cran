import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';

import type { LocalDatabase } from '../db/types';
import { importHealthWeights } from '../health/import';
import { Sentry } from '../lib/sentry';
import { requestSync } from '../sync/scheduler';
import { SYNC_WAIT_MS, useWeekTarget } from './use-week-target';
import { saveWeekTarget, weekTargetMissing } from './week-target';

jest.mock('../health/import', () => ({ importHealthWeights: jest.fn() }));
jest.mock('../sync/scheduler', () => ({ requestSync: jest.fn() }));
jest.mock('./week-target', () => ({ saveWeekTarget: jest.fn(), weekTargetMissing: jest.fn() }));

const db = {} as LocalDatabase;

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(requestSync).mockResolvedValue();
  jest.mocked(importHealthWeights).mockResolvedValue(0);
  jest.mocked(saveWeekTarget).mockResolvedValue(true);
  jest.mocked(weekTargetMissing).mockReturnValue(true);
});
afterEach(() => {
  jest.useRealTimers();
});

const start = (userId: string | null = 'alice', enabled = true) =>
  renderHook(() => {
    useWeekTarget(db, userId, enabled);
  });

describe('useWeekTarget', () => {
  it('syncs and imports before computing, at launch and when the app comes back', async () => {
    const listen = jest.spyOn(AppState, 'addEventListener');
    await start();
    expect(requestSync).toHaveBeenCalledTimes(1);
    expect(importHealthWeights).toHaveBeenCalledTimes(1);
    expect(saveWeekTarget).toHaveBeenCalledTimes(1);

    const onChange = listen.mock.calls.find(([event]) => event === 'change')?.[1];
    await act(() => {
      onChange?.('background');
      onChange?.('active');
    });
    expect(saveWeekTarget).toHaveBeenCalledTimes(2);
  });

  it('does nothing when the week has its target, or before the app is ready', async () => {
    await start(null);
    await start('alice', false);
    jest.mocked(weekTargetMissing).mockReturnValue(false);
    await start();
    expect(requestSync).not.toHaveBeenCalled();
    expect(saveWeekTarget).not.toHaveBeenCalled();
  });

  it('does not wait forever for a slow server, nor for Apple Health', async () => {
    jest.useFakeTimers();
    jest.mocked(requestSync).mockReturnValue(new Promise(() => undefined));
    jest.mocked(importHealthWeights).mockRejectedValue(new Error('Health'));
    await start();
    expect(saveWeekTarget).not.toHaveBeenCalled();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(SYNC_WAIT_MS);
    });
    expect(saveWeekTarget).toHaveBeenCalledTimes(1);
  });

  it('reports a failure', async () => {
    const failure = new Error('SQLite');
    jest.mocked(saveWeekTarget).mockRejectedValue(failure);
    await start();
    expect(Sentry.captureException).toHaveBeenCalledWith(failure);
  });
});
