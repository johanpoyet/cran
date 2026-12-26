import { assertPositive } from './assert';
import { DAYS_PER_MONTH, KCAL_PER_KG } from './constants';
import { dailySurplusKcal } from './energy';
import { fitMacros } from './macros';
import { roundToTen } from './rounding';
import {
  currentTrend,
  dailyWeighIns,
  trendOn,
  weeklyRateKg,
  type WeighInPoint,
  weightLine,
} from './trend';
import type { GoalRateKgPerMonth, Macros } from './types';
import { addDays, daysBetween } from './week';

export const ADAPTIVE_RULES = {
  windowDays: 21,
  minCompleteDays: 14,
  minWeighIns: 8,
  /** Meals logged that make a day complete. */
  minMeals: 3,
  /** Days between the first and the last trend compared: a shorter span would measure noise. */
  minTrendDays: 14,
  /** Share of the new estimate in the smoothed maintenance. */
  estimateWeight: 0.5,
  maxWeeklyChangeKcal: 150,
  /** Distance to the goal still "on track", in kg per week. */
  rateToleranceKg: 0.1,
} as const;

export interface IntakeDay {
  /** Local day, "YYYY-MM-DD". */
  date: string;
  kcal: number;
  /** Different meals logged that day (breakfast, lunch, snack, dinner). */
  mealCount: number;
  markedComplete?: boolean;
}

export type RateStatus = 'on_track' | 'too_fast' | 'too_slow';

/** The whole day was logged: marked so, or at least 3 meals. */
export function isCompleteDay({ mealCount, markedComplete = false }: IntakeDay): boolean {
  return markedComplete || mealCount >= ADAPTIVE_RULES.minMeals;
}

/** Goal per week for a monthly rate: +1 kg per month is about +0.23 kg per week. */
export function weeklyGoalKg(rateKgPerMonth: number): number {
  return (rateKgPerMonth * 7) / DAYS_PER_MONTH;
}

/** On track within ±0.1 kg per week of the goal. */
export function rateStatus(rateKgPerWeek: number, goalKgPerMonth: number): RateStatus {
  const gap = rateKgPerWeek - weeklyGoalKg(goalKgPerMonth);
  // Tolerates the rounding errors of floating-point numbers on the limit itself.
  if (Math.abs(gap) <= ADAPTIVE_RULES.rateToleranceKg + 1e-9) return 'on_track';
  return gap > 0 ? 'too_fast' : 'too_slow';
}

export interface MaintenanceEstimate {
  /** Mean intake minus the energy stored as body mass, not smoothed nor rounded. */
  maintenanceKcal: number;
  /** Latest trend weight, base of the macros. */
  trendKg: number;
}

/** Over 21 days: 14 complete days and 8 weigh-ins. */
function frequentEstimate(
  days: readonly IntakeDay[],
  weighIns: readonly WeighInPoint[],
  lastDay: string,
): MaintenanceEstimate | null {
  const firstDay = addDays(lastDay, 1 - ADAPTIVE_RULES.windowDays);
  const inWindow = ({ date }: { date: string }) => date >= firstDay && date <= lastDay;
  const complete = days.filter((day) => inWindow(day) && isCompleteDay(day));
  const measured = dailyWeighIns(weighIns).filter(inWindow);
  // An older weigh-in, before a long break, says nothing about the start of the window.
  const recent = weighIns.filter(({ date }) => date >= addDays(firstDay, -6));
  const end = trendOn(recent, lastDay);
  const start = Array.from({ length: ADAPTIVE_RULES.windowDays }, (_, index) =>
    trendOn(recent, addDays(firstDay, index)),
  ).find((trend) => trend !== null);
  if (
    !start ||
    !end ||
    complete.length < ADAPTIVE_RULES.minCompleteDays ||
    measured.length < ADAPTIVE_RULES.minWeighIns
  ) {
    return null;
  }
  const elapsed = daysBetween(start.date, end.date);
  if (elapsed < ADAPTIVE_RULES.minTrendDays) return null;

  const meanIntake = complete.reduce((sum, { kcal }) => sum + kcal, 0) / complete.length;
  const storedKcal = ((end.weightKg - start.weightKg) * KCAL_PER_KG) / elapsed;
  return { maintenanceKcal: meanIntake - storedKcal, trendKg: end.weightKg };
}

/**
 * Weighed about once a week: slope of the line through up to 6 weeks of weigh-ins, with the same
 * share of complete days since the first of them (docs/adr/0008).
 */
