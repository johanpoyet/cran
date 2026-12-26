import { useEffect } from 'react';
import { AppState } from 'react-native';

import type { LocalDatabase } from '../db/types';
import { Sentry } from '../lib/sentry';
import { importHealthWeights } from './import';

/** Imports the new weights of Apple Health at launch and when the app comes back (S7-2). */
export function useHealthImport(db: LocalDatabase, userId: string | null, enabled: boolean): void {
  useEffect(() => {
    if (!enabled || !userId) return;
    const run = () => {
      importHealthWeights(db, userId).catch((error: unknown) => {
        Sentry.captureException(error);
      });
    };
    run();
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') run();
    });
    return () => {
      appState.remove();
    };
  }, [db, userId, enabled]);
}
