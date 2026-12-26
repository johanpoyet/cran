import { REMINDER_KINDS, type ReminderKind } from '@cran/shared';
import { type Href, router } from 'expo-router';
import { useEffect } from 'react';

import { clearTappedReminder, useTappedReminder } from './client';

const SCREENS: Record<ReminderKind, Href> = {
  meal: '/add',
  weighIn: '/weigh-in',
  weeklyReview: '/journal',
};

/** Opens the screen of a touched reminder: add sheet, weigh-in or journal. */
export function useReminderTap(enabled: boolean): void {
  const tapped = useTappedReminder();
  useEffect(() => {
    if (!enabled || tapped === null) return;
    // Forgotten at once: coming back to the app must not open it again.
    clearTappedReminder();
    const kind = REMINDER_KINDS.find((known) => known === tapped);
    if (kind) router.navigate(SCREENS[kind]);
  }, [enabled, tapped]);
}
