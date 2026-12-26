import {
  formatGrams,
  formatGramsPerKg,
  formatKcal,
  PROFILE_LIMITS,
  targetFromSettings,
} from '@cran/shared';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useSessionUserId } from '../../auth';
import { localDb } from '../../db';
import { type Goals, setMacros, useGoals } from '../../goals';
import { Sentry } from '../../lib/sentry';
import { space } from '../../theme/tokens';
import { EmptyState, Overline, PrimaryButton, SheetHeader, Stepper, Text } from '../../ui';

const STEP = { protein: 0.1, fat: 0.05 };
/** 2.2 + 0.1 is 2.3000000000000003. */
const round = (value: number) => Math.round(value * 100) / 100;

// Protein and fat per kilo (no mockup), with the grams they give. Used from next Monday.
export default function MacrosSheet() {
  const { t } = useTranslation();
  const userId = useSessionUserId() ?? '';
  const goals = useGoals(userId);
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <SheetHeader
        title={t('goals.macros.sheetTitle')}
        closeLabel={t('goals.close')}
        onClose={() => {
          router.back();
        }}
      />
      {goals ? (
        <MacrosForm userId={userId} goals={goals} />
      ) : (
        <EmptyState message={t('goals.missing')} />
      )}
    </ScrollView>
  );
}

function MacrosForm({ userId, goals }: { userId: string; goals: Goals }) {
  const { t } = useTranslation();
  const { settings, current, weightKg } = goals;
  const [proteinGPerKg, setProtein] = useState(settings.proteinGPerKg);
  const [fatGPerKg, setFat] = useState(settings.fatGPerKg);
  const [failed, setFailed] = useState(false);
  const target = targetFromSettings(current, weightKg, { ...settings, proteinGPerKg, fatGPerKg });
  // `targetFromSettings` cuts what does not fit: no carbs left means too much of the others.
  const tooMuch = target.carbsG < 1;
  const unchanged = proteinGPerKg === settings.proteinGPerKg && fatGPerKg === settings.fatGPerKg;

  function save() {
    try {
      setMacros(localDb, userId, { proteinGPerKg, fatGPerKg });
    } catch (error) {
      Sentry.captureException(error);
      setFailed(true);
      return;
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.back();
  }

  const perDay = (grams: number) => t('goals.macros.perDay', { grams: formatGrams(grams) });
  return (
    <>
      <View style={styles.section}>
        <Overline>{t('goals.macros.protein')}</Overline>
        <Stepper
          value={proteinGPerKg}
          {...PROFILE_LIMITS.proteinGPerKg}
          step={STEP.protein}
          format={formatGramsPerKg}
          valueVariant="lead"
          label={t('goals.macros.protein')}
          decrementLabel={t('goals.macros.lessProtein')}
          incrementLabel={t('goals.macros.moreProtein')}
          caption={perDay(target.proteinG)}
          onChange={(value) => {
            setProtein(round(value));
          }}
        />
      </View>
      <View style={styles.section}>
        <Overline>{t('goals.macros.fat')}</Overline>
        <Stepper
          value={fatGPerKg}
          {...PROFILE_LIMITS.fatGPerKg}
          step={STEP.fat}
          format={formatGramsPerKg}
          valueVariant="lead"
          label={t('goals.macros.fat')}
          decrementLabel={t('goals.macros.lessFat')}
          incrementLabel={t('goals.macros.moreFat')}
          caption={perDay(target.fatG)}
          onChange={(value) => {
            setFat(round(value));
          }}
        />
      </View>
      <Text color="textMuted" align="center" accessibilityLiveRegion="polite">
        {t(tooMuch ? 'goals.macros.tooMuch' : 'goals.macros.carbsLeft', {
          target: formatKcal(target.targetKcal),
          carbs: formatGrams(target.carbsG),
        })}
      </Text>
      {failed ? (
        <Text variant="label" weight={500} color="danger" align="center" accessibilityRole="alert">
          {t('goals.error')}
        </Text>
      ) : null}
      <PrimaryButton label={t('goals.save')} disabled={unchanged || tooMuch} onPress={save} />
      <Text variant="label" weight={500} color="textMuted" align="center">
        {t('goals.macros.when')}
      </Text>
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
  section: { gap: space[12] },
});
