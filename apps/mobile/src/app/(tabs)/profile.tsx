import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';

import { signOut, useSessionUserId } from '../../auth';
import { countPhotos } from '../../body';
import { localDb } from '../../db';
import { MacrosCard, RateCard, TrainingCard, useGoals } from '../../goals';
import { RemindersCard } from '../../reminders';
import { pendingCount, requestSync } from '../../sync';
import { Card, ListRow, PrimaryButton, Screen } from '../../ui';

// "Objectifs" (mockup 30): rate, macros, training days (S8-3), reminders (S8-1) and recipes.
export default function ProfileScreen() {
  const { t } = useTranslation();
  const userId = useSessionUserId() ?? '';
  const goals = useGoals(userId);
  const [signingOut, setSigningOut] = useState(false);
  return (
    <Screen title={t('profile.title')}>
      {goals ? (
        <>
          <RateCard userId={userId} goals={goals} />
          <MacrosCard goals={goals} />
          <TrainingCard userId={userId} goals={goals} />
        </>
      ) : null}
      <RemindersCard userId={userId} />
      <Card>
        <ListRow
          title={t('profile.recipes')}
          onPress={() => {
            router.push('/recipes');
          }}
        />
      </Card>
      {/* Moves to the account settings screen (spec: settings/account) once it is designed. */}
      <PrimaryButton
        variant="outline"
        label={t('auth.signOut')}
        loading={signingOut}
        onPress={() => {
          void (async () => {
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
                .filter((line) => line !== null)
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
          })();
        }}
      />
    </Screen>
  );
}
