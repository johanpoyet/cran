import {
  formatDayLabel,
  formatInteger,
  formatKcal,
  formatTime,
  isDateKey,
  localDateKey,
} from '@cran/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { X } from 'lucide-react-native';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useSessionUserId } from '../../auth';
import { localDb, useLocalQuery } from '../../db';
import { EMPTY_MEAL, MEAL_COLORS, readToday } from '../../journal';
import { colors, radius, space, touch } from '../../theme/tokens';
import { MealRow, Text } from '../../ui';
import { dayDate } from '../../weight';

// A day of the journal (no mockup): its four meals, each opening its entries to change them.
export default function DaySheet() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ date: string }>();
  const userId = useSessionUserId() ?? '';
  const date = isDateKey(params.date) ? params.date : localDateKey(new Date());
  const { eaten, meals, target } = useLocalQuery(
    useCallback(() => readToday(localDb, userId, dayDate(date)), [userId, date]),
  );
  const kcal = formatInteger(Math.round(eaten.kcal));

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <View style={styles.titles}>
          <Text variant="title" accessibilityRole="header">
            {formatDayLabel(dayDate(date))}
          </Text>
          <Text variant="body" color="textMuted">
            {target
              ? t('journal.dayTotal', { kcal, goal: formatKcal(target.kcal) })
              : formatKcal(Math.round(eaten.kcal))}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('meal.close')}
          onPress={() => {
            router.back();
          }}
          style={styles.close}
        >
          <X size={22} color={colors.text} />
        </Pressable>
      </View>
      <View style={styles.meals}>
        {meals.map(({ mealType, count, kcal: mealKcal, firstLoggedAt }) => {
          const title = t(`meals.${mealType}`);
          const value = formatKcal(Math.round(mealKcal));
          const subtitle = firstLoggedAt
            ? t('today.mealSummary', { count, time: formatTime(firstLoggedAt) })
            : t('journal.nothing');
          return (
            <MealRow
              key={mealType}
              letter={t(`mealLetters.${mealType}`)}
              title={title}
              subtitle={subtitle}
              {...(count > 0 ? MEAL_COLORS[mealType] : EMPTY_MEAL)}
              {...(count > 0
                ? {
                    value,
                    accessibilityLabel: t('today.mealLabel', {
                      meal: title,
                      summary: subtitle,
                      kcal: value,
                    }),
                    accessibilityHint: t('today.mealOpenHint'),
                    onPress: () => {
                      router.push({ pathname: '/meal/[type]', params: { type: mealType, date } });
                    },
                  }
                : { accessibilityLabel: `${title}, ${subtitle}` })}
            />
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: space.screen,
    paddingTop: space[24],
    paddingBottom: space.screen,
    gap: space[16],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: space[12],
  },
  titles: { flex: 1, gap: space[4] },
  close: {
    width: touch.minSize + space[8],
    height: touch.minSize + space[8],
    borderRadius: radius.pill,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meals: { gap: space[12] },
});
