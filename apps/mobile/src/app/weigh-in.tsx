import {
  addDays,
  daysBetween,
  formatKg,
  formatTime,
  localDateKey,
  parseDecimal,
  parseTime,
  WEIGHT_LIMITS_KG,
} from '@cran/shared';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { X } from 'lucide-react-native';
import { type ReactNode, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useSessionUserId } from '../auth';
import { localDb, useLocalQuery } from '../db';
import { Sentry } from '../lib/sentry';
import { colors, radius, space, touch } from '../theme/tokens';
import { EmptyState, LinkButton, PrimaryButton, Stepper, Text, TextField } from '../ui';
import {
  addWeighIn,
  dayLabel,
  deleteWeighIn,
  readWeighIn,
  readWeighIns,
  updateWeighIn,
  type WeighIn,
} from '../weight';

/** How far back a weigh-in can be dated from the sheet. */
const DAYS_BACK = 365;

type FormError = 'invalidWeight' | 'invalidTime' | 'future' | 'error';

// A weigh-in (no mockup): weight, day and time, now by default. `?id=` changes or deletes one.
export default function WeighInSheet() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const userId = useSessionUserId() ?? '';
  const weighIn = useLocalQuery(
    useCallback(() => (id ? readWeighIn(localDb, userId, id) : null), [userId, id]),
  );
  const last = useLocalQuery(
    useCallback(() => readWeighIns(localDb, userId)[0]?.weightKg ?? null, [userId]),
  );

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <Text variant="title" accessibilityRole="header" style={styles.title}>
          {t(id ? 'weighIn.editTitle' : 'weighIn.title')}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('weighIn.close')}
          onPress={() => {
            router.back();
          }}
          style={styles.close}
        >
          <X size={22} color={colors.text} />
        </Pressable>
      </View>
      {id && !weighIn ? (
        <EmptyState message={t('weighIn.missing')} />
      ) : (
        <WeighInForm weighIn={weighIn} last={last} userId={userId} />
      )}
    </ScrollView>
  );
}

function WeighInForm({
  weighIn,
  last,
  userId,
}: {
  weighIn: WeighIn | null;
  last: number | null;
  userId: string;
}): ReactNode {
  const { t } = useTranslation();
  const [now] = useState(() => new Date());
  const today = localDateKey(now);
  const initialWeight = weighIn ? String(weighIn.weightKg).replace('.', ',') : '';
  const initialDay = weighIn?.date ?? today;
  const initialTime = formatTime(weighIn?.measuredAt ?? now);
  const [weightText, setWeightText] = useState(initialWeight);
  const [day, setDay] = useState(initialDay);
  const [timeText, setTimeText] = useState(initialTime);
  const [error, setError] = useState<FormError | null>(null);
  const offset = daysBetween(today, day);
  const momentChanged = day !== initialDay || timeText !== initialTime;
  const changed = weightText !== initialWeight || momentChanged;

  function save() {
    const weightKg = parseDecimal(weightText);
    if (weightKg === null || weightKg < WEIGHT_LIMITS_KG.min || weightKg > WEIGHT_LIMITS_KG.max) {
      setError('invalidWeight');
      return;
    }
    const time = parseTime(timeText);
    if (!time) {
      setError('invalidTime');
      return;
    }
    // Seconds are kept while the day and time shown are untouched.
    const measuredAt = momentChanged
      ? new Date(
          Number(day.slice(0, 4)),
          Number(day.slice(5, 7)) - 1,
          Number(day.slice(8, 10)),
          time.hours,
          time.minutes,
        )
      : (weighIn?.measuredAt ?? now);
    if (momentChanged && measuredAt > new Date()) {
      setError('future');
      return;
    }
    try {
      if (weighIn) updateWeighIn(localDb, userId, weighIn.id, { weightKg, measuredAt });
      else addWeighIn(localDb, userId, { weightKg, measuredAt });
    } catch (saveError) {
      Sentry.captureException(saveError);
      setError('error');
      return;
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.back();
  }

  function confirmDelete(target: WeighIn) {
    Alert.alert(
      t('weighIn.deleteTitle', { weight: formatKg(target.weightKg) }),
      t('weighIn.deleteMessage'),
      [
        { text: t('weighIn.cancel'), style: 'cancel' },
        {
          text: t('weighIn.deleteConfirm'),
          style: 'destructive',
          onPress: () => {
            try {
              deleteWeighIn(localDb, userId, target.id);
              router.back();
            } catch (deleteError) {
              Sentry.captureException(deleteError);
              setError('error');
            }
          },
        },
      ],
    );
  }

  return (
    <>
      <TextField
        label={t('weighIn.weight')}
        value={weightText}
        onChangeText={(text) => {
          setWeightText(text);
          setError(null);
        }}
        keyboardType="decimal-pad"
        autoFocus={!weighIn}
        {...(!weighIn && last !== null
          ? { hint: t('weighIn.last', { weight: formatKg(last) }) }
          : {})}
      />
      <View style={styles.day}>
        <Text variant="caption" weight={600} color="textMuted">
          {t('weighIn.day')}
        </Text>
        <Stepper
          value={offset}
          min={Math.min(-DAYS_BACK, daysBetween(today, initialDay))}
          max={0}
          onChange={(next) => {
            setDay(addDays(today, next));
            setError(null);
          }}
          format={(days) => dayLabel(t, addDays(today, days), now)}
          valueVariant="lead"
          label={t('weighIn.day')}
          decrementLabel={t('weighIn.previousDay')}
          incrementLabel={t('weighIn.nextDay')}
        />
      </View>
      <TextField
        label={t('weighIn.time')}
        value={timeText}
        onChangeText={(text) => {
          setTimeText(text);
          setError(null);
        }}
        keyboardType="numbers-and-punctuation"
        autoCapitalize="none"
        autoCorrect={false}
        selectTextOnFocus
      />
      {error ? (
        <Text variant="label" weight={500} color="danger" align="center" accessibilityRole="alert">
          {t(`weighIn.${error}`)}
        </Text>
      ) : null}
      <PrimaryButton
        label={t('weighIn.save')}
        disabled={weightText.trim() === '' || !changed}
        onPress={save}
      />
      {weighIn ? (
        <LinkButton
          label={t('weighIn.delete')}
          tone="danger"
          onPress={() => {
            confirmDelete(weighIn);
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
  header: { flexDirection: 'row', alignItems: 'center', gap: space[12] },
  title: { flex: 1 },
  close: {
    width: touch.minSize + space[8],
    height: touch.minSize + space[8],
    borderRadius: radius.pill,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  day: { gap: space[8] },
});
