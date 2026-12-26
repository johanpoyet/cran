import { StyleSheet, View } from 'react-native';

import { colors, space } from '../theme/tokens';
import { Text } from './text';

// Small uppercase tag in soft blue ("RECOMMANDÉ", "AUTO").
export function Tag({ label }: { label: string }) {
  return (
    <View style={styles.tag}>
      <Text variant="caption" weight={700} color="accent">
        {label.toLocaleUpperCase('fr-FR')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    paddingHorizontal: space[8],
    paddingVertical: 2,
    borderRadius: space[8],
    backgroundColor: colors.accentSoft,
  },
});
