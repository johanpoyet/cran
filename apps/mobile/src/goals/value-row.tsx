import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { space } from '../theme/tokens';
import { Text } from '../ui';

/** Name on the left, amount on the right ("Surplus · +250 kcal"). */
export function ValueRow({
  label,
  value,
  strong = false,
  children,
}: {
  label: string;
  value: string;
  strong?: boolean;
  /** Next to the label (tag). */
  children?: ReactNode;
}) {
  return (
    <View accessible accessibilityLabel={`${label} : ${value}`} style={styles.row}>
      <View style={styles.label}>
        <Text
          variant={strong ? 'lead' : 'body'}
          {...(strong ? { weight: 700 } : { color: 'textMuted' })}
        >
          {label}
        </Text>
        {children}
      </View>
      <Text variant={strong ? 'lead' : 'body'} weight={strong ? 800 : 700}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
  label: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[8] },
});
