import {
  formatCm,
  formatDecimal,
  formatSigned,
  type Measure,
  measureProgress,
  MEASURES,
} from '@cran/shared';
import { router } from 'expo-router';
import { Lock } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useSessionUserId } from '../../auth';
import {
  type Measurement,
  photoCaption,
  photoUri,
  type Pose,
  POSES,
  readMeasurements,
  readPhotos,
  shortDay,
} from '../../body';
import { localDb, useLocalQuery } from '../../db';
import { colors, space } from '../../theme/tokens';
import {
  Card,
  LinkButton,
  ListRow,
  PhotoFrame,
  PrimaryButton,
  Segmented,
  StepHeader,
  SummaryTile,
  Text,
} from '../../ui';
import { dayLabel, readWeighIns } from '../../weight';

const PAGE = 10;
const ROWS: readonly (readonly Measure[])[] = [MEASURES.slice(0, 2), MEASURES.slice(2)];

// "Mensurations & photos" (mockup 22): the 4 measures and their change, the first and the latest
// photo of a pose, then the measures taken, touch one to change it.
export default function BodyScreen() {
  const { t } = useTranslation();
  const userId = useSessionUserId() ?? '';
  const measurements = useLocalQuery(
    useCallback(() => readMeasurements(localDb, userId), [userId]),
  );
  const [shown, setShown] = useState(PAGE);
  const now = new Date();

  return (
    <SafeAreaView edges={['top']} style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <StepHeader
          title={t('body.title')}
          backLabel={t('body.back')}
          onBack={() => {
            router.back();
          }}
        />
        <Measures measurements={measurements} now={now} />
        <PrimaryButton
          variant="outline"
          label={t('body.add')}
          onPress={() => {
            router.push('/weight/measurement');
          }}
        />
        <Photos userId={userId} now={now} />
        {measurements.length > 0 ? (
          <View>
            <Text variant="label" color="textMuted" accessibilityRole="header">
              {t('body.history')}
            </Text>
            {measurements.slice(0, shown).map((measurement, index) => (
              <ListRow
                key={measurement.id}
                title={dayLabel(t, measurement.date, now)}
                subtitle={MEASURES.flatMap((measure) => {
                  const cm = measurement[measure];
                  return cm === null ? [] : [t(`body.short.${measure}`, { cm: formatDecimal(cm) })];
                }).join(' · ')}
                accessibilityHint={t('body.editHint')}
                separator={index > 0}
                onPress={() => {
                  router.push({ pathname: '/weight/measurement', params: { id: measurement.id } });
                }}
              />
            ))}
            {measurements.length > shown ? (
              <LinkButton
                label={t('body.more')}
                onPress={() => {
                  setShown(shown + PAGE);
                }}
              />
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Measures({ measurements, now }: { measurements: readonly Measurement[]; now: Date }) {
  const { t } = useTranslation();
  const start = measurements.at(-1)?.date;
  const compared = MEASURES.some(
    (measure) => (measureProgress(measurements, measure)?.changeCm ?? null) !== null,
  );

  function tile(measure: Measure) {
    const label = t(`body.measure.${measure}`);
    const progress = measureProgress(measurements, measure);
    if (!progress) {
      return (
        <SummaryTile
          key={measure}
          label={label}
          value={t('body.missing')}
          note={t('body.notMeasured')}
        />
      );
    }
    const { valueCm, changeCm, since } = progress;
    let note = t('body.first');
    if (changeCm === 0) note = t('body.unchanged');
    else if (changeCm !== null) {
      const change = formatSigned(changeCm, 1);
      // A measure started later than the others says so: the date above the tiles is not its own.
      note =
        since === start
          ? t('body.change', { change })
          : t('body.changeSince', { change, day: shortDay(since, now) });
    }
    return (
      <SummaryTile
        key={measure}
        label={label}
        value={formatCm(valueCm)}
        note={note}
        noteColor={changeCm !== null && changeCm > 0 ? 'success' : 'textMuted'}
      />
    );
  }

  return (
    <View style={styles.measures}>
      <View style={styles.titleRow}>
        <Text variant="heading" accessibilityRole="header">
          {t('body.measures')}
        </Text>
        {start && compared ? (
          <Text variant="caption" color="textMuted" style={styles.since}>
            {t('body.since', { day: shortDay(start, now) })}
          </Text>
        ) : null}
      </View>
      {ROWS.map((row) => (
        <View key={row.join()} style={styles.tiles}>
          {row.map(tile)}
        </View>
      ))}
    </View>
  );
}

function Photos({ userId, now }: { userId: string; now: Date }) {
  const { t } = useTranslation();
  const [pose, setPose] = useState<Pose>('front');
  const photos = useLocalQuery(
    useCallback(() => readPhotos(localDb, userId, pose), [userId, pose]),
  );
  const weighIns = useLocalQuery(useCallback(() => readWeighIns(localDb, userId), [userId]));
  const first = photos[0];
  const latest = photos.length > 1 ? photos.at(-1) : undefined;

  return (
    <Card style={styles.photos}>
      <View style={styles.titleRow}>
        <Text variant="heading" accessibilityRole="header">
          {t('body.photos')}
        </Text>
        <Segmented
          tone="darkOnCard"
          options={POSES.map((value) => ({ value, label: t(`body.pose.${value}`) }))}
          value={pose}
          onChange={setPose}
        />
      </View>
      <View style={styles.pair}>
        {[first, latest].map((photo, index) => {
          if (!photo) {
            return (
              <PhotoFrame
                key={index}
                placeholder={t(first ? 'body.nextPhoto' : 'body.noPhoto')}
                errorLabel={t('body.unreadable')}
              />
            );
          }
          const caption = photoCaption(photo, weighIns, now);
          return (
            <PhotoFrame
              key={index}
              uri={photoUri(photo.localUri)}
              placeholder={t('body.noPhoto')}
              errorLabel={t('body.unreadable')}
              caption={caption}
              accessibilityLabel={t('body.photoLabel', { pose: t(`body.pose.${pose}`), caption })}
              accessibilityHint={t('body.photoHint')}
              onPress={() => {
                router.push({ pathname: '/weight/photo', params: { id: photo.id } });
              }}
            />
          );
        })}
      </View>
      <View style={styles.actions}>
        <View style={styles.take}>
          <PrimaryButton
            compact
            label={t('body.take')}
            onPress={() => {
              router.push({ pathname: '/weight/camera', params: { pose } });
            }}
          />
        </View>
        <PrimaryButton
          compact
          variant="soft"
          label={t('body.compare')}
          disabled={photos.length < 2}
          onPress={() => {
            router.push({ pathname: '/weight/compare', params: { pose } });
          }}
        />
      </View>
      <View style={styles.private}>
        <Lock color={colors.textMuted} size={16} />
        <Text variant="caption" color="textMuted">
          {t('body.private')}
        </Text>
      </View>
    </Card>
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
  measures: { gap: space[10] },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[8],
  },
  since: { flexShrink: 1 },
  tiles: { flexDirection: 'row', gap: space[10] },
  photos: { gap: space[14] },
  pair: { flexDirection: 'row', gap: space[10] },
  actions: { flexDirection: 'row', gap: space[8] },
  take: { flex: 1 },
  private: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
});
