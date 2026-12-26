import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Trash2, X } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Image, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSessionUserId } from '../../auth';
import { deletePhoto, photoCaption, photoUri, readPhoto } from '../../body';
import { localDb, useLocalQuery } from '../../db';
import { Sentry } from '../../lib/sentry';
import { colors, control, space } from '../../theme/tokens';
import { CameraButton, Text } from '../../ui';
import { readWeighIns } from '../../weight';

// A progress photo in full (no mockup), to look at it or delete it.
export default function PhotoScreen() {
  const { t } = useTranslation();
  const { id = '' } = useLocalSearchParams<{ id?: string }>();
  const userId = useSessionUserId() ?? '';
  const insets = useSafeAreaInsets();
  const photo = useLocalQuery(useCallback(() => readPhoto(localDb, userId, id), [userId, id]));
  const weighIns = useLocalQuery(useCallback(() => readWeighIns(localDb, userId), [userId]));
  const [failed, setFailed] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const caption = photo ? photoCaption(photo, weighIns, new Date()) : '';

  function confirmDelete() {
    Alert.alert(t('photo.deleteTitle'), t('photo.deleteMessage'), [
      { text: t('photo.cancel'), style: 'cancel' },
      {
        text: t('photo.deleteConfirm'),
        style: 'destructive',
        onPress: () => {
          try {
            deletePhoto(localDb, userId, id);
            router.back();
          } catch (error) {
            Sentry.captureException(error);
            setDeleteFailed(true);
          }
        },
      },
    ]);
  }

  let message: string | null = null;
  if (!photo) message = t('photo.missing');
  else if (failed) message = t('body.unreadable');

  return (
    <View
      style={[
        styles.container,
        { paddingTop: insets.top + space[12], paddingBottom: insets.bottom + space[12] },
      ]}
    >
      <StatusBar style="light" />
      <View style={styles.top}>
        <CameraButton
          icon={X}
          label={t('photo.close')}
          onPress={() => {
            router.back();
          }}
        />
        {photo ? (
          <>
            <View style={styles.titles}>
              <Text variant="heading" color="onScan" align="center" accessibilityRole="header">
                {t(`body.pose.${photo.pose}`)}
              </Text>
              <Text variant="caption" color="onScanMuted" align="center">
                {caption}
              </Text>
            </View>
            <CameraButton icon={Trash2} label={t('photo.delete')} onPress={confirmDelete} />
          </>
        ) : null}
      </View>
      {deleteFailed ? (
        <Text variant="label" color="onScan" align="center" accessibilityRole="alert">
          {t('photo.deleteError')}
        </Text>
      ) : null}
      {photo && !failed ? (
        <Image
          source={{ uri: photoUri(photo.localUri) }}
          resizeMode="contain"
          accessible
          accessibilityRole="image"
          accessibilityLabel={t('body.photoLabel', { pose: t(`body.pose.${photo.pose}`), caption })}
          accessibilityIgnoresInvertColors
          onError={() => {
            setFailed(true);
          }}
          style={styles.image}
        />
      ) : null}
      {message ? (
        <View style={styles.message}>
          <Text color="onScanMuted" align="center">
            {message}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.scanBackdrop, gap: space[12] },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[12],
    minHeight: control.round,
    paddingHorizontal: space.screen,
  },
  titles: { flex: 1 },
  image: { flex: 1, width: '100%' },
  message: { flex: 1, justifyContent: 'center', paddingHorizontal: space.screen },
});
