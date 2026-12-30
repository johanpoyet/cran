import type { MealType } from '@cran/shared';
import { and, asc, eq, inArray, isNull, or } from 'drizzle-orm';

import type { AppDatabase } from '../db/client';
import {
  account,
  favorites,
  foodPortions,
  foods,
  logEntries,
  mealTemplateItems,
  mealTemplates,
  measurements,
  profiles,
  recipeIngredients,
  recipes,
  user,
  verification,
  waterLogs,
  weeklyTargets,
  weighIns,
} from '../db/schema';
import type { ExportRow } from '../export/csv';

const MEALS: Record<MealType, string> = {
  breakfast: 'petit-déjeuner',
  lunch: 'déjeuner',
  snack: 'collation',
  dinner: 'dîner',
};
const DAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const STATUS = {
  on_track: 'dans le rythme',
  too_fast: 'trop rapide',
  too_slow: 'trop lent',
  insufficient_data: 'données insuffisantes',
};
const SOURCES = { manual: 'saisie', healthkit: 'Apple Santé', health_connect: 'Health Connect' };

/** Whole account of the session's user: export of its data, and deletion. */
export function createAccountRepository(db: AppDatabase) {
  async function settingRows(userId: string): Promise<ExportRow[]> {
    const [[owner], accounts, [profile]] = await Promise.all([
      db.select().from(user).where(eq(user.id, userId)),
      db.select({ provider: account.providerId }).from(account).where(eq(account.userId, userId)),
      db
        .select()
        .from(profiles)
        .where(and(eq(profiles.userId, userId), isNull(profiles.deletedAt))),
    ]);
    const setting = (nom: string, valeur: ExportRow['valeur']): ExportRow => ({
      type: 'compte',
      nom,
      valeur,
    });
    const rows = [
      setting('email', owner?.email),
      setting('nom', owner?.name),
      setting('créé le', owner?.createdAt),
      setting('connexion', accounts.map(({ provider }) => provider).join(', ')),
    ];
    if (!profile) return rows;
    const reminder = ({ enabled, time }: { enabled: boolean; time: string }) =>
      `${time} (${enabled ? 'activé' : 'désactivé'})`;
    return [
      ...rows,
      setting('accord données de santé', profile.healthDataConsentAt),
      setting('sexe', profile.sex === 'male' ? 'homme' : 'femme'),
      setting('année de naissance', profile.birthYear),
      setting('taille (cm)', profile.heightCm),
      setting('niveau d’activité (1 à 5)', profile.activityLevel),
      setting('rythme (kg par mois)', profile.goalRateKgMonth),
      setting('protéines (g par kg)', profile.proteinGPerKg),
      setting('lipides (g par kg)', profile.fatGPerKg),
      setting('bonus jour de séance (kcal)', profile.trainingBonusKcal),
      setting(
        'jours de séance',
        DAYS.filter((_, day) => (profile.trainingDays & (1 << day)) !== 0).join(', '),
      ),
      setting('objectif d’eau (ml)', profile.waterGoalMl),
      setting('rappel repas', reminder(profile.reminders.meal)),
      setting('rappel pesée', reminder(profile.reminders.weighIn)),
      setting('bilan du dimanche', reminder(profile.reminders.weeklyReview)),
    ];
  }

  /** Every row the user has not deleted, by kind then by date. */
  async function exportRows(userId: string): Promise<ExportRow[]> {
    const [
      settings,
      entries,
      water,
      weights,
      measures,
      targets,
      ownFoods,
      portions,
      ownRecipes,
      ingredients,
      templates,
      items,
      favourites,
    ] = await Promise.all([
      settingRows(userId),
      db
        .select()
        .from(logEntries)
        .where(and(eq(logEntries.userId, userId), isNull(logEntries.deletedAt)))
        .orderBy(asc(logEntries.date), asc(logEntries.loggedAt)),
      db
        .select()
        .from(waterLogs)
        .where(and(eq(waterLogs.userId, userId), isNull(waterLogs.deletedAt)))
        .orderBy(asc(waterLogs.date), asc(waterLogs.createdAt)),
      db
        .select()
        .from(weighIns)
        .where(and(eq(weighIns.userId, userId), isNull(weighIns.deletedAt)))
        .orderBy(asc(weighIns.measuredAt)),
      db
        .select()
        .from(measurements)
        .where(and(eq(measurements.userId, userId), isNull(measurements.deletedAt)))
        .orderBy(asc(measurements.date)),
      db
        .select()
        .from(weeklyTargets)
        .where(and(eq(weeklyTargets.userId, userId), isNull(weeklyTargets.deletedAt)))
        .orderBy(asc(weeklyTargets.weekStart)),
      db
        .select()
        .from(foods)
        .where(and(eq(foods.ownerId, userId), isNull(foods.deletedAt)))
        .orderBy(asc(foods.name)),
      db
        .select({ portion: foodPortions, food: foods.name })
        .from(foodPortions)
        .innerJoin(foods, eq(foods.id, foodPortions.foodId))
        .where(and(eq(foodPortions.ownerId, userId), isNull(foodPortions.deletedAt)))
        .orderBy(asc(foods.name)),
      db
        .select()
        .from(recipes)
        .where(and(eq(recipes.userId, userId), isNull(recipes.deletedAt)))
        .orderBy(asc(recipes.name)),
      db
        .select({ ingredient: recipeIngredients, recipe: recipes.name, food: foods.name })
        .from(recipeIngredients)
        .innerJoin(recipes, eq(recipes.id, recipeIngredients.recipeId))
        .innerJoin(foods, eq(foods.id, recipeIngredients.foodId))
        .where(
          and(
            eq(recipeIngredients.userId, userId),
            isNull(recipeIngredients.deletedAt),
            isNull(recipes.deletedAt),
          ),
        )
        .orderBy(asc(recipes.name), asc(recipes.id), asc(recipeIngredients.position)),
      db
        .select()
        .from(mealTemplates)
        .where(and(eq(mealTemplates.userId, userId), isNull(mealTemplates.deletedAt)))
        .orderBy(asc(mealTemplates.name)),
      db
        .select({
          item: mealTemplateItems,
          template: mealTemplates.name,
          food: foods.name,
          recipe: recipes.name,
        })
        .from(mealTemplateItems)
        .innerJoin(mealTemplates, eq(mealTemplates.id, mealTemplateItems.templateId))
        .leftJoin(foods, eq(foods.id, mealTemplateItems.foodId))
        .leftJoin(recipes, eq(recipes.id, mealTemplateItems.recipeId))
        .where(
          and(
            eq(mealTemplateItems.userId, userId),
            isNull(mealTemplateItems.deletedAt),
            isNull(mealTemplates.deletedAt),
          ),
        )
        .orderBy(asc(mealTemplates.name), asc(mealTemplates.id), asc(mealTemplateItems.position)),
      db
        .select({ food: foods.name, brand: foods.brand, recipe: recipes.name })
        .from(favorites)
        .leftJoin(foods, eq(foods.id, favorites.foodId))
        .leftJoin(recipes, eq(recipes.id, favorites.recipeId))
        .where(and(eq(favorites.userId, userId), isNull(favorites.deletedAt))),
    ]);

    return [
      ...settings,
      ...entries.map((entry) => ({
        type: 'journal',
        date: entry.date,
        horodatage_utc: entry.loggedAt,
        repas: MEALS[entry.mealType],
        nom: entry.label,
        portion: entry.portionLabel,
        quantite_g: entry.grams,
        parts: entry.servings,
        kcal: entry.kcal,
        proteines_g: entry.proteinG,
        glucides_g: entry.carbsG,
        lipides_g: entry.fatG,
      })),
      ...water.map(({ date, createdAt, ml }) => ({
        type: 'eau',
        date,
        horodatage_utc: createdAt,
        eau_ml: ml,
      })),
      ...weights.map((weighIn) => ({
        type: 'pesee',
        date: weighIn.date,
        horodatage_utc: weighIn.measuredAt,
        poids_kg: weighIn.weightKg,
        details: SOURCES[weighIn.source],
      })),
      ...measures.map((measure) => ({
        type: 'mensurations',
        date: measure.date,
        bras_cm: measure.armCm,
        poitrine_cm: measure.chestCm,
        taille_cm: measure.waistCm,
        cuisse_cm: measure.thighCm,
      })),
      ...targets.map((target) => ({
        type: 'cible',
        date: target.weekStart,
        nom: 'cible de la semaine',
        kcal: target.targetKcal,
        proteines_g: target.proteinG,
        glucides_g: target.carbsG,
        lipides_g: target.fatG,
        details: `maintien ${String(target.maintenanceKcal)} kcal, ${STATUS[target.status]}`,
      })),
      ...ownFoods.map((food) => ({
        type: 'aliment',
        nom: food.name,
        marque: food.brand,
        quantite_g: 100,
        kcal: food.kcal100g,
        proteines_g: food.protein100g,
        glucides_g: food.carbs100g,
        lipides_g: food.fat100g,
        fibres_g: food.fiber100g,
        sel_g: food.salt100g,
        details: food.sourceRef ? `code-barres ${food.sourceRef}` : null,
      })),
      ...portions.map(({ portion, food }) => ({
        type: 'portion',
        groupe: food,
        nom: portion.label,
        quantite_g: portion.grams,
      })),
      ...ownRecipes.map((recipe) => ({
        type: 'recette',
        nom: recipe.name,
        parts: recipe.servings,
        quantite_g: recipe.cookedWeightG,
        valeur: recipe.category,
        details: recipe.notes,
      })),
      ...ingredients.map(({ ingredient, recipe, food }) => ({
        type: 'ingredient',
        groupe: recipe,
        nom: food,
        quantite_g: ingredient.grams,
        details: ingredient.isRaw ? 'cru' : 'cuit',
      })),
      ...templates.map((template) => ({
        type: 'modele',
        nom: template.name,
        repas: template.mealType && MEALS[template.mealType],
      })),
      ...items.map(({ item, template, food, recipe }) => ({
        type: 'element_modele',
        groupe: template,
        nom: food ?? recipe,
        quantite_g: item.grams,
        parts: item.servings,
      })),
      ...favourites.map(({ food, brand, recipe }) => ({
        type: 'favori',
        nom: food ?? recipe,
        marque: brand,
      })),
    ];
  }

  /**
   * Deletes the user and every row of theirs, sessions included, for good. The rows that keep a
   * food or a recipe from being deleted go first; the others follow the user by cascade.
   */
  async function remove(userId: string): Promise<void> {
    await db.transaction(async (tx) => {
      const [owner] = await tx
        .select({ email: user.email })
        .from(user)
        .where(eq(user.id, userId))
        .for('update');
      if (!owner) return;
      const ownFoods = tx.select({ id: foods.id }).from(foods).where(eq(foods.ownerId, userId));
      const ownRecipes = tx
        .select({ id: recipes.id })
        .from(recipes)
        .where(eq(recipes.userId, userId));
      // Nobody else should point at them, but a single such row would block the deletion.
      await tx
        .delete(mealTemplateItems)
        .where(
          or(
            eq(mealTemplateItems.userId, userId),
            inArray(mealTemplateItems.foodId, ownFoods),
            inArray(mealTemplateItems.recipeId, ownRecipes),
          ),
        );
      await tx
        .delete(recipeIngredients)
        .where(
          or(eq(recipeIngredients.userId, userId), inArray(recipeIngredients.foodId, ownFoods)),
        );
      await tx.delete(verification).where(eq(verification.identifier, owner.email));
      await tx.delete(user).where(eq(user.id, userId));
    });
  }

  return { exportRows, remove };
}

export type AccountRepository = ReturnType<typeof createAccountRepository>;
