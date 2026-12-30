import { localDateKey } from '@cran/shared';

import { signOut } from '../auth';
import { localDb } from '../db';
import { ApiError, apiRequest } from '../lib/api';
import { Sentry } from '../lib/sentry';
import { pendingCount, requestSync } from '../sync';
import { shareCsv } from './export-file';

export type AccountError = 'network' | 'expired' | 'unknown';

function errorOf(error: unknown): AccountError {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'expired';
  } else if (error instanceof TypeError) {
    return 'network';
  }
  Sentry.captureException(error);
  return 'unknown';
}

/** Excel reads the file as UTF-8 only with it; reading a response as text can drop it. */
const BOM = '\uFEFF';

/**
 * Asks the API for all the data and opens the share sheet. The changes of the phone are sent first;
 * `missing` counts those that could not be, absent from the file.
 */
export async function exportData(): Promise<
  { status: 'success'; missing: number } | { status: 'error'; error: AccountError }
> {
  await requestSync();
  const missing = pendingCount(localDb);
  try {
    const res = await apiRequest('/v1/export.csv', { accept: 'text/csv' });
    const text = await res.text();
    const csv = text.startsWith(BOM) ? text : `${BOM}${text}`;
    await shareCsv(`cran-${localDateKey(new Date())}.csv`, csv);
  } catch (error) {
    return { status: 'error', error: errorOf(error) };
  }
  return { status: 'success', missing };
}

/**
 * Deletes the account on the server, then everything on the phone. Nothing is erased here when the
 * server did not confirm.
 */
export async function deleteAccount(): Promise<
  { status: 'success' } | { status: 'error'; error: AccountError }
> {
  try {
    await apiRequest('/v1/me', { method: 'DELETE' });
  } catch (error) {
    return { status: 'error', error: errorOf(error) };
  }
  await signOut();
  return { status: 'success' };
}
