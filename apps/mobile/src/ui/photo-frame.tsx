import { UserRound } from 'lucide-react-native';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { colors, photo, radius, space } from '../theme/tokens';
import { Text } from './text';

export interface PhotoFrameProps {
  /** Address of the photo; without it, an empty frame shows `placeholder`. */
  uri?: string | undefined;
  /** Text of the empty frame ("Prochaine photo"). */
  placeholder: string;
  /** Text shown when the file cannot be read. */
  errorLabel: string;
  /** Line under the photo ("27 oct. · 68,4 kg"). */
  caption?: string;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  onPress?: () => void;
  /** Width over height. */
  ratio?: number;
}

// Progress photo in a rounded frame, half as wide as its row.
export function PhotoFrame({
  uri,
  placeholder,
  errorLabel,
  caption,
  accessibilityLabel,
  accessibilityHint,
  onPress,
  ratio = photo.ratio,
}: PhotoFrameProps) {
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const failed = uri !== undefined && failedUri === uri;
  const content = (
    <>
      <View style={[styles.frame, { aspectRatio: ratio }]}>
        {uri && !failed ? (
          <Image
            source={{ uri }}
            resizeMode="cover"
            accessibilityIgnoresInvertColors
            onError={() => {
              setFailedUri(uri);
            }}
            style={StyleSheet.absoluteFill}
          />
        ) : (
          <>
            <UserRound color={colors.textMuted} size={36} />
            <Text variant="caption" color="textMuted" align="center">
              {failed ? errorLabel : placeholder}
            </Text>
          </>
        )}
      </View>
      {caption ? (
        <Text variant="caption" weight={600} align="center">
          {caption}
        </Text>
      ) : null}
    </>
  );
  if (!onPress) return <View style={styles.column}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel={accessibilityLabel ?? caption ?? placeholder}
      {...(accessibilityHint ? { accessibilityHint } : {})}
      onPress={onPress}
      style={({ pressed }) => [styles.column, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  column: { flex: 1, gap: space[8] },
  pressed: { opacity: 0.85 },
  frame: {
    borderRadius: radius.tile,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[8],
    padding: space[8],
    backgroundColor: colors.photoEmpty,
  },
});
