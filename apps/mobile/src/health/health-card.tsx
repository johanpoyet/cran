import { Heart } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, View } from 'react-native';

import { localDb, useLocalQuery } from '../db';
import { Sentry } from '../lib/sentry';
import { space } from '../theme/tokens';
import { Card, IconTile, PrimaryButton, Text } from '../ui';
import { healthAvailable } from './client';
import { enableHealthImport, healthImportEnabled, importHealthWeights } from './import';

/** "Apple Santé" card of the weight tab, until the import is on (no mockup). */
export function HealthCard({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const enabled = useLocalQuery(useCallback(() => healthImportEnabled(localDb), []));
  const [available] = useState(healthAvailable);
  const [loading, setLoading] = useState(false);

  async function connect() {
    setLoading(true);
    try {
      await enableHealthImport(localDb);
      const count = await importHealthWeights(localDb, userId);
      if (count > 0) Alert.alert(t('health.doneTitle'), t('health.done', { count }));
      else Alert.alert(t('health.noneTitle'), t('health.none'));
    } catch (error) {
      Sentry.captureException(error);
      Alert.alert(t('health.errorTitle'), t('health.error'));
    } finally {
      setLoading(false);
    }
  }

  // Stays while the first import runs, though the import is already on.
  if (!available || (enabled && !loading)) return null;
  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <IconTile icon={Heart} color="health" background="healthSoft" />
        <View style={styles.texts}>
          <Text variant="body" weight={700}>
            {t('health.title')}
          </Text>
          <Text variant="caption" color="textMuted">
            {t('health.text')}
          </Text>
        </View>
      </View>
      <PrimaryButton
        variant="outline"
        label={t('health.import')}
        loading={loading}
        onPress={() => void connect()}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space[16] },
  header: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
  texts: { flex: 1, gap: space[4] },
});
