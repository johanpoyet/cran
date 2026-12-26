import {
  formatKg,
  formatShortDay,
  formatSigned,
  localDateKey,
  rateStatus,
  trendOn,
  trendSeries,
  weeklyGoalKg,
  weeklyRateKg,
} from '@cran/shared';
import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { localDb, useLocalQuery } from '../db';
import { space } from '../theme/tokens';
import { Badge, HeroCard, Text, TrendChart } from '../ui';
import { dayDate, dayLabel } from './labels';
import { recentWeighIns } from './recent';
import { readWeekTarget } from './target';
import type { WeighIn } from './weigh-ins';

const CURVE_DAYS = 14;

export interface WeightCardProps {
  userId: string;
  /** Latest first. */
  weighIns: readonly WeighIn[];
  now: Date;
}

/** Trend weight, real rate against the goal and 14-day curve; nothing before the first weigh-in. */
export function TrendCard({ userId, weighIns, now }: WeightCardProps) {
  const { t } = useTranslation();
  const today = localDateKey(now);
  const week = useLocalQuery(
    useCallback(() => readWeekTarget(localDb, userId, today), [userId, today]),
  );
  const goal = week?.goalRateKgMonth;
  const { trend, rate, series } = useMemo(() => {
    const recent = recentWeighIns(weighIns, today);
    return {
      trend: trendOn(recent, today),
      rate: weeklyRateKg(recent, today),
      series: trendSeries(recent, today, CURVE_DAYS),
    };
  }, [weighIns, today]);
  if (!trend) return null;

  const averages = series.flatMap(({ trendKg }) => trendKg ?? []);
  const from = averages[0];
  const to = averages.at(-1);
  // A single day would be a lonely dot in an empty card.
  const drawn =
    series.filter(({ weightKg, trendKg }) => weightKg !== null || trendKg !== null).length > 1;

  let rateText = t('weight.trend.rateMissing');
  if (rate !== null) {
    rateText =
      goal === undefined
        ? t('weight.trend.rate', { rate: formatSigned(rate, 2) })
        : t('weight.trend.rateGoal', {
            rate: formatSigned(rate, 2),
            goal: formatSigned(weeklyGoalKg(goal), 2),
          });
  }

  return (
    <HeroCard style={styles.card}>
      <View>
        <View style={styles.header}>
          <View style={styles.reading}>
            <Text variant="label" weight={500} color="onAccent">
              {trend.averaged
                ? t('weight.trend.title')
                : t('weight.trend.last', { day: dayLabel(t, trend.date, now) })}
            </Text>
            <Text variant="display" color="onAccent">
              {formatKg(trend.weightKg)}
            </Text>
          </View>
          {rate !== null && goal !== undefined ? (
            <Badge label={t(`weight.trend.${rateStatus(rate, goal)}`)} />
          ) : null}
        </View>
        <Text variant="label" color="onAccent">
          {rateText}
        </Text>
        {drawn ? null : (
          <Text variant="label" color="onAccent" style={styles.missing}>
            {t('weight.trend.curveMissing')}
          </Text>
        )}
      </View>
      {drawn ? (
        <View style={styles.curve}>
          <TrendChart
            raw={series.map(({ weightKg }) => weightKg)}
            trend={series.map(({ trendKg }) => trendKg)}
            accessibilityLabel={
              from !== undefined && to !== undefined
                ? t('weight.trend.chartLabel', { from: formatKg(from), to: formatKg(to) })
                : t('weight.trend.chartLabelRaw')
            }
          />
          <View style={styles.legend}>
            <Text variant="caption" color="onAccent">
              {formatShortDay(dayDate(series[0]?.date ?? today))}
            </Text>
            <Text variant="caption" color="onAccent" align="center" style={styles.legendText}>
              {t('weight.trend.legend')}
            </Text>
            <Text variant="caption" color="onAccent">
              {formatShortDay(dayDate(today))}
            </Text>
          </View>
        </View>
      ) : null}
    </HeroCard>
  );
}

const styles = StyleSheet.create({
  card: { padding: space[20], gap: space[20] },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: space[12] },
  reading: { flex: 1 },
  missing: { marginTop: space[8] },
  curve: { gap: space[16] },
  legend: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  legendText: { flex: 1 },
});
