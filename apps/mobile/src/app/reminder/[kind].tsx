import { formatClock, parseTime, REMINDER_KINDS } from '@cran/shared';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet } from 'react-native';

import { useSessionUserId } from '../../auth';
import { localDb, useLocalQuery } from '../../db';
import { Sentry } from '../../lib/sentry';
import { readReminders, setReminder } from '../../profile';
import { space } from '../../theme/tokens';
import { PrimaryButton, SheetHeader, Text, TextField } from '../../ui';

// Time of a reminder (no mockup), opened from "Objectifs". Saving it does not turn it on or off.
export default function ReminderSheet() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ kind: string }>();
  const kind = REMINDER_KINDS.find((known) => known === params.kind) ?? 'meal';
  const userId = useSessionUserId() ?? '';
  const reminders = useLocalQuery(useCallback(() => readReminders(localDb, userId), [userId]));
  const [initial] = useState(() => (reminders ? formatClock(reminders[kind].time) : ''));
  const [text, setText] = useState(initial);
  const [error, setError] = useState<'invalidTime' | 'error' | null>(null);

  function save() {
    const time = parseTime(text);
    if (!time) {
      setError('invalidTime');
      return;
    }
    const two = (value: number) => String(value).padStart(2, '0');
    try {
      setReminder(localDb, userId, kind, { time: `${two(time.hours)}:${two(time.minutes)}` });
    } catch (saveError) {
      Sentry.captureException(saveError);
      setError('error');
      return;
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.back();
  }

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <SheetHeader
        title={t(`reminders.${kind}.title`)}
        closeLabel={t('reminders.close')}
        onClose={() => {
          router.back();
        }}
      />
      <TextField
        label={t('reminders.time')}
        hint={t('reminders.timeHint')}
        value={text}
        onChangeText={(value) => {
          setText(value);
          setError(null);
        }}
        keyboardType="numbers-and-punctuation"
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus
        selectTextOnFocus
      />
      {error ? (
        <Text variant="label" weight={500} color="danger" align="center" accessibilityRole="alert">
          {t(`reminders.${error}`)}
        </Text>
      ) : null}
      <PrimaryButton
        label={t('reminders.save')}
        disabled={text.trim() === '' || text === initial}
        onPress={save}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: space.screen,
    paddingTop: space[24],
    paddingBottom: space.screen,
    gap: space[20],
  },
});
