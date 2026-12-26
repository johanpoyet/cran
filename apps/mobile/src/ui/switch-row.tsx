import { Pressable, StyleSheet, Switch, View } from 'react-native';

import { colors, space, touch } from '../theme/tokens';
import { Text } from './text';

export interface SwitchRowProps {
  title: string;
  subtitle?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  /** Touching the texts opens a setting (time of a reminder): the subtitle turns blue. */
  onPress?: () => void;
  pressHint?: string;
}

// Setting with a title, an explanation and an on/off switch ("Bonus jour de séance").
export function SwitchRow({
  title,
  subtitle,
  value,
  onValueChange,
  onPress,
  pressHint,
}: SwitchRowProps) {
  const texts = (
    <>
      <Text variant="body" weight={700}>
        {title}
      </Text>
      {subtitle ? (
        <Text variant="label" weight={500} color={onPress ? 'accent' : 'textMuted'}>
          {subtitle}
        </Text>
      ) : null}
    </>
  );
  return (
    <View style={styles.row}>
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
          {...(pressHint ? { accessibilityHint: pressHint } : {})}
          onPress={onPress}
          style={({ pressed }) => [styles.texts, styles.button, pressed && styles.pressed]}
        >
          {texts}
        </Pressable>
      ) : (
        <View style={styles.texts}>{texts}</View>
      )}
      <Switch
        accessibilityLabel={title}
        {...(subtitle ? { accessibilityHint: subtitle } : {})}
        value={value}
        onValueChange={onValueChange}
        trackColor={{ true: colors.accent, false: colors.track }}
        thumbColor={colors.surface}
        ios_backgroundColor={colors.track}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: touch.minSize, flexDirection: 'row', alignItems: 'center', gap: space[12] },
  texts: { flex: 1, gap: space[4] / 2 },
  button: { minHeight: touch.minSize, justifyContent: 'center' },
  pressed: { opacity: 0.7 },
});
