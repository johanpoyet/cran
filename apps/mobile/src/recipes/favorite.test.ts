import * as schema from '../db/schema';
import type { LocalDatabase } from '../db/types';
import { createLocalDatabase } from '../test/local-database';
import { curry, foods } from '../test/recipes';
import { isFavoriteRecipe, readFavoriteRecipes, setFavoriteRecipe } from './favorite';
import { deleteRecipe, saveRecipe } from './recipes';

jest.mock('expo-crypto', () => ({
  getRandomBytes: (count: number) =>
    Uint8Array.from({ length: count }, () => Math.floor(Math.random() * 256)),
}));

const alice = '0192f0c0-0000-7000-8000-00000000a11c';
const bob = '0192f0c0-0000-7000-8000-000000000b0b';

let db: LocalDatabase;
let id: string;

const names = (userId: string) => readFavoriteRecipes(db, userId).map(({ name }) => name);

beforeEach(async () => {
  db = await createLocalDatabase();
  id = saveRecipe(db, alice, curry, foods);
});

describe('favourite recipes (S6-4)', () => {
  it('stars a recipe once, for its user only', () => {
    expect(isFavoriteRecipe(db, alice, id)).toBe(false);

    setFavoriteRecipe(db, alice, id, true);
    setFavoriteRecipe(db, alice, id, true);

    expect(db.select().from(schema.favorites).all()).toEqual([
      expect.objectContaining({ userId: alice, recipeId: id, foodId: null }),
    ]);
    expect(isFavoriteRecipe(db, alice, id)).toBe(true);
    expect(names(alice)).toEqual(['Poulet riz curry']);
    expect(isFavoriteRecipe(db, bob, id)).toBe(false);
    expect(names(bob)).toEqual([]);
  });

  it('unstars every row of the recipe with a soft delete', () => {
    // Starred on two offline phones.
    db.insert(schema.favorites)
      .values([
        { id: 'f1', userId: alice, recipeId: id },
        { id: 'f2', userId: alice, recipeId: id },
      ])
      .run();
    expect(names(alice)).toEqual(['Poulet riz curry']);

    setFavoriteRecipe(db, alice, id, false);

    expect(isFavoriteRecipe(db, alice, id)).toBe(false);
    expect(names(alice)).toEqual([]);
    const rows = db.select().from(schema.favorites).all();
    expect(rows.map(({ deletedAt }) => deletedAt)).toEqual([expect.any(Date), expect.any(Date)]);
  });

  it('lists the last starred first', () => {
    const other = saveRecipe(db, alice, { ...curry, name: 'Bowl bœuf' }, foods);
    db.insert(schema.favorites)
      .values([
        { id: 'f1', userId: alice, recipeId: id, createdAt: new Date(2026, 10, 1) },
        { id: 'f2', userId: alice, recipeId: other, createdAt: new Date(2026, 10, 2) },
      ])
      .run();

    expect(names(alice)).toEqual(['Bowl bœuf', 'Poulet riz curry']);
  });

  it('forgets the star of a deleted recipe', () => {
    setFavoriteRecipe(db, alice, id, true);

    deleteRecipe(db, alice, id);

    expect(names(alice)).toEqual([]);
    expect(db.select().from(schema.favorites).get()?.deletedAt).toBeInstanceOf(Date);
  });
});
