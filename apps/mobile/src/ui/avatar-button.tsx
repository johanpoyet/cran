import { Pressable, StyleSheet } from 'react-native';

import { colors, radius, touch } from '../theme/tokens';
import { Text } from './text';

export interface AvatarButtonProps {
  /** Name or email the first letter is taken from. */
  name: string;
  accessibilityLabel: string;
  onPress: () => void;
}

// Round dark button with the first letter of the user, next to a screen title.
export function AvatarButton({ name, accessibilityLabel, onPress }: AvatarButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.avatar, pressed && styles.pressed]}
    >
      <Text variant="body" weight={700} color="onAccent">
        {name.trim().slice(0, 1).toLocaleUpperCase('fr-FR')}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  avatar: {
    width: touch.minSize,
    height: touch.minSize,
    borderRadius: radius.pill,
    backgroundColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7 },
});
