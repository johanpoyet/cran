import { localDateKey } from '@cran/shared';
import { useCallback } from 'react';

import { localDb, useLocalQuery } from '../db';
import { type Goals, readGoals } from './goals';

/** Goals of the user, read again at each local change. */
export function useGoals(userId: string): Goals | null {
  const today = localDateKey(new Date());
  return useLocalQuery(useCallback(() => readGoals(localDb, userId, today), [userId, today]));
}
