import {
  formatGrams,
  formatInteger,
  formatKcal,
  KCAL_PER_GRAM,
  PROFILE_LIMITS,
} from '@cran/shared';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet } from 'react-native';

import { useSessionUserId } from '../../auth';
import { localDb } from '../../db';
import { setTraining, useGoals } from '../../goals';
import { Sentry } from '../../lib/sentry';
import { space } from '../../theme/tokens';
import { EmptyState, PrimaryButton, SheetHeader, Stepper, Text } from '../../ui';

/** The smallest bonus is one step: the switch of "Objectifs" turns it off. */
const STEP_KCAL = 50;

// Calories added on training days (no mockup), counted from today.
export default function BonusSheet() {
  const { t } = useTranslation();
  const userId = useSessionUserId() ?? '';
  const goals = useGoals(userId);
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <SheetHeader
        title={t('goals.training.sheetTitle')}
        closeLabel={t('goals.close')}
        onClose={() => {
          router.back();
        }}
      />
      {goals ? (
        <BonusForm userId={userId} savedKcal={goals.trainingBonusKcal} />
      ) : (
        <EmptyState message={t('goals.missing')} />
      )}
    </ScrollView>
  );
}

function BonusForm({ userId, savedKcal }: { userId: string; savedKcal: number }) {
  const { t } = useTranslation();
  const [bonusKcal, setBonus] = useState(savedKcal);
  const [failed, setFailed] = useState(false);

  function save() {
    try {
      setTraining(localDb, userId, { trainingBonusKcal: bonusKcal });
    } catch (error) {
      Sentry.captureException(error);
      setFailed(true);
      return;
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.back();
  }

  return (
    <>
      <Stepper
        value={bonusKcal}
        min={STEP_KCAL}
        max={PROFILE_LIMITS.trainingBonusKcal.max}
        step={STEP_KCAL}
        format={(kcal) => `+${formatKcal(kcal)}`}
        valueVariant="lead"
        label={t('goals.training.sheetTitle')}
        decrementLabel={t('goals.training.less', { kcal: formatInteger(STEP_KCAL) })}
        incrementLabel={t('goals.training.more', { kcal: formatInteger(STEP_KCAL) })}
        caption={t('goals.training.carbs', {
          grams: formatGrams(Math.floor(bonusKcal / KCAL_PER_GRAM.carbs)),
        })}
        onChange={setBonus}
      />
      {failed ? (
        <Text variant="label" weight={500} color="danger" align="center" accessibilityRole="alert">
          {t('goals.error')}
        </Text>
      ) : null}
      <PrimaryButton label={t('goals.save')} disabled={bonusKcal === savedKcal} onPress={save} />
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: space.screen,
    paddingTop: space[24],
    paddingBottom: space.screen,
    gap: space[24],
  },
});
