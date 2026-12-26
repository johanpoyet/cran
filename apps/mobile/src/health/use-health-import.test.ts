import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';

import type { LocalDatabase } from '../db/types';
import { Sentry } from '../lib/sentry';
import { importHealthWeights } from './import';
import { useHealthImport } from './use-health-import';

jest.mock('./import', () => ({ importHealthWeights: jest.fn(() => Promise.resolve(0)) }));

const db = {} as LocalDatabase;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('useHealthImport', () => {
  it('imports at launch and when the app comes back', async () => {
    const listen = jest.spyOn(AppState, 'addEventListener');
    await renderHook(() => {
      useHealthImport(db, 'alice', true);
    });
    expect(importHealthWeights).toHaveBeenCalledTimes(1);
    expect(importHealthWeights).toHaveBeenCalledWith(db, 'alice');

    const onChange = listen.mock.calls.find(([event]) => event === 'change')?.[1];
    await act(() => {
      onChange?.('background');
      onChange?.('active');
    });
    expect(importHealthWeights).toHaveBeenCalledTimes(2);
  });

  it('waits for the signed-in user and the local database', async () => {
    await renderHook(() => {
      useHealthImport(db, null, true);
      useHealthImport(db, 'alice', false);
    });
    expect(importHealthWeights).not.toHaveBeenCalled();
  });

  it('reports a failed import', async () => {
    const failure = new Error('Health');
    jest.mocked(importHealthWeights).mockRejectedValueOnce(failure);
    await renderHook(() => {
      useHealthImport(db, 'alice', true);
    });
    expect(Sentry.captureException).toHaveBeenCalledWith(failure);
  });
});
