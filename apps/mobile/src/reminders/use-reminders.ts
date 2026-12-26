import { useEffect } from 'react';
import { AppState } from 'react-native';

import type { AuthStatus } from '../auth';
import { onLocalChange } from '../db/changes';
import type { LocalDatabase } from '../db/types';
import { Sentry } from '../lib/sentry';
import { refreshReminders, stopReminders } from './plan';

function report(error: unknown): void {
  Sentry.captureException(error);
}

/**
 * Keeps the reminders of the phone up to date (S8-1): at launch, when the app comes back and at
 * each local change, so that logging a meal removes the reminder of the day.
 */
export function useReminders(
  db: LocalDatabase,
  userId: string | null,
  authStatus: AuthStatus,
  databaseReady: boolean,
): void {
  useEffect(() => {
    if (authStatus === 'signedOut') stopReminders().catch(report);
    if (authStatus !== 'ready' || !databaseReady || !userId) return;
    const run = () => {
      refreshReminders(db, userId).catch(report);
    };
    run();
    const stopListening = onLocalChange(run);
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') run();
    });
    return () => {
      stopListening();
      appState.remove();
    };
  }, [db, userId, authStatus, databaseReady]);
}
