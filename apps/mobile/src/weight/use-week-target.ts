import { useEffect } from 'react';
import { AppState } from 'react-native';

import type { LocalDatabase } from '../db/types';
import { importHealthWeights } from '../health/import';
import { Sentry } from '../lib/sentry';
import { requestSync } from '../sync/scheduler';
import { saveWeekTarget, weekTargetMissing } from './week-target';

/** A slow network must not hold the new target back. */
export const SYNC_WAIT_MS = 10_000;

/** Latest data first (other phones, Apple Health), then the target; offline, the local data does. */
async function update(db: LocalDatabase, userId: string): Promise<void> {
  if (!weekTargetMissing(db, userId, new Date())) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    requestSync(),
    new Promise<void>((resolve) => {
      timer = setTimeout(resolve, SYNC_WAIT_MS);
    }),
  ]);
  clearTimeout(timer);
  // Its own hook reports a failed import: the weigh-ins already there are enough here.
  await importHealthWeights(db, userId).catch(() => 0);
  await saveWeekTarget(db, userId);
}

/** Target of the new week, at launch or when the app comes back (S7-5). Runs after `useSync`. */
export function useWeekTarget(db: LocalDatabase, userId: string | null, enabled: boolean): void {
  useEffect(() => {
    if (!enabled || !userId) return;
    let running = false;
    const run = () => {
      if (running) return;
      running = true;
      update(db, userId)
        .catch((error: unknown) => {
          Sentry.captureException(error);
        })
        .finally(() => {
          running = false;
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
