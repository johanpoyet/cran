import { formatInteger, PROFILE_DEFAULTS } from '@cran/shared';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet } from 'react-native';

import { localDb } from '../db';
import { Sentry } from '../lib/sentry';
import { space } from '../theme/tokens';
import { Card, DayPicker, SwitchRow, Text } from '../ui';
import { type Goals, setTraining } from './goals';

/** "Cibles jour d'entraînement": bonus and days (mockup 30), counted from today. */
export function TrainingCard({ userId, goals }: { userId: string; goals: Goals }) {
  const { t } = useTranslation();
  const { trainingBonusKcal, trainingDays } = goals;
  const on = trainingBonusKcal > 0;

  function save(change: Parameters<typeof setTraining>[2]) {
    try {
      setTraining(localDb, userId, change);
    } catch (error) {
      Sentry.captureException(error);
      Alert.alert(t('goals.error'));
    }
  }

  return (
    <Card style={styles.card}>
      <SwitchRow
        title={t('goals.training.title')}
        subtitle={
          on
            ? t('goals.training.bonus', { kcal: formatInteger(trainingBonusKcal) })
            : t('goals.training.off')
        }
        value={on}
        onValueChange={(enabled) => {
          save({ trainingBonusKcal: enabled ? PROFILE_DEFAULTS.trainingBonusKcal : 0 });
        }}
        {...(on
          ? {
              pressHint: t('goals.training.editHint'),
              onPress: () => {
                router.push('/goals/bonus');
              },
            }
          : {})}
      />
      <DayPicker
        mask={trainingDays}
        tone="dark"
        onChange={(days) => {
          save({ trainingDays: days });
        }}
        letters={t('onboarding.training.letters', { returnObjects: true })}
        names={t('onboarding.training.days', { returnObjects: true })}
      />
      {on && trainingDays === 0 ? (
        <Text variant="label" weight={500} color="textMuted">
          {t('goals.training.noDays')}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({ card: { gap: space[16] } });
