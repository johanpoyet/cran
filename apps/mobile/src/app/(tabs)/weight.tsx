import { formatKg, formatTime } from '@cran/shared';
import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useSessionUserId } from '../../auth';
import { lastMeasuredLabel, readMeasurements } from '../../body';
import { localDb, useLocalQuery } from '../../db';
import { HealthCard } from '../../health';
import { space } from '../../theme/tokens';
import { Card, Chip, EmptyState, LinkButton, ListRow, Screen, Text } from '../../ui';
import { AdaptiveCard, dayLabel, readWeighIns, TrendCard } from '../../weight';

const PAGE = 30;

// "Poids" (mockup 21): the trend and the adaptive target (S7-4), the measurements and photos (S7-7),
// the import from Apple Health until it is on (S7-2), and the list of weigh-ins, touch one to change
// it (S7-1).
export default function WeightScreen() {
  const { t } = useTranslation();
  const userId = useSessionUserId() ?? '';
  const weighIns = useLocalQuery(useCallback(() => readWeighIns(localDb, userId), [userId]));
  const lastMeasured = useLocalQuery(
    useCallback(() => readMeasurements(localDb, userId)[0]?.date, [userId]),
  );
  const [shown, setShown] = useState(PAGE);
  const now = new Date();

  return (
    <Screen
      title={t('weight.title')}
      accessory={
        <Chip
          label={t('weight.add')}
          accessibilityLabel={t('weight.addLabel')}
          icon={Plus}
          variant="dark"
          onPress={() => {
            router.push('/weigh-in');
          }}
        />
      }
    >
      <TrendCard userId={userId} weighIns={weighIns} now={now} />
      <AdaptiveCard userId={userId} weighIns={weighIns} now={now} />
      <Card style={styles.body}>
        <ListRow
          title={t('body.title')}
          subtitle={lastMeasuredLabel(t, lastMeasured, now)}
          onPress={() => {
            router.push('/weight/body');
          }}
        />
      </Card>
      <HealthCard userId={userId} />
      {weighIns.length === 0 ? (
        <EmptyState message={t('weight.empty')} />
      ) : (
        <View>
          <Text variant="label" color="textMuted" accessibilityRole="header">
            {t('weight.list')}
          </Text>
          {weighIns.slice(0, shown).map((weighIn, index) => (
            <ListRow
              key={weighIn.id}
              title={t('weight.moment', {
                day: dayLabel(t, weighIn.date, now),
                time: formatTime(weighIn.measuredAt),
              })}
              value={formatKg(weighIn.weightKg)}
              accessibilityHint={t('weight.editHint')}
              separator={index > 0}
              onPress={() => {
                router.push({ pathname: '/weigh-in', params: { id: weighIn.id } });
              }}
            />
          ))}
          {weighIns.length > shown ? (
            <LinkButton
              label={t('weight.more')}
              onPress={() => {
                setShown(shown + PAGE);
              }}
            />
          ) : null}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { paddingVertical: space[4] },
});
