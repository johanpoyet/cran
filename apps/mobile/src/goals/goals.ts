import {
  addDays,
  currentTrend,
  dailySurplusKcal,
  type GoalRateKgPerMonth,
  localDateKey,
  targetFromSettings,
  type TargetSettings,
  weekStart,
  type WeekTarget,
} from '@cran/shared';
import { and, desc, eq, isNull, lte } from 'drizzle-orm';

import { notifyLocalChange } from '../db/changes';
import * as schema from '../db/schema';
import type { LocalDatabase } from '../db/types';
import { recentWeighIns } from '../weight/recent';
import { readWeighIns } from '../weight/weigh-ins';

/** g/kg used by the target of a week, kept when they change during it. */
const MACROS_KEY = 'macros_in_force';

type MacroSettings = Pick<TargetSettings, 'proteinGPerKg' | 'fatGPerKg'>;

export interface Goals {
  settings: TargetSettings;
  trainingBonusKcal: number;
  trainingDays: number;
  /** Target in force this week. */
  current: WeekTarget;
  /** Target from next Monday when the settings changed this week, else null. */
  next: WeekTarget | null;
  /** Trend weight today, null before the first weigh-in. */
  weightKg: number | null;
  /** Weight the target shown was computed from. */
  baseKg: number | null;
}

const ownProfile = (userId: string) =>
  and(eq(schema.profiles.userId, userId), isNull(schema.profiles.deletedAt));

function readProfile(db: LocalDatabase, userId: string) {
  return db.select().from(schema.profiles).where(ownProfile(userId)).get();
}

function readCurrent(db: LocalDatabase, userId: string, today: string) {
  return db
    .select()
    .from(schema.weeklyTargets)
    .where(
      and(
        eq(schema.weeklyTargets.userId, userId),
        isNull(schema.weeklyTargets.deletedAt),
        lte(schema.weeklyTargets.weekStart, today),
      ),
    )
    .orderBy(desc(schema.weeklyTargets.weekStart))
    .get();
}

function readMacrosInForce(db: LocalDatabase, monday: string): MacroSettings | null {
  const row = db
    .select({ value: schema.localMeta.value })
    .from(schema.localMeta)
    .where(eq(schema.localMeta.key, MACROS_KEY))
    .get();
  if (!row) return null;
  const saved = JSON.parse(row.value) as MacroSettings & { weekStart: string };
  return saved.weekStart === monday ? saved : null;
}

/** Settings of "Objectifs" and their targets; null until the profile and a target are here. */
export function readGoals(db: LocalDatabase, userId: string, today: string): Goals | null {
  const profile = readProfile(db, userId);
  const row = readCurrent(db, userId, today);
  if (!profile || !row) return null;

  const { maintenanceKcal, targetKcal, proteinG, carbsG, fatG } = row;
  const current = { maintenanceKcal, targetKcal, proteinG, carbsG, fatG };
  const { proteinGPerKg, fatGPerKg, trainingBonusKcal, trainingDays } = profile;
  const settings: TargetSettings = {
    goalRateKgMonth: profile.goalRateKgMonth as GoalRateKgPerMonth,
    proteinGPerKg,
    fatGPerKg,
  };
  const weighIns = recentWeighIns(readWeighIns(db, userId), today);
  const weightKg = currentTrend(weighIns, today)?.weightKg ?? null;

  const inForce = readMacrosInForce(db, weekStart(today));
  const changed =
    targetKcal - maintenanceKcal !== dailySurplusKcal(settings.goalRateKgMonth) ||
    (inForce !== null &&
      (inForce.proteinGPerKg !== proteinGPerKg || inForce.fatGPerKg !== fatGPerKg));
  const next = changed ? targetFromSettings(current, weightKg, settings) : null;
  // The target of a week is made from the weight of the Sunday before; the first one, from the
  // weight given in the onboarding.
  const sunday = currentTrend(weighIns, addDays(row.weekStart, -1))?.weightKg ?? weightKg;
  return {
    settings,
    trainingBonusKcal,
    trainingDays,
    current,
    next,
    weightKg,
    baseKg: next ? weightKg : sunday,
  };
}

/** The sync sends the profile to the server, as for the other settings. */
function updateProfile(
  db: LocalDatabase,
  userId: string,
  change: Partial<typeof schema.profiles.$inferInsert>,
): void {
  db.update(schema.profiles)
    .set({ ...change, updatedAt: new Date() })
    .where(ownProfile(userId))
    .run();
  notifyLocalChange();
}

/** New rate, used by the target of next Monday (docs/adr/0010). */
export function setGoalRate(
  db: LocalDatabase,
  userId: string,
  goalRateKgMonth: GoalRateKgPerMonth,
): void {
  updateProfile(db, userId, { goalRateKgMonth });
}

/** New g/kg, used by the target of next Monday (docs/adr/0010). */
export function setMacros(
  db: LocalDatabase,
  userId: string,
  { proteinGPerKg, fatGPerKg }: MacroSettings,
  now = new Date(),
): void {
  const profile = readProfile(db, userId);
  if (!profile) return;
  const today = localDateKey(now);
  const monday = weekStart(today);
  // Without the target of this week yet, the new values are about to be used for it.
  const weekStarted = readCurrent(db, userId, today)?.weekStart === monday;
  if (weekStarted && !readMacrosInForce(db, monday)) {
    const value = JSON.stringify({
      weekStart: monday,
      proteinGPerKg: profile.proteinGPerKg,
      fatGPerKg: profile.fatGPerKg,
    });
    db.insert(schema.localMeta)
      .values({ key: MACROS_KEY, value })
      .onConflictDoUpdate({ target: schema.localMeta.key, set: { value } })
      .run();
  }
  updateProfile(db, userId, { proteinGPerKg, fatGPerKg });
}

/** Training days and bonus: they count from today, being added day by day. */
export function setTraining(
  db: LocalDatabase,
  userId: string,
  change: { trainingDays?: number; trainingBonusKcal?: number },
): void {
  updateProfile(db, userId, change);
}
