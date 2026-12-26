import { formatGrams, formatGramsPerKg, formatKg, macroShares } from '@cran/shared';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, type ColorToken, radius, space, touch } from '../theme/tokens';
import { Card, LinkButton, Overline, StackedBar, Text } from '../ui';
import type { Goals } from './goals';

/** "Macros": grams of each macro and where they come from (mockup 30); touch to change them. */
export function MacrosCard({ goals }: { goals: Goals }) {
  const { t } = useTranslation();
  const { current, next, settings, baseKg } = goals;
  const target = next ?? current;
  const shares = macroShares(target);
  const sharesText = t('goals.macros.shares', {
    protein: shares.proteinG,
    carbs: shares.carbsG,
    fat: shares.fatG,
  });
  const edit = () => {
    router.push('/goals/macros');
  };

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <View style={styles.title}>
          <Overline>{t('goals.macros.title')}</Overline>
        </View>
        {baseKg === null ? null : (
          <Text variant="label" weight={500} color="textMuted">
            {t('goals.macros.base', { weight: formatKg(baseKg) })}
          </Text>
        )}
      </View>
      <MacroRow
        color="protein"
        name={t('goals.macros.protein')}
        detail={formatGramsPerKg(settings.proteinGPerKg)}
        grams={target.proteinG}
        onPress={edit}
      />
      <MacroRow
        color="fat"
        name={t('goals.macros.fat')}
        detail={formatGramsPerKg(settings.fatGPerKg)}
        grams={target.fatG}
        onPress={edit}
      />
      <MacroRow
        color="carbs"
        name={t('goals.macros.carbs')}
        detail={t('goals.macros.rest')}
        grams={target.carbsG}
      />
      <StackedBar
        accessibilityLabel={sharesText}
        parts={[
          { color: 'protein', share: shares.proteinG },
          { color: 'carbs', share: shares.carbsG },
          { color: 'fat', share: shares.fatG },
        ]}
      />
      <Text variant="label" weight={500} color="textMuted">
        {sharesText}
      </Text>
      {next ? (
        <Text variant="label" weight={500} color="accent" accessibilityLiveRegion="polite">
          {t('goals.macros.fromMonday', {
            protein: formatGrams(current.proteinG),
            fat: formatGrams(current.fatG),
            carbs: formatGrams(current.carbsG),
          })}
        </Text>
      ) : null}
      <LinkButton label={t('goals.macros.edit')} onPress={edit} />
    </Card>
  );
}

function MacroRow({
  color,
  name,
  detail,
  grams,
  onPress,
}: {
  color: ColorToken;
  name: string;
  detail: string;
  grams: number;
  onPress?: () => void;
}) {
  const { t } = useTranslation();
  const content = (
    <>
      <View style={[styles.dot, { backgroundColor: colors[color] }]} />
      <View style={styles.title}>
        <Text variant="body" weight={700}>
          {name}
        </Text>
        <Text variant="label" weight={500} color={onPress ? 'accent' : 'textMuted'}>
          {detail}
        </Text>
      </View>
      <Text variant="lead" weight={800}>
        {formatGrams(grams)}
      </Text>
    </>
  );
  const label = `${name}, ${detail} : ${formatGrams(grams)}`;
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={t('goals.macros.edit')}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  ) : (
    <View accessible accessibilityLabel={label} style={styles.row}>
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space[12] },
  header: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
  title: { flex: 1 },
  row: {
    minHeight: touch.minSize,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[12],
  },
  pressed: { opacity: 0.7 },
  dot: { width: space[12], height: space[12], borderRadius: radius.pill },
});
