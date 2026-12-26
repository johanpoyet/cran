import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, control, radius, space, touch } from '../theme/tokens';
import { Text } from './text';

export interface PeriodNavProps {
  /** "20 – 26 octobre" */
  label: string;
  previousLabel: string;
  nextLabel: string;
  /** Left out at the ends of the history: the arrow is disabled. */
  onPrevious?: (() => void) | undefined;
  onNext?: (() => void) | undefined;
}

// Week or month shown, between two round arrows.
export function PeriodNav({ label, previousLabel, nextLabel, onPrevious, onNext }: PeriodNavProps) {
  const arrows = [
    { name: previousLabel, Icon: ChevronLeft, onPress: onPrevious },
    { name: nextLabel, Icon: ChevronRight, onPress: onNext },
  ].map(({ name, Icon, onPress }) => (
    <Pressable
      key={name}
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityState={{ disabled: !onPress }}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [
        styles.arrow,
        pressed && styles.pressed,
        !onPress && styles.disabled,
      ]}
    >
      <Icon color={colors.text} size={control.iconSize} />
    </Pressable>
  ));
  return (
    <View style={styles.row}>
      {arrows[0]}
      <Text
        variant="body"
        weight={700}
        align="center"
        accessibilityLiveRegion="polite"
        style={styles.label}
      >
        {label}
      </Text>
      {arrows[1]}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  label: { flex: 1 },
  arrow: {
    width: touch.minSize,
    height: touch.minSize,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.35 },
});
