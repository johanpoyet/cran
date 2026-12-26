import {
  addDays,
  addMonths,
  daysBetween,
  formatDayLabel,
  formatDayRange,
  formatGrams,
  formatInteger,
  formatKcal,
  formatMonth,
  formatSigned,
  formatWeekday,
  localDateKey,
  monthEnd,
  monthGainKg,
  monthStart,
  periodSummary,
  rateStatus,
  weeklyRateKg,
  weekStart,
} from '@cran/shared';
import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useSessionUserId } from '../../auth';
import { localDb, useLocalQuery } from '../../db';
import { type JournalDay, readFirstDay, readJournalDays, STATUS_COLORS } from '../../journal';
import { colors, radius, space } from '../../theme/tokens';
import {
  Card,
  DayBars,
  DayRow,
  EmptyState,
  MonthCalendar,
  PeriodNav,
  Screen,
  Segmented,
  SummaryTile,
  Text,
} from '../../ui';
import { dayDate, readWeekTarget, readWeighIns, recentWeighIns } from '../../weight';

type Mode = 'week' | 'month';
const LEGEND = ['on_target', 'under', 'over'] as const;

function openDay(date: string) {
  router.push({ pathname: '/day/[date]', params: { date } });
}

// "Journal" (mockup 20): calories of each day of a week against the target, review and list of the
// days. The month (no mockup) is a coloured calendar with the same review.
export default function JournalScreen() {
  const { t } = useTranslation();
  const userId = useSessionUserId() ?? '';
  // As on "Ta journée": the tab is remounted after a night in the background.
  const [now] = useState(() => new Date());
  const today = localDateKey(now);
  const [mode, setMode] = useState<Mode>('week');
  /** A day of the period shown: the same when switching between week and month. */
  const [anchor, setAnchor] = useState(today);

  const from = mode === 'week' ? weekStart(anchor) : monthStart(anchor);
  const to = mode === 'week' ? addDays(from, 6) : monthEnd(from);
  const firstDay = useLocalQuery(useCallback(() => readFirstDay(localDb, userId), [userId]));
  const days = useLocalQuery(
    useCallback(
      () => readJournalDays(localDb, userId, { from, to, today }),
      [userId, from, to, today],
    ),
  );
  const letters = t('onboarding.training.letters', { returnObjects: true });

  function show(day: string) {
    // Back to the current period: today, so that the other view opens on it too.
    const end = mode === 'week' ? addDays(day, 6) : monthEnd(day);
    setAnchor(end >= today ? today : day);
  }
  const previous = mode === 'week' ? addDays(from, -7) : addMonths(from, -1);
  const next = mode === 'week' ? addDays(from, 7) : addMonths(from, 1);
  const year = from.slice(0, 4) === today.slice(0, 4) ? '' : ` ${from.slice(0, 4)}`;

  const describe = ({ date, kcal, logged, status }: JournalDay) =>
    [
      formatDayLabel(dayDate(date)),
      logged ? formatKcal(Math.round(kcal)) : null,
      status ? t(`journal.status.${status}`) : null,
    ]
      .filter(Boolean)
      .join(', ');
  const opens = ({ date }: JournalDay) =>
    date > today
      ? undefined
      : () => {
          openDay(date);
        };
  const goals = new Set(days.flatMap(({ target }) => target?.kcal ?? []));
  const [goal] = goals;

  return (
    <Screen
      title={t('journal.title')}
      accessory={
        <Segmented
          tone="dark"
          options={[
            { value: 'week', label: t('journal.week') },
            { value: 'month', label: t('journal.month') },
          ]}
          value={mode}
          onChange={setMode}
        />
      }
    >
      <PeriodNav
        label={
          mode === 'week'
            ? formatDayRange(dayDate(from), dayDate(to), now)
            : `${formatMonth(dayDate(from))}${year}`
        }
        previousLabel={t(mode === 'week' ? 'journal.previousWeek' : 'journal.previousMonth')}
        nextLabel={t(mode === 'week' ? 'journal.nextWeek' : 'journal.nextMonth')}
        onPrevious={
          firstDay !== null && firstDay < from
            ? () => {
                show(previous);
              }
            : undefined
        }
        onNext={
          to < today
            ? () => {
                show(next);
              }
            : undefined
        }
      />
      {firstDay === null ? (
        <EmptyState message={t('journal.empty')} />
      ) : (
        <>
          {mode === 'week' ? (
            <Card style={styles.card}>
              <View style={styles.cardHeader}>
                <Text variant="body" weight={700} accessibilityRole="header">
                  {t('journal.perDay')}
                </Text>
                {goal === undefined ? null : (
                  <Text variant="caption" color="textMuted" align="right" style={styles.legendText}>
                    {goals.size === 1
                      ? t('journal.goal', { kcal: formatInteger(goal) })
                      : t('journal.goals')}
                  </Text>
                )}
              </View>
              <DayBars
                bars={days.map((day, index) => ({
                  key: day.date,
                  letter: letters[index] ?? '',
                  value: day.kcal,
                  goal: day.target?.kcal ?? null,
                  strong: day.status === 'on_target',
                  accessibilityLabel: describe(day),
                  onPress: opens(day),
                }))}
              />
            </Card>
          ) : (
            <Card style={styles.card}>
              <MonthCalendar
                letters={letters}
                offset={daysBetween(weekStart(from), from)}
                days={days.map((day) => ({
                  key: day.date,
                  label: String(Number(day.date.slice(8))),
                  color: day.status ? STATUS_COLORS[day.status].color : 'textMuted',
                  background: day.status ? STATUS_COLORS[day.status].background : null,
                  accessibilityLabel: describe(day),
                  onPress: opens(day),
                }))}
              />
              <View style={styles.legend}>
                {LEGEND.map((status) => (
                  <View key={status} style={styles.legendItem}>
                    <View
                      style={[
                        styles.swatch,
                        { backgroundColor: colors[STATUS_COLORS[status].color] },
                      ]}
                    />
                    <Text variant="caption" color="textMuted">
                      {t(`journal.status.${status}`)}
                    </Text>
                  </View>
                ))}
              </View>
            </Card>
          )}
          <Review
            userId={userId}
            mode={mode}
            days={days}
            today={today}
            lastDay={to < today ? to : today}
          />
          {mode === 'week' ? (
            <View style={styles.days}>
              {days
                .filter(({ date }) => date <= today && date >= firstDay)
                .reverse()
                .map((day) => (
                  <DayRow
                    key={day.date}
                    title={formatWeekday(dayDate(day.date))}
                    subtitle={
                      day.logged
                        ? t('journal.day', {
                            kcal: formatKcal(Math.round(day.kcal)),
                            protein: formatGrams(Math.round(day.proteinG)),
                          })
                        : t('journal.nothing')
                    }
                    status={
                      day.status
                        ? {
                            label: t(`journal.status.${day.status}`),
                            ...STATUS_COLORS[day.status],
                          }
                        : undefined
                    }
                    accessibilityHint={t('journal.dayHint')}
                    onPress={() => {
                      openDay(day.date);
                    }}
                  />
                ))}
            </View>
          ) : null}
        </>
      )}
    </Screen>
  );
}

