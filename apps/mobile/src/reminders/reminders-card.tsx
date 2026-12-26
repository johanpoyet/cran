import { formatClock, REMINDER_KINDS } from '@cran/shared';
import { router } from 'expo-router';
import { BellOff } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Linking, StyleSheet, View } from 'react-native';

import { localDb, notifyLocalChange, useLocalQuery } from '../db';
import { Sentry } from '../lib/sentry';
import { readReminders, setReminder } from '../profile/settings';
import { colors, space } from '../theme/tokens';
import { Card, InfoBanner, LinkButton, SwitchRow, Text } from '../ui';
import { type ReminderPermission, reminderPermission, requestReminderPermission } from './client';

function report(error: unknown): void {
  Sentry.captureException(error);
}

/** Meal, weigh-in and Sunday reminders of "Objectifs" (mockup 30); touch one to change its time. */
export function RemindersCard({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const reminders = useLocalQuery(useCallback(() => readReminders(localDb, userId), [userId]));
  const [permission, setPermission] = useState<ReminderPermission | null>(null);

  // Read again when the app comes back: it may have been changed in the settings.
  useEffect(() => {
    const read = () => {
      reminderPermission().then(setPermission).catch(report);
    };
    read();
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') read();
    });
    return () => {
      appState.remove();
    };
  }, []);

  async function allow() {
    try {
      setPermission(await requestReminderPermission());
      // The reminders are planned at each local change: now that they can be.
      notifyLocalChange();
    } catch (error) {
      report(error);
    }
  }

  if (!reminders) return null;
  const wanted = REMINDER_KINDS.some((kind) => reminders[kind].enabled);
  const off = permission === 'denied' || permission === 'undetermined';

  return (
    <Card style={styles.card}>
      {wanted && off ? (
        <InfoBanner icon={BellOff} tone="warning">
          <Text variant="label" weight={500} color="warning">
            {t('reminders.offText')}
          </Text>
          <LinkButton
            label={t(permission === 'denied' ? 'reminders.openSettings' : 'reminders.allow')}
            onPress={() => {
              if (permission === 'denied') void Linking.openSettings();
              else void allow();
            }}
          />
        </InfoBanner>
      ) : null}
      {REMINDER_KINDS.map((kind, index) => (
        <View key={kind} style={index > 0 && styles.separator}>
          <SwitchRow
            title={t(`reminders.${kind}.title`)}
            subtitle={t(`reminders.${kind}.subtitle`, { time: formatClock(reminders[kind].time) })}
            value={reminders[kind].enabled}
            onValueChange={(enabled) => {
              try {
                setReminder(localDb, userId, kind, { enabled });
              } catch (error) {
                report(error);
                return;
              }
              if (enabled && permission === 'undetermined') void allow();
            }}
            pressHint={t('reminders.editHint')}
            onPress={() => {
              router.push({ pathname: '/reminder/[kind]', params: { kind } });
            }}
          />
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space[12] },
  separator: {
    paddingTop: space[12],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
