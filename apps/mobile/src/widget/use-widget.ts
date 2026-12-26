import { useEffect } from 'react';
import { AppState } from 'react-native';

import type { AuthStatus } from '../auth';
import { onLocalChange } from '../db/changes';
import type { LocalDatabase } from '../db/types';
import { Sentry } from '../lib/sentry';
import { writeWidget } from './client';
import { readWidgetDays } from './days';

/** What the widget holds, to redraw it only when it changes: iOS limits how often it can be. */
let current: string | null | undefined;

function write(days: string | null): void {
  if (days === current) return;
  writeWidget(days);
  current = days;
}

/** Keeps the widget up to date (S8-2): at launch, when the app comes back, at each local change. */
export function useWidget(
  db: LocalDatabase,
  userId: string | null,
  authStatus: AuthStatus,
  databaseReady: boolean,
): void {
  useEffect(() => {
    const run = (read: () => string | null) => {
      try {
        write(read());
      } catch (error) {
        Sentry.captureException(error);
      }
    };
    // Health data: nothing stays on the home screen after signing out.
    if (authStatus === 'signedOut') run(() => null);
    if (authStatus !== 'ready' || !databaseReady || !userId) return;
    const refresh = () => {
      run(() => JSON.stringify(readWidgetDays(db, userId, new Date())));
    };
    refresh();
    const stopListening = onLocalChange(refresh);
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      stopListening();
      appState.remove();
    };
  }, [db, userId, authStatus, databaseReady]);
}
