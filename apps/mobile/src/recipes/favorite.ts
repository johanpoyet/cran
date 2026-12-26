import { and, desc, eq, isNotNull, isNull } from 'drizzle-orm';

import { notifyLocalChange } from '../db/changes';
import { newId } from '../db/id';
import * as schema from '../db/schema';
import type { LocalDatabase } from '../db/types';
import { readRecipes, type RecipeDetail } from './recipes';

function favoriteOf(userId: string, recipeId: string) {
  return and(
    eq(schema.favorites.userId, userId),
    eq(schema.favorites.recipeId, recipeId),
    isNull(schema.favorites.deletedAt),
  );
}

export function isFavoriteRecipe(db: LocalDatabase, userId: string, recipeId: string): boolean {
  return (
    db
      .select({ id: schema.favorites.id })
      .from(schema.favorites)
      .where(favoriteOf(userId, recipeId))
      .get() !== undefined
  );
}

/** Stars or unstars a recipe; unstarring deletes all its favourite rows (soft delete, synced). */
export function setFavoriteRecipe(
  db: LocalDatabase,
  userId: string,
  recipeId: string,
  favorite: boolean,
): void {
  const now = new Date();
  if (favorite) {
    if (isFavoriteRecipe(db, userId, recipeId)) return;
    db.insert(schema.favorites)
      .values({ id: newId(), userId, recipeId, createdAt: now, updatedAt: now })
      .run();
  } else {
    db.update(schema.favorites)
      .set({ deletedAt: now, updatedAt: now })
      .where(favoriteOf(userId, recipeId))
      .run();
  }
  notifyLocalChange();
}

/** Favourite recipes, most recently starred first (add sheet, "Favoris"). */
export function readFavoriteRecipes(db: LocalDatabase, userId: string): RecipeDetail[] {
  const rows = db
    .select({ recipeId: schema.favorites.recipeId })
    .from(schema.favorites)
    .where(
      and(
        eq(schema.favorites.userId, userId),
        isNull(schema.favorites.deletedAt),
        isNotNull(schema.favorites.recipeId),
      ),
    )
    .orderBy(desc(schema.favorites.createdAt))
    .all();
  // The same recipe starred twice (two offline devices) is shown once.
  const ids = [...new Set(rows.flatMap(({ recipeId }) => (recipeId ? [recipeId] : [])))];
  if (ids.length === 0) return [];
  const recipes = new Map(readRecipes(db, userId).map((recipe) => [recipe.id, recipe]));
  return ids.flatMap((id) => {
    const recipe = recipes.get(id);
    return recipe ? [recipe] : [];
  });
}
