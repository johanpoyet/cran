import { type LucideIcon, X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, type ColorToken, control, radius, space, touch } from '../theme/tokens';

export type BannerTone = 'info' | 'success' | 'warning';

/** Icon colour and background of each tone; texts inside use the same colour token. */
export const BANNER_TONES: Record<BannerTone, { color: ColorToken; background: ColorToken }> = {
  info: { color: 'accent', background: 'accentSoft' },
  success: { color: 'success', background: 'successSoft' },
  warning: { color: 'warning', background: 'warningSoft' },
};

export interface InfoBannerProps {
  icon: LucideIcon;
  /** "info" (default): soft blue explanation; "success" / "warning": result of a check. */
  tone?: BannerTone;
  children: ReactNode;
  /** Adds a cross; `closeLabel` is its spoken name. */
  onClose?: () => void;
  closeLabel?: string;
}

// Soft blue explanation ("1 kg par mois, c'est environ +250 kcal par jour…"), or the result of a
// check ("Cohérent : 4×P + 4×G + 9×L = 162 kcal").
export function InfoBanner({
  icon: Icon,
  tone = 'info',
  children,
  onClose,
  closeLabel,
}: InfoBannerProps) {
  const { color, background } = BANNER_TONES[tone];
  return (
    <View style={[styles.banner, { backgroundColor: colors[background] }]}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Icon color={colors[color]} size={control.iconSize + 2} />
      </View>
      <View style={styles.text}>{children}</View>
      {onClose ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={closeLabel}
          onPress={onClose}
          style={styles.close}
        >
          <X color={colors[color]} size={control.iconSize} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[14],
    padding: space[16],
    borderRadius: radius.card,
  },
  text: { flex: 1 },
  // A full touch target that does not make the banner taller.
  close: {
    width: touch.minSize,
    height: touch.minSize,
    margin: -space[12],
    alignItems: 'center',
    justifyContent: 'center',
  },
});
