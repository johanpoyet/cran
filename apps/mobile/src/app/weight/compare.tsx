import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useSessionUserId } from '../../auth';
import { isPose, photoCaption, photoUri, type Pose, POSES, readPhotos } from '../../body';
import { localDb, useLocalQuery } from '../../db';
import { colors, control, photo as photoToken, radius, space, touch } from '../../theme/tokens';
import { EmptyState, PhotoFrame, Segmented, StepHeader, Text } from '../../ui';
import { readWeighIns } from '../../weight';

// "Comparer" (no mockup): two photos of a pose side by side, the first and the latest at the start;
// the arrows under each go through the others.
export default function CompareScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ pose?: string }>();
  const [pose, setPose] = useState<Pose>(isPose(params.pose) ? params.pose : 'front');
  const userId = useSessionUserId() ?? '';
  const photos = useLocalQuery(
    useCallback(() => readPhotos(localDb, userId, pose), [userId, pose]),
  );
  const weighIns = useLocalQuery(useCallback(() => readWeighIns(localDb, userId), [userId]));
  // Ids rather than positions: a photo deleted from its screen does not shift the others.
  const [beforeId, setBeforeId] = useState<string | null>(null);
  const [afterId, setAfterId] = useState<string | null>(null);
  const now = new Date();

  const last = photos.length - 1;
  const position = (id: string | null) => photos.findIndex((photo) => photo.id === id);
  const chosenAfter = position(afterId);
  const after = chosenAfter > 0 ? chosenAfter : last;
  const chosenBefore = position(beforeId);
  const before = chosenBefore >= 0 && chosenBefore < after ? chosenBefore : 0;

  const sides = [
    {
      name: 'before',
      index: before,
      select: setBeforeId,
      min: 0,
      max: after - 1,
      previousLabel: t('compare.previousBefore'),
      nextLabel: t('compare.nextBefore'),
    },
    {
      name: 'after',
      index: after,
      select: setAfterId,
      min: before + 1,
      max: last,
      previousLabel: t('compare.previousAfter'),
      nextLabel: t('compare.nextAfter'),
    },
  ] as const;

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <StepHeader
          title={t('compare.title')}
          backLabel={t('body.back')}
          onBack={() => {
            router.back();
          }}
        />
        <View style={styles.poses}>
          <Segmented
            tone="dark"
            options={POSES.map((value) => ({ value, label: t(`body.pose.${value}`) }))}
            value={pose}
            onChange={setPose}
          />
        </View>
        {photos.length < 2 ? (
          <EmptyState message={t('compare.empty')} />
        ) : (
          <View style={styles.pair}>
            {sides.map(({ name, index, select, min, max, previousLabel, nextLabel }) => {
              const shown = photos[index];
              if (!shown) return null;
              const caption = photoCaption(shown, weighIns, now);
              const previous = index > min ? photos[index - 1] : undefined;
              const next = index < max ? photos[index + 1] : undefined;
              return (
                <View key={name} style={styles.side}>
                  <Text variant="label" align="center" color="textMuted">
                    {t(`compare.${name}`)}
                  </Text>
                  {/* In a row, since the frame takes the width given by its row. */}
                  <View style={styles.frame}>
                    <PhotoFrame
                      uri={photoUri(shown.localUri)}
                      ratio={photoToken.compareRatio}
                      placeholder={t('body.noPhoto')}
                      errorLabel={t('body.unreadable')}
                      caption={caption}
                      accessibilityLabel={t('body.photoLabel', {
                        pose: t(`body.pose.${pose}`),
                        caption,
                      })}
                      accessibilityHint={t('body.photoHint')}
                      onPress={() => {
                        router.push({ pathname: '/weight/photo', params: { id: shown.id } });
                      }}
                    />
                  </View>
                  <View style={styles.arrows}>
                    <Arrow
                      icon={ChevronLeft}
                      label={previousLabel}
                      onPress={
                        previous &&
                        (() => {
                          select(previous.id);
                        })
                      }
                    />
                    <Arrow
                      icon={ChevronRight}
                      label={nextLabel}
                      onPress={
                        next &&
                        (() => {
                          select(next.id);
                        })
                      }
                    />
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Arrow({
  icon: Icon,
  label,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  onPress: (() => void) | undefined;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !onPress }}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [
        styles.arrow,
        pressed && styles.pressed,
        !onPress && styles.disabled,
      ]}
    >
      <Icon color={colors.text} size={control.iconSize} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: {
    paddingHorizontal: space.screen,
    paddingTop: space[16],
    paddingBottom: space[24] * 2,
    gap: space[16],
  },
  poses: { alignItems: 'center' },
  pair: { flexDirection: 'row', gap: space[10] },
  side: { flex: 1, gap: space[8] },
  frame: { flexDirection: 'row' },
  arrows: { flexDirection: 'row', justifyContent: 'center', gap: space[12] },
  arrow: {
    width: touch.minSize,
    height: touch.minSize,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.35 },
});
