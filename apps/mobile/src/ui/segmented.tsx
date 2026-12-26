import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radius, space, touch } from '../theme/tokens';
import { Text } from './text';

export interface SegmentedProps<T extends string> {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /**
   * "onAccent": on the accent hero card. "dark": white track next to a screen title.
   * "darkOnCard": the same on a grey track, next to the title of a white card.
   */
  tone?: 'default' | 'onAccent' | 'dark' | 'darkOnCard';
}

// Two or three exclusive tabs on a grey track ("Récents" / "Favoris").
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  tone = 'default',
}: SegmentedProps<T>) {
  const { track, segment, selectedSegment, selectedColor, color } = TONES[tone];
  return (
    <View accessibilityRole="tablist" style={[styles.track, track]}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => {
              onChange(option.value);
            }}
            style={[styles.segment, segment, selected && selectedSegment]}
          >
            <Text
              variant="label"
              weight={selected ? 700 : 600}
              color={selected ? selectedColor : color}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    padding: space[4],
    borderRadius: radius.pill,
    backgroundColor: colors.bg,
  },
  onAccent: { backgroundColor: colors.onAccentSoft },
  surface: { backgroundColor: colors.surface },
  segment: {
    flex: 1,
    minHeight: touch.minSize - space[8],
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /** As wide as its text: the track does not fill the row. */
  hugging: { flex: 0, paddingHorizontal: space[14] },
  selected: { backgroundColor: colors.surface },
  selectedDark: { backgroundColor: colors.text },
});

const TONES = {
  default: {
    track: null,
    segment: null,
    selectedSegment: styles.selected,
    selectedColor: 'text',
    color: 'textMuted',
  },
  onAccent: {
    track: styles.onAccent,
    segment: null,
    selectedSegment: styles.selected,
    selectedColor: 'text',
    color: 'onAccent',
  },
  dark: {
    track: styles.surface,
    segment: styles.hugging,
    selectedSegment: styles.selectedDark,
    selectedColor: 'onAccent',
    color: 'textMuted',
  },
  darkOnCard: {
    track: null,
    segment: styles.hugging,
    selectedSegment: styles.selectedDark,
    selectedColor: 'onAccent',
    color: 'textMuted',
  },
} as const;
