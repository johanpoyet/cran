import { router } from 'expo-router';
import { TriangleAlert } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, ScrollView, StyleSheet } from 'react-native';

import { type AccountError, deleteAccount } from '../../account';
import { space } from '../../theme/tokens';
import { Checkbox, InfoBanner, PrimaryButton, SheetHeader, Text } from '../../ui';

// Deletion of the account (no mockup), confirmed twice: the box here, then an alert.
export default function DeleteAccountSheet() {
  const { t } = useTranslation();
  const [understood, setUnderstood] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<AccountError | null>(null);

  async function confirmed() {
    setDeleting(true);
    setError(null);
    // On success the session is over: the root layout goes back to the sign-in screen.
    const result = await deleteAccount();
    if (result.status === 'error') {
      setDeleting(false);
      setError(result.error);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <SheetHeader
        title={t('account.delete')}
        closeLabel={t('account.close')}
        onClose={() => {
          router.back();
        }}
      />
      <InfoBanner icon={TriangleAlert} tone="warning">
        <Text variant="body" color="warning">
          {t('account.deleteWarning')}
        </Text>
      </InfoBanner>
      <Text>{t('account.deleteDetails')}</Text>
      <Text color="textMuted">{t('account.deleteExport')}</Text>
      <Checkbox checked={understood} onChange={setUnderstood} label={t('account.deleteUnderstood')}>
        <Text>{t('account.deleteUnderstood')}</Text>
      </Checkbox>
      {error ? (
        <Text variant="label" weight={500} color="danger" align="center" accessibilityRole="alert">
          {`${t('account.deleteFailed')} ${t(`account.errors.${error}`)}`}
        </Text>
      ) : null}
      <PrimaryButton
        label={t('account.deleteAction')}
        disabled={!understood}
        loading={deleting}
        onPress={() => {
          Alert.alert(t('account.deleteTitle'), t('account.deleteMessage'), [
            { text: t('account.cancel'), style: 'cancel' },
            {
              text: t('account.deleteConfirm'),
              style: 'destructive',
              onPress: () => void confirmed(),
            },
          ]);
        }}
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
