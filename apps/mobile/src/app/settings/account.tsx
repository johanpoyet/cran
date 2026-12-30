import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ExportRow } from '../../account';
import { signOut, useSessionUser } from '../../auth';
import { countPhotos } from '../../body';
import { localDb } from '../../db';
import { pendingCount, requestSync } from '../../sync';
import { colors, space } from '../../theme/tokens';
import { Card, LinkButton, Overline, PrimaryButton, StepHeader, Text } from '../../ui';

// Account (spec: settings/account, no mockup): email, export, sign-out and deletion.
export default function AccountScreen() {
  const { t } = useTranslation();
  const user = useSessionUser();
  const [signingOut, setSigningOut] = useState(false);

  async function confirmSignOut() {
    setSigningOut(true);
    // Last chance to send the changes of the phone: signing out deletes them.
    await requestSync();
    const pending = pendingCount(localDb);
    const photos = countPhotos(localDb);
    if (pending === 0 && photos === 0) {
      await signOut();
      return;
    }
    setSigningOut(false);
    Alert.alert(
      t(pending > 0 ? 'auth.signOutPendingTitle' : 'auth.signOutPhotosTitle'),
      [
        pending > 0 ? t('auth.signOutPending', { count: pending }) : null,
        photos > 0 ? t('auth.signOutPhotos', { count: photos }) : null,
      ]
        .filter(Boolean)
        .join('\n\n'),
      [
        { text: t('auth.signOutCancel'), style: 'cancel' },
        {
          text: t('auth.signOutAnyway'),
          style: 'destructive',
          onPress: () => {
            setSigningOut(true);
            void signOut();
          },
        },
      ],
    );
  }

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <StepHeader
          title={t('account.title')}
          backLabel={t('account.back')}
          onBack={() => {
            router.back();
          }}
        />
        <Card style={styles.email}>
          <Overline>{t('account.email')}</Overline>
          <Text variant="body" weight={700} selectable>
            {user?.email ?? ''}
          </Text>
        </Card>
        <Card>
          <ExportRow />
          <Text variant="label" weight={500} color="textMuted">
            {t('account.exportHint')}
          </Text>
        </Card>
        <PrimaryButton
          variant="outline"
          label={t('auth.signOut')}
          loading={signingOut}
          onPress={() => void confirmSignOut()}
        />
        <LinkButton
          tone="danger"
          label={t('account.delete')}
          disabled={signingOut}
          onPress={() => {
            router.push('/settings/delete-account');
          }}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: {
    paddingHorizontal: space.screen,
    paddingTop: space[16],
    paddingBottom: space.screen * 2,
    gap: space[16],
  },
  email: { gap: space[8] },
});
