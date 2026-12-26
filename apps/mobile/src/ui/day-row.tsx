import { Pressable, StyleSheet, View } from 'react-native';

import { colors, type ColorToken, radius, space } from '../theme/tokens';
import { Text } from './text';

export interface DayRowProps {
  /** "Dimanche 26" */
  title: string;
  /** "2 690 kcal · P 132 g" */
  subtitle: string;
  status?: { label: string; color: ColorToken; background: ColorToken } | undefined;
  accessibilityHint: string;
  onPress: () => void;
}

// A day of the journal, with how it compares to its target.
export function DayRow({ title, subtitle, status, accessibilityHint, onPress }: DayRowProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, subtitle, status?.label].filter(Boolean).join(', ')}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.texts}>
        <Text variant="body" weight={700}>
          {title}
        </Text>
        <Text variant="caption" color="textMuted">
          {subtitle}
        </Text>
      </View>
      {status ? (
        <View style={[styles.status, { backgroundColor: colors[status.background] }]}>
          <Text variant="caption" weight={700} color={status.color}>
            {status.label}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[12],
    paddingHorizontal: space[14],
    paddingVertical: space[12],
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.85 },
  texts: { flex: 1, gap: space[4] / 2 },
  status: {
    paddingHorizontal: space[10],
    paddingVertical: space[4],
    borderRadius: radius.icon,
  },
});
