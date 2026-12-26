import { StyleSheet, View } from 'react-native';

import { colors, type ColorToken, radius, space } from '../theme/tokens';

export interface StackedBarProps {
  parts: readonly { color: ColorToken; share: number }[];
  /** The shares in words ("21 % protéines · 52 % glucides · 27 % lipides"). */
  accessibilityLabel: string;
}

// Bar split between the macros, each as wide as its share.
export function StackedBar({ parts, accessibilityLabel }: StackedBarProps) {
  return (
    <View accessible accessibilityLabel={accessibilityLabel} style={styles.bar}>
      {parts.map(({ color, share }) => (
        <View key={color} style={{ flex: share, backgroundColor: colors[color] }} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: space[12],
    flexDirection: 'row',
    borderRadius: radius.pill,
    overflow: 'hidden',
    backgroundColor: colors.track,
  },
});
