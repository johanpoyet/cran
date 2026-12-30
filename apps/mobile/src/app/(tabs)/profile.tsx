import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ExportRow } from '../../account';
import { useSessionUser } from '../../auth';
import { MacrosCard, RateCard, TrainingCard, useGoals } from '../../goals';
import { RemindersCard } from '../../reminders';
import { AvatarButton, Card, ListRow, Screen } from '../../ui';

// "Objectifs" (mockup 30): rate, macros, training days (S8-3), reminders (S8-1), recipes and export;
// the round button opens the account (S8-4).
export default function ProfileScreen() {
  const { t } = useTranslation();
  const user = useSessionUser();
  const userId = user?.id ?? '';
  const goals = useGoals(userId);
  return (
    <Screen
      title={t('profile.title')}
      accessory={
        <AvatarButton
          name={user?.name.trim() ? user.name : (user?.email ?? '')}
          accessibilityLabel={t('account.open')}
          onPress={() => {
            router.push('/settings/account');
          }}
        />
      }
    >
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
        <ExportRow separator />
      </Card>
    </Screen>
  );
}
