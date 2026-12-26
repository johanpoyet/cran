import { Pressable, StyleSheet } from 'react-native';

import { colors, control, radius, space } from '../theme/tokens';
import { Text } from './text';

export interface ChoiceTileProps {
  title: string;
  caption: string;
  selected: boolean;
  onPress: () => void;
}

// One of a few side-by-side choices with a caption, blue once chosen ("+1 kg / par mois").
export function ChoiceTile({ title, caption, selected, onPress }: ChoiceTileProps) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={`${title} ${caption}`}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={[styles.tile, selected && styles.selected]}
    >
      <Text variant="body" weight={700} align="center" color={selected ? 'onAccent' : 'text'}>
        {title}
      </Text>
      <Text variant="caption" align="center" color={selected ? 'onAccent' : 'textMuted'}>
        {caption}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    minHeight: control.height,
    paddingVertical: space[8],
    borderRadius: radius.tile,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: { borderColor: colors.accent, backgroundColor: colors.accent },
});
