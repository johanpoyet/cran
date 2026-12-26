import { Pressable, StyleSheet, View } from 'react-native';

import { colors, type ColorToken, radius, space, touch } from '../theme/tokens';
import { Text } from './text';

export interface CalendarDay {
  key: string;
  /** "26" */
  label: string;
  color: ColorToken;
  /** Null: no colour (day to come). */
  background: ColorToken | null;
  accessibilityLabel: string;
  onPress?: (() => void) | undefined;
}

export interface MonthCalendarProps {
  /** One letter per column, Monday first. */
  letters: readonly string[];
  /** Empty cells before the 1st: 0 when it is a Monday. */
  offset: number;
  days: readonly CalendarDay[];
}

// Month as a grid of weeks, one coloured cell a day.
export function MonthCalendar({ letters, offset, days }: MonthCalendarProps) {
  return (
    <View style={styles.grid}>
      {letters.map((letter, index) => (
        <View
          key={`letter-${String(index)}`}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.slot}
        >
          <Text variant="caption" weight={600} color="textMuted" align="center">
            {letter}
          </Text>
        </View>
      ))}
      {Array.from({ length: offset }, (_, index) => (
        <View key={`blank-${String(index)}`} style={styles.slot} />
      ))}
      {days.map(({ key, label, color, background, accessibilityLabel, onPress }) => (
        <Pressable
          key={key}
          accessible
          accessibilityRole={onPress ? 'button' : 'text'}
          accessibilityLabel={accessibilityLabel}
          disabled={!onPress}
          onPress={onPress}
          style={({ pressed }) => [styles.slot, pressed && styles.pressed]}
        >
          <View style={[styles.cell, background && { backgroundColor: colors[background] }]}>
            <Text variant="label" weight={background ? 700 : 500} color={color}>
              {label}
            </Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space[4] },
  slot: { width: `${100 / 7}%`, paddingHorizontal: space[4] / 2 },
  pressed: { opacity: 0.7 },
  cell: {
    height: touch.minSize,
    borderRadius: radius.icon,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
