import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';

import { colors, dayBars, radius, space } from '../theme/tokens';
import { Text } from './text';

export interface DayBar {
  key: string;
  /** "L" */
  letter: string;
  value: number;
  /** Height of the dashes, null without a target. */
  goal: number | null;
  /** Full colour: the day is in the target. */
  strong: boolean;
  accessibilityLabel: string;
  onPress?: (() => void) | undefined;
}

/** Room above the highest bar or target. */
const HEADROOM = 1.08;

// Calories of the seven days of a week, each against the dashes of its own target.
export function DayBars({ bars }: { bars: readonly DayBar[] }) {
  const highest = Math.max(1, ...bars.map(({ value, goal }) => Math.max(value, goal ?? 0)));
  const height = (value: number) => (value / (highest * HEADROOM)) * dayBars.height;
  return (
    <View style={styles.row}>
      {bars.map(({ key, letter, value, goal, strong, accessibilityLabel, onPress }) => (
        <Pressable
          key={key}
          accessible
          accessibilityRole={onPress ? 'button' : 'text'}
          accessibilityLabel={accessibilityLabel}
          disabled={!onPress}
          onPress={onPress}
          style={({ pressed }) => [styles.day, pressed && styles.pressed]}
        >
          <View style={styles.area}>
            <View
              testID="day-bar"
              style={[
                styles.bar,
                {
                  height: height(value),
                  backgroundColor: strong ? colors.accent : colors.accentMuted,
                },
              ]}
            />
            {goal === null ? null : (
              <Svg
                testID="day-goal"
                width="100%"
                height={2}
                style={[styles.goal, { bottom: height(goal) - 1 }]}
              >
                <Line
                  x1="0"
                  y1="1"
                  x2="100%"
                  y2="1"
                  stroke={colors.textMuted}
                  strokeWidth={1.5}
                  strokeDasharray="6 4"
                />
              </Svg>
            )}
          </View>
          <Text variant="caption" weight={600} color="textMuted" align="center">
            {letter}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  // The columns touch each other: the widest touch target, and one line of dashes.
  day: { flex: 1, gap: space[8] },
  pressed: { opacity: 0.7 },
  area: { height: dayBars.height, justifyContent: 'flex-end', paddingHorizontal: space[4] },
  bar: { borderRadius: radius.icon },
  goal: { position: 'absolute', left: 0, right: 0 },
});