function sparseEstimate(
  days: readonly IntakeDay[],
  weighIns: readonly WeighInPoint[],
  lastDay: string,
): MaintenanceEstimate | null {
  const line = weightLine(weighIns, lastDay);
  if (!line) return null;
  const complete = days.filter(
    (day) => day.date >= line.firstDate && day.date <= lastDay && isCompleteDay(day),
  );
  const { minCompleteDays, windowDays } = ADAPTIVE_RULES;
  const windowLength = daysBetween(line.firstDate, lastDay) + 1;
  if (complete.length * windowDays < windowLength * minCompleteDays) return null;
  const meanIntake = complete.reduce((sum, { kcal }) => sum + kcal, 0) / complete.length;
  return {
    maintenanceKcal: meanIntake - line.kgPerDay * KCAL_PER_KG,
    trendKg: line.weightOn(line.lastDate),
  };
}

/**
 * Maintenance measured up to `lastDay`: over 21 days when weighed often enough, else over up to 6
 * weeks. Null without enough data. Days not fully logged are left out of the mean intake.
 */
export function estimateMaintenance(
  days: readonly IntakeDay[],
  weighIns: readonly WeighInPoint[],
  lastDay: string,
): MaintenanceEstimate | null {
  return frequentEstimate(days, weighIns, lastDay) ?? sparseEstimate(days, weighIns, lastDay);
}

/** Half the previous maintenance, half the estimate, moving by 150 kcal at most, to 10 kcal. */
export function smoothMaintenance(previousKcal: number, estimateKcal: number): number {
  assertPositive('previousKcal', previousKcal);
  const { estimateWeight, maxWeeklyChangeKcal } = ADAPTIVE_RULES;
  const smoothed = roundToTen(previousKcal * (1 - estimateWeight) + estimateKcal * estimateWeight);
  return Math.min(
    previousKcal + maxWeeklyChangeKcal,
    Math.max(previousKcal - maxWeeklyChangeKcal, smoothed),
  );
}

export interface WeekTarget extends Macros {
  maintenanceKcal: number;
  /** Target of a rest day; the training bonus is added on training days. */
  targetKcal: number;
}

/** Settings of the "Objectifs" screen that make the target of a week. */
export interface TargetSettings {
  goalRateKgMonth: GoalRateKgPerMonth;
  proteinGPerKg: number;
  fatGPerKg: number;
}

/**
 * Target for a maintenance, a weight and the settings. Without any weight, the protein and fat of
 * the previous target stay.
 */
export function targetFromSettings(
  previous: Omit<WeekTarget, 'targetKcal' | 'carbsG'>,
  weightKg: number | null,
  { goalRateKgMonth, proteinGPerKg, fatGPerKg }: TargetSettings,
): WeekTarget {
  const { maintenanceKcal, proteinG, fatG } = previous;
  const targetKcal = roundToTen(maintenanceKcal + dailySurplusKcal(goalRateKgMonth));
  const wanted =
    weightKg === null
      ? { proteinG, fatG }
      : { proteinG: Math.round(proteinGPerKg * weightKg), fatG: Math.round(fatGPerKg * weightKg) };
  return { maintenanceKcal, targetKcal, ...fitMacros(targetKcal, wanted) };
}

export interface AdaptiveTargetInput extends TargetSettings {
  previous: WeekTarget;
  days: readonly IntakeDay[];
  weighIns: readonly WeighInPoint[];
  /** Last full day: the Sunday before the Monday of the new week. */
  lastDay: string;
}

export type AdaptiveTarget = WeekTarget & { status: RateStatus | 'insufficient_data' };

/**
 * Target of a new week (docs/SPEC.md section 6). As long as data is missing, the maintenance stays;
 * the rate, the g/kg and the latest weight still apply (docs/adr/0010).
 */
export function adaptiveTarget({
  previous,
  days,
  weighIns,
  lastDay,
  ...settings
}: AdaptiveTargetInput): AdaptiveTarget {
  const estimate = estimateMaintenance(days, weighIns, lastDay);
  const rate = weeklyRateKg(weighIns, lastDay);
  if (!estimate || rate === null) {
    const weightKg = currentTrend(weighIns, lastDay)?.weightKg ?? null;
    return { ...targetFromSettings(previous, weightKg, settings), status: 'insufficient_data' };
  }
  const maintenanceKcal = smoothMaintenance(previous.maintenanceKcal, estimate.maintenanceKcal);
  return {
    ...targetFromSettings({ ...previous, maintenanceKcal }, estimate.trendKg, settings),
    status: rateStatus(rate, settings.goalRateKgMonth),
  };
}
