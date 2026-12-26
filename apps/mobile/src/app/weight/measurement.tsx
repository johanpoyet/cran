import {
  addDays,
  daysBetween,
  formatCm,
  localDateKey,
  type Measure,
  MEASURE_LIMITS_CM,
  measureProgress,
  MEASURES,
  parseDecimal,
} from '@cran/shared';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { useSessionUserId } from '../../auth';
import {
  addMeasurement,
  deleteMeasurement,
  type Measurement,
  readMeasurement,
  readMeasurements,
  updateMeasurement,
} from '../../body';
import { localDb, useLocalQuery } from '../../db';
import { Sentry } from '../../lib/sentry';
import { space } from '../../theme/tokens';
import {
  EmptyState,
  LinkButton,
  PrimaryButton,
  SheetHeader,
  Stepper,
  Text,
  TextField,
} from '../../ui';
import { dayLabel } from '../../weight';

/** How far back a measure can be dated from the sheet. */
const DAYS_BACK = 365;
const ROWS: readonly (readonly Measure[])[] = [MEASURES.slice(0, 2), MEASURES.slice(2)];

type Texts = Record<Measure, string>;

function initialTexts(measurement: Measurement | null): Texts {
  const text = (measure: Measure) => String(measurement?.[measure] ?? '').replace('.', ',');
  return {
    armCm: text('armCm'),
    chestCm: text('chestCm'),
    waistCm: text('waistCm'),
    thighCm: text('thighCm'),
  };
}

// Measures of a day (no mockup), only those taken. `?id=` changes or deletes some.
export default function MeasurementSheet() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const userId = useSessionUserId() ?? '';
  const measurement = useLocalQuery(
    useCallback(() => (id ? readMeasurement(localDb, userId, id) : null), [userId, id]),
  );

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <SheetHeader
        title={t(id ? 'measurement.editTitle' : 'measurement.title')}
        closeLabel={t('measurement.close')}
        onClose={() => {
          router.back();
        }}
      />
      {id && !measurement ? (
        <EmptyState message={t('measurement.missing')} />
      ) : (
        <MeasurementForm measurement={measurement} userId={userId} />
      )}
    </ScrollView>
  );
}

function MeasurementForm({
  measurement,
  userId,
}: {
  measurement: Measurement | null;
  userId: string;
}) {
  const { t } = useTranslation();
  const [now] = useState(() => new Date());
  const today = localDateKey(now);
  const history = useLocalQuery(useCallback(() => readMeasurements(localDb, userId), [userId]));
  const [initial] = useState(() => initialTexts(measurement));
  const initialDay = measurement?.date ?? today;
  const [texts, setTexts] = useState(initial);
  const [day, setDay] = useState(initialDay);
  const [error, setError] = useState<'invalid' | 'error' | null>(null);
  const empty = MEASURES.every((measure) => texts[measure].trim() === '');
  const changed =
    day !== initialDay || MEASURES.some((measure) => texts[measure] !== initial[measure]);

  function save() {
    const values: Record<Measure, number | null> = {
      armCm: null,
      chestCm: null,
      waistCm: null,
      thighCm: null,
    };
    for (const measure of MEASURES) {
      if (texts[measure].trim() === '') continue;
      const cm = parseDecimal(texts[measure]);
      if (cm === null || cm < MEASURE_LIMITS_CM.min || cm > MEASURE_LIMITS_CM.max) {
        setError('invalid');
        return;
      }
      values[measure] = cm;
    }
    try {
      const input = { date: day, ...values };
      if (measurement) updateMeasurement(localDb, userId, measurement.id, input);
      else addMeasurement(localDb, userId, input);
    } catch (saveError) {
      Sentry.captureException(saveError);
      setError('error');
      return;
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.back();
  }

  function confirmDelete(id: string) {
    Alert.alert(t('measurement.deleteTitle'), t('measurement.deleteMessage'), [
      { text: t('measurement.cancel'), style: 'cancel' },
      {
        text: t('measurement.deleteConfirm'),
        style: 'destructive',
        onPress: () => {
          try {
            deleteMeasurement(localDb, userId, id);
            router.back();
          } catch (deleteError) {
            Sentry.captureException(deleteError);
            setError('error');
          }
        },
      },
    ]);
  }

  return (
    <>
      <Text color="textMuted">{t('measurement.help')}</Text>
      {ROWS.map((row) => (
        <View key={row.join()} style={styles.row}>
          {row.map((measure) => {
            const last = measurement ? null : measureProgress(history, measure);
            return (
              <View key={measure} style={styles.field}>
                <TextField
                  label={t(`body.measure.${measure}`)}
                  value={texts[measure]}
                  onChangeText={(text) => {
                    setTexts({ ...texts, [measure]: text });
                    setError(null);
                  }}
                  keyboardType="decimal-pad"
                  {...(last
                    ? { hint: t('measurement.last', { value: formatCm(last.valueCm) }) }
                    : {})}
                />
              </View>
            );
          })}
        </View>
      ))}
      <View style={styles.day}>
        <Text variant="caption" weight={600} color="textMuted">
          {t('measurement.day')}
        </Text>
        <Stepper
          value={daysBetween(today, day)}
          min={Math.min(-DAYS_BACK, daysBetween(today, initialDay))}
          max={0}
          onChange={(next) => {
            setDay(addDays(today, next));
            setError(null);
          }}
          format={(days) => dayLabel(t, addDays(today, days), now)}
          valueVariant="lead"
          label={t('measurement.day')}
          decrementLabel={t('measurement.previousDay')}
          incrementLabel={t('measurement.nextDay')}
        />
      </View>
      {error ? (
        <Text variant="label" weight={500} color="danger" align="center" accessibilityRole="alert">
          {t(`measurement.${error}`)}
        </Text>
      ) : null}
      <PrimaryButton label={t('measurement.save')} disabled={empty || !changed} onPress={save} />
      {measurement ? (
        <LinkButton
          label={t('measurement.delete')}
          tone="danger"
          onPress={() => {
            confirmDelete(measurement.id);
          }}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    paddingHorizontal: space.screen,
    paddingTop: space[24],
    paddingBottom: space.screen,
    gap: space[20],
  },
  row: { flexDirection: 'row', gap: space[12] },
  field: { flex: 1 },
  day: { gap: space[8] },
});
