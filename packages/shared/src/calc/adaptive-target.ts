import { assertPositive } from './assert';
import { DAYS_PER_MONTH, KCAL_PER_KG } from './constants';
import { dailySurplusKcal } from './energy';
import { macrosForTarget } from './macros';
import { roundToTen } from './rounding';
import { dailyWeighIns, trendOn, weeklyRateKg, type WeighInPoint } from './trend';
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
export function weeklyGoalKg(rateKgPerMonth: GoalRateKgPerMonth): number {
  return (rateKgPerMonth * 7) / DAYS_PER_MONTH;
}

/** On track within ±0.1 kg per week of the goal. */
export function rateStatus(rateKgPerWeek: number, goal: GoalRateKgPerMonth): RateStatus {
  const gap = rateKgPerWeek - weeklyGoalKg(goal);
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

/**
 * Maintenance measured over the 21 days ending on `lastDay`, null without enough data: 14 complete
 * days and 8 weigh-ins. Days not fully logged are left out of the mean intake.
 */
export function estimateMaintenance(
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

export interface AdaptiveTargetInput {
  previous: WeekTarget;
  days: readonly IntakeDay[];
  weighIns: readonly WeighInPoint[];
  /** Last full day: the Sunday before the Monday of the new week. */
  lastDay: string;
  goalRateKgMonth: GoalRateKgPerMonth;
  proteinGPerKg: number;
  fatGPerKg: number;
}

export type AdaptiveTarget = WeekTarget & { status: RateStatus | 'insufficient_data' };

/** Target of a new week (docs/SPEC.md section 6): unchanged as long as data is missing. */
export function adaptiveTarget({
  previous,
  days,
  weighIns,
  lastDay,
  goalRateKgMonth,
  proteinGPerKg,
  fatGPerKg,
}: AdaptiveTargetInput): AdaptiveTarget {
  const estimate = estimateMaintenance(days, weighIns, lastDay);
  const rate = weeklyRateKg(weighIns, lastDay);
  if (!estimate || rate === null) {
    const { maintenanceKcal, targetKcal, proteinG, carbsG, fatG } = previous;
    return { maintenanceKcal, targetKcal, proteinG, carbsG, fatG, status: 'insufficient_data' };
  }
  const maintenanceKcal = smoothMaintenance(previous.maintenanceKcal, estimate.maintenanceKcal);
  const targetKcal = roundToTen(maintenanceKcal + dailySurplusKcal(goalRateKgMonth));
  return {
    maintenanceKcal,
    targetKcal,
    ...macrosForTarget({ targetKcal, weightKg: estimate.trendKg, proteinGPerKg, fatGPerKg }),
    status: rateStatus(rate, goalRateKgMonth),
  };
}
