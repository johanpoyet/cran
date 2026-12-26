import { formatKcal, formatMonth, formatSigned, localDateKey, monthGainKg } from '@cran/shared';
import { RotateCw } from 'lucide-react-native';
import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { localDb, useLocalQuery } from '../db';
import { colors, type ColorToken, radius, space } from '../theme/tokens';
import { Card, IconTile, ProgressBar, Text } from '../ui';
import { recentWeighIns } from './recent';
import { readWeekTarget } from './target';
import type { WeightCardProps } from './trend-card';

interface TileProps {
  label: string;
  value: string;
  note: string;
  noteColor: ColorToken;
}

function Tile({ label, value, note, noteColor }: TileProps) {
  return (
    <View accessible accessibilityLabel={`${label} : ${value}, ${note}`} style={styles.tile}>
      <Text variant="caption" color="textMuted">
        {label}
      </Text>
      <Text variant="heading" weight={800}>
        {value}
      </Text>
      <Text variant="caption" weight={noteColor === 'textMuted' ? 500 : 700} color={noteColor}>
        {note}
      </Text>
    </View>
  );
}

/** "Objectif adaptatif": maintenance, target of the week and gain of the month. */
export function AdaptiveCard({ userId, weighIns, now }: WeightCardProps) {
  const { t } = useTranslation();
  const today = localDateKey(now);
  const week = useLocalQuery(
    useCallback(() => readWeekTarget(localDb, userId, today), [userId, today]),
  );
  const gain = useMemo(
    () => monthGainKg(recentWeighIns(weighIns, today), today),
    [weighIns, today],
  );
  if (!week) return null;

  const { changeKcal, goalRateKgMonth } = week;
  let change = t('weight.adaptive.unchanged');
  if (changeKcal === null) change = t('weight.adaptive.first');
  else if (changeKcal !== 0) {
    change = t('weight.adaptive.changed', { change: formatSigned(changeKcal) });
  }
  const month = formatMonth(now);
  const progress =
    gain === null
      ? t('weight.adaptive.monthMissing')
      : t('weight.adaptive.month', {
          gain: formatSigned(gain, 1),
          goal: formatSigned(goalRateKgMonth, 1),
        });

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <IconTile icon={RotateCw} color="accent" background="accentSoft" />
        <Text variant="body" weight={700} accessibilityRole="header" style={styles.title}>
          {t('weight.adaptive.title')}
        </Text>
      </View>
      <View style={styles.tiles}>
        <Tile
          label={t('weight.adaptive.maintenance')}
          value={formatKcal(week.maintenanceKcal)}
          note={t(
            week.method === 'adaptive' ? 'weight.adaptive.measured' : 'weight.adaptive.formula',
          )}
          noteColor="textMuted"
        />
        <Tile
          label={t('weight.adaptive.target')}
          value={formatKcal(week.targetKcal)}
          note={change}
          noteColor={changeKcal === 0 ? 'success' : 'accent'}
        />
      </View>
      <View style={styles.month}>
        <View style={styles.monthTexts}>
          <Text variant="label">{month}</Text>
          <Text variant="label" weight={500} color="textMuted" align="right" style={styles.title}>
            {progress}
          </Text>
        </View>
        <ProgressBar
          value={(gain ?? 0) / goalRateKgMonth}
          height={8}
          accessibilityLabel={t('weight.adaptive.monthLabel', { month, progress })}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space[14] },
  header: { flexDirection: 'row', alignItems: 'center', gap: space[10] },
  title: { flex: 1 },
  tiles: { flexDirection: 'row', gap: space[10] },
  tile: {
    flex: 1,
    gap: space[4] / 2,
    padding: space[12],
    borderRadius: radius.tile,
    backgroundColor: colors.bg,
  },
  month: { gap: space[8] },
  monthTexts: { flexDirection: 'row', gap: space[8] },
});
