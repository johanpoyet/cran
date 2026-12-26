import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Square, SwitchCamera, X } from 'lucide-react-native';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Linking, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSessionUserId } from '../../auth';
import { addPhoto, discardCapture, isPose } from '../../body';
import { localDb } from '../../db';
import { Sentry } from '../../lib/sentry';
import { colors, control, photo, radius, space } from '../../theme/tokens';
import { CameraButton, PrimaryButton, Segmented, Text } from '../../ui';

const DELAYS = ['0', '3', '10'] as const;
type Delay = (typeof DELAYS)[number];

// Takes a progress photo (no mockup): self-timer to be alone, front or back camera, then keep it or
// take it again.
export default function ProgressCameraScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ pose?: string }>();
  const pose = isPose(params.pose) ? params.pose : 'front';
  const userId = useSessionUserId() ?? '';
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [stage, setStage] = useState({ width: 0, height: 0 });
  const [ready, setReady] = useState(false);
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const [delay, setDelay] = useState<Delay>('10');
  /** Seconds left before the photo, null when the timer is not running. */
  const [left, setLeft] = useState<number | null>(null);
  const [taking, setTaking] = useState(false);
  const [shot, setShot] = useState<{ uri: string; takenAt: Date } | null>(null);
  const [error, setError] = useState<'captureError' | 'saveError' | null>(null);

  // The system asks once; after a refusal, only the settings can give access back.
  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) void requestPermission();
  }, [permission, requestPermission]);

  async function capture() {
    setTaking(true);
    try {
      const picture = await camera.current?.takePictureAsync({ quality: 0.85 });
      if (picture) setShot({ uri: picture.uri, takenAt: new Date() });
    } catch (captureError) {
      Sentry.captureException(captureError);
      setError('captureError');
    }
    setTaking(false);
  }

  const tick = useEffectEvent((seconds: number) => {
    if (seconds > 1) {
      setLeft(seconds - 1);
      return;
    }
    setLeft(null);
    void capture();
  });
  useEffect(() => {
    if (left === null) return;
    const timer = setTimeout(() => {
      tick(left);
    }, 1000);
    return () => {
      clearTimeout(timer);
    };
  }, [left]);

  function shoot() {
    setError(null);
    if (delay === '0') void capture();
    else setLeft(Number(delay));
  }

  function discard() {
    if (!shot) return;
    try {
      discardCapture(shot.uri);
    } catch (discardError) {
      Sentry.captureException(discardError);
    }
  }

  function keep() {
    if (!shot) return;
    try {
      addPhoto(localDb, userId, { pose, cacheUri: shot.uri, takenAt: shot.takenAt });
    } catch (saveError) {
      Sentry.captureException(saveError);
      setError('saveError');
      return;
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.back();
  }

  const granted = permission?.granted === true;
  const denied = permission !== null && !permission.granted && !permission.canAskAgain;
  const counting = left !== null;
  // As large as the space left allows, at the ratio of the photo.
  const width = Math.min(stage.width, stage.height * photo.ratio);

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
            discard();
            router.back();
          }}
        />
        <Text variant="heading" color="onScan" accessibilityRole="header">
          {t(`body.pose.${pose}`)}
        </Text>
        {granted && !shot && !counting ? (
          <CameraButton
            icon={SwitchCamera}
            label={t('photo.flip')}
            onPress={() => {
              // `ready` stays: iOS says so once per camera view, not at each change of camera.
              setFacing(facing === 'front' ? 'back' : 'front');
            }}
          />
        ) : (
          <View style={styles.spacer} />
        )}
      </View>

      {denied ? (
        <View style={styles.denied}>
          <Text variant="heading" color="onScan" align="center" accessibilityRole="header">
            {t('photo.permissionTitle')}
          </Text>
          <Text color="onScanMuted" align="center">
            {t('photo.permissionText')}
          </Text>
          <PrimaryButton
            label={t('photo.openSettings')}
            onPress={() => {
              void Linking.openSettings();
            }}
          />
        </View>
      ) : null}

      {granted ? (
        <>
          {/* iOS crops the photo to the preview: a 3:4 preview shows exactly what is kept. */}
          <View
            style={styles.stage}
            onLayout={({ nativeEvent: { layout } }) => {
              setStage({ width: layout.width, height: layout.height });
            }}
          >
            <View style={[styles.preview, { width, height: width / photo.ratio }]}>
              {shot ? (
                <Image
                  source={{ uri: shot.uri }}
                  resizeMode="contain"
                  accessible
                  accessibilityRole="image"
                  accessibilityLabel={t('photo.review')}
                  accessibilityIgnoresInvertColors
                  style={StyleSheet.absoluteFill}
                />
              ) : (
                <CameraView
                  ref={camera}
                  style={StyleSheet.absoluteFill}
                  facing={facing}
                  onCameraReady={() => {
                    setReady(true);
                  }}
                />
              )}
              {counting ? (
                <View style={styles.countdown} pointerEvents="none">
                  <Text variant="countdown" color="onScan" accessibilityLiveRegion="assertive">
                    {String(left)}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>

          <View style={styles.controls}>
            {error ? (
              <Text variant="label" color="onScan" align="center" accessibilityRole="alert">
                {t(`photo.${error}`)}
              </Text>
            ) : null}
            {shot ? (
              <View style={styles.choice}>
                <View style={styles.half}>
                  <PrimaryButton
                    variant="soft"
                    label={t('photo.retake')}
                    onPress={() => {
                      discard();
                      setShot(null);
                      setReady(false);
                      setError(null);
                    }}
                  />
                </View>
                <View style={styles.half}>
                  <PrimaryButton label={t('photo.keep')} onPress={keep} />
                </View>
              </View>
            ) : (
              <>
                {/* Hidden rather than removed while counting: the preview must not change size. */}
                <View
                  style={[styles.settings, counting && styles.hidden]}
                  pointerEvents={counting ? 'none' : 'auto'}
                  accessibilityElementsHidden={counting}
                  importantForAccessibility={counting ? 'no-hide-descendants' : 'auto'}
                >
                  <Text variant="caption" color="onScanMuted" align="center">
                    {t('photo.hint')}
                  </Text>
                  <View style={styles.timer}>
                    <Text variant="label" color="onScan">
                      {t('photo.timerLabel')}
                    </Text>
                    <Segmented
                      tone="darkOnCard"
                      options={DELAYS.map((value) => ({
                        value,
                        label: t(`photo.timer.${value}`),
                      }))}
                      value={delay}
                      onChange={setDelay}
                    />
                  </View>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t(counting ? 'photo.stop' : 'photo.shoot')}
                  accessibilityState={{ disabled: !ready || taking, busy: taking }}
                  disabled={!ready || taking}
                  onPress={() => {
                    if (counting) setLeft(null);
                    else shoot();
                  }}
                  style={({ pressed }) => [
                    styles.shutter,
                    (pressed || !ready || taking) && styles.dimmed,
                  ]}
                >
                  {counting ? (
                    <Square color={colors.onScan} fill={colors.onScan} size={control.iconSize} />
                  ) : (
                    <View style={styles.shutterDisc} />
                  )}
                </Pressable>
              </>
            )}
          </View>
        </>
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
    paddingHorizontal: space.screen,
  },
  spacer: { width: control.round },
  denied: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[24],
    paddingHorizontal: space.screen,
  },
  stage: { flex: 1, minHeight: 0, alignItems: 'center', justifyContent: 'center' },
  preview: {
    overflow: 'hidden',
    borderRadius: radius.tile,
  },
  countdown: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  controls: { alignItems: 'center', gap: space[12], paddingHorizontal: space.screen },
  settings: { alignItems: 'center', gap: space[12] },
  hidden: { opacity: 0 },
  timer: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
  choice: { flexDirection: 'row', gap: space[12] },
  half: { flex: 1 },
  shutter: {
    width: control.shutter.size,
    height: control.shutter.size,
    borderRadius: radius.pill,
    borderWidth: control.shutter.ring,
    borderColor: colors.onScan,
    padding: space[4],
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterDisc: {
    width: '100%',
    height: '100%',
    borderRadius: radius.pill,
    backgroundColor: colors.onScan,
  },
  dimmed: { opacity: 0.5 },
});
