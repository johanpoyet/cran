import {
  formatDecimal,
  formatKcal,
  formatSigned,
  GOAL_RATES_KG_PER_MONTH,
  type GoalRateKgPerMonth,
} from '@cran/shared';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, View } from 'react-native';

import { localDb } from '../db';
import { Sentry } from '../lib/sentry';
import { colors, space } from '../theme/tokens';
import { Card, ChoiceTile, Overline, Tag, Text } from '../ui';
import { type Goals, setGoalRate } from './goals';
import { ValueRow } from './value-row';

/** "Prise de masse · Rythme": the three rates and the daily target they give (mockup 30). */
export function RateCard({ userId, goals }: { userId: string; goals: Goals }) {
  const { t } = useTranslation();
  const { current, next, settings } = goals;
  const { maintenanceKcal, targetKcal } = next ?? current;

  function choose(rate: GoalRateKgPerMonth) {
    if (rate === settings.goalRateKgMonth) return;
    try {
      setGoalRate(localDb, userId, rate);
    } catch (error) {
      Sentry.captureException(error);
      Alert.alert(t('goals.error'));
    }
  }

  return (
    <Card style={styles.card}>
      <Overline>{t('goals.rate.title')}</Overline>
      <View accessibilityRole="radiogroup" style={styles.choices}>
        {GOAL_RATES_KG_PER_MONTH.map((rate) => (
          <ChoiceTile
            key={rate}
            title={t('goals.rate.option', { rate: formatDecimal(rate) })}
            caption={t('goals.rate.perMonth')}
            selected={rate === settings.goalRateKgMonth}
            onPress={() => {
              choose(rate);
            }}
          />
        ))}
      </View>
      <ValueRow label={t('goals.rate.maintenance')} value={formatKcal(maintenanceKcal)}>
        <Tag label={t('goals.rate.auto')} />
      </ValueRow>
      <ValueRow
        label={t('goals.rate.surplus')}
        value={t('goals.rate.kcal', { kcal: formatSigned(targetKcal - maintenanceKcal) })}
      />
      <View style={styles.total}>
        <ValueRow label={t('goals.rate.target')} value={formatKcal(targetKcal)} strong />
      </View>
      {targetKcal === current.targetKcal ? null : (
        <Text variant="label" weight={500} color="accent" accessibilityLiveRegion="polite">
          {t('goals.rate.fromMonday', { target: formatKcal(current.targetKcal) })}
        </Text>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space[12] },
  choices: { flexDirection: 'row', gap: space[8] },
  total: {
    paddingTop: space[12],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