interface ReviewProps {
  userId: string;
  mode: Mode;
  days: readonly JournalDay[];
  today: string;
  /** Last day of the period, or today. */
  lastDay: string;
}

/** The four tiles: mean calories, days in the target, mean protein and weight. */
function Review({ userId, mode, days, today, lastDay }: ReviewProps) {
  const { t } = useTranslation();
  const { mean, onTarget, days: finished } = periodSummary(days, today);
  const weighIns = useLocalQuery(useCallback(() => readWeighIns(localDb, userId), [userId]));
  const week = useLocalQuery(
    useCallback(() => readWeekTarget(localDb, userId, today), [userId, today]),
  );
  const goalRate = week?.goalRateKgMonth;
  const weightKg = useMemo(() => {
    const recent = recentWeighIns(weighIns, lastDay);
    return mode === 'week' ? weeklyRateKg(recent, lastDay) : monthGainKg(recent, lastDay);
  }, [weighIns, mode, lastDay]);

  let weightNote = t('journal.weightMissing');
  let onTrack = false;
  if (weightKg !== null && goalRate !== undefined) {
    if (mode === 'week') {
      const status = rateStatus(weightKg, goalRate);
      onTrack = status === 'on_track';
      weightNote = t(`weight.trend.${status}`);
    } else {
      weightNote = t('journal.weightGoal', { goal: formatSigned(goalRate, 1) });
    }
  }

  return (
    <View style={styles.tiles}>
      <View style={styles.tileRow}>
        <SummaryTile
          label={t('journal.mean')}
          value={mean ? formatKcal(Math.round(mean.kcal)) : '—'}
          note={
            mean
              ? t('journal.meanGap', { gap: formatSigned(mean.gapKcal) })
              : t('journal.meanMissing')
          }
        />
        <SummaryTile
          label={t('journal.onTarget')}
          value={t('journal.onTargetDays', { count: finished, done: onTarget })}
          note={t('journal.tolerance')}
        />
      </View>
      <View style={styles.tileRow}>
        <SummaryTile
          label={t('journal.protein')}
          value={mean ? formatGrams(Math.round(mean.proteinG)) : '—'}
          note={
            mean
              ? t('journal.proteinGoal', { goal: formatGrams(Math.round(mean.targetProteinG)) })
              : t('journal.meanMissing')
          }
        />
        <SummaryTile
          label={t('journal.weight')}
          value={weightKg === null ? '—' : t('journal.weightKg', { kg: formatSigned(weightKg, 1) })}
          note={weightNote}
          noteColor={onTrack ? 'success' : 'textMuted'}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space[16] },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: space[8] },
  legendText: { flex: 1 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space[14] },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space[4] + 2 },
  swatch: { width: space[10], height: space[10], borderRadius: radius.pill },
  tiles: { gap: space[10] },
  tileRow: { flexDirection: 'row', gap: space[10] },
  days: { gap: space[8] },
});
