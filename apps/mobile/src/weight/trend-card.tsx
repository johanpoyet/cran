import {
  currentTrend,
  formatKg,
  formatMonthYear,
  formatShortDay,
  formatSigned,
  localDateKey,
  rateStatus,
  trendSeries,
  weeklyGoalKg,
  weeklyRateKg,
} from '@cran/shared';
import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { localDb, useLocalQuery } from '../db';
import { space } from '../theme/tokens';
import { Badge, HeroCard, Segmented, Text, TrendChart } from '../ui';
import { dayDate, dayLabel } from './labels';
import { PERIOD_DAYS, PERIODS, readPeriod, savePeriod } from './period';
import { recentWeighIns } from './recent';
import { readWeekTarget } from './target';
import type { WeighIn } from './weigh-ins';

export interface WeightCardProps {
  userId: string;
  /** Latest first. */
  weighIns: readonly WeighIn[];
  now: Date;
}

/** Trend weight, real rate against the goal and curve of the chosen period; nothing before the first weigh-in. */
export function TrendCard({ userId, weighIns, now }: WeightCardProps) {
  const { t } = useTranslation();
  const today = localDateKey(now);
  const week = useLocalQuery(
    useCallback(() => readWeekTarget(localDb, userId, today), [userId, today]),
  );
  const goal = week?.goalRateKgMonth;
  const period = useLocalQuery(useCallback(() => readPeriod(localDb), []));
  const recent = useMemo(() => recentWeighIns(weighIns, today), [weighIns, today]);
  const trend = useMemo(() => currentTrend(recent, today), [recent, today]);
  const rate = useMemo(() => weeklyRateKg(recent, today), [recent, today]);
  const series = useMemo(
    () => trendSeries(recent, today, PERIOD_DAYS[period]),
    [recent, today, period],
  );
  if (!trend) return null;

  const averages = series.flatMap(({ trendKg }) => trendKg ?? []);
  const from = averages[0];
  const to = averages.at(-1);
  // A single day would be a lonely dot in an empty card.
  const drawn = series.filter(({ weightKg }) => weightKg !== null).length > 1;
  // A day and a month would read the same at both ends of a year.
  const formatEnd = series.length > 300 ? formatMonthYear : formatShortDay;
  const periodLabel = t(`weight.trend.period.${period}`);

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
              {trend.basis === 'last'
                ? t('weight.trend.last', { day: dayLabel(t, trend.date, now) })
                : t(trend.basis === 'week' ? 'weight.trend.title' : 'weight.trend.line')}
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
      </View>
      <Segmented
        tone="onAccent"
        options={PERIODS.map((value) => ({ value, label: t(`weight.trend.period.${value}`) }))}
        value={period}
        onChange={(value) => {
          savePeriod(localDb, value);
        }}
      />
      {drawn ? (
        <View style={styles.curve}>
          <TrendChart
            raw={series.map(({ weightKg }) => weightKg)}
            trend={series.map(({ trendKg }) => trendKg)}
            accessibilityLabel={
              from !== undefined && to !== undefined
                ? t('weight.trend.chartLabel', {
                    period: periodLabel,
                    from: formatKg(from),
                    to: formatKg(to),
                  })
                : t('weight.trend.chartLabelRaw', { period: periodLabel })
            }
          />
          <View style={styles.legend}>
            <Text variant="caption" color="onAccent">
              {formatEnd(dayDate(series[0]?.date ?? today))}
            </Text>
            <Text variant="caption" color="onAccent" align="center" style={styles.legendText}>
              {t('weight.trend.legend')}
            </Text>
            <Text variant="caption" color="onAccent">
              {formatEnd(dayDate(today))}
            </Text>
          </View>
        </View>
      ) : (
        <Text variant="label" color="onAccent">
          {t('weight.trend.curveMissing')}
        </Text>
      )}
    </HeroCard>
  );
}

const styles = StyleSheet.create({
  card: { padding: space[20], gap: space[20] },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: space[12] },
  reading: { flex: 1 },
  curve: { gap: space[16] },
  legend: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  legendText: { flex: 1 },
});
