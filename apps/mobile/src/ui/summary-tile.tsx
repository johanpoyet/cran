import { StyleSheet, View } from 'react-native';

import { colors, type ColorToken, radius, space } from '../theme/tokens';
import { Text } from './text';

export interface SummaryTileProps {
  label: string;
  value: string;
  note: string;
  noteColor?: ColorToken;
}

// White tile of the journal review ("Moyenne", "2 870 kcal", "−30 vs cible").
export function SummaryTile({ label, value, note, noteColor = 'textMuted' }: SummaryTileProps) {
  return (
    <View accessible accessibilityLabel={`${label} : ${value}, ${note}`} style={styles.tile}>
      <Text variant="caption" color="textMuted">
        {label}
      </Text>
      <Text variant="heading" weight={800}>
        {value}
      </Text>
      <Text variant="caption" weight={600} color={noteColor}>
        {note}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    gap: space[4] / 2,
    padding: space[14],
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
});
