import { and, count, eq } from 'drizzle-orm';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import * as schema from '../db/schema';
import { EXPORT_COLUMNS, type ExportColumn } from '../export/csv';
import { buildTestApp } from '../test/app';
import { createTestDatabase, type TestDatabase } from '../test/database';
import { signUpUser } from '../test/session';

let database: TestDatabase;
let app: ReturnType<typeof buildTestApp>['app'];

beforeAll(async () => {
  database = await createTestDatabase();
  app = buildTestApp({ db: database.db }).app;
});

afterAll(async () => {
  await database.close();
});

const get = (path: string, cookie?: string) =>
  app.request(path, { headers: cookie ? { cookie } : {} });
const deleteMe = (cookie?: string) =>
  app.request('/v1/me', { method: 'DELETE', headers: cookie ? { cookie } : {} });

function id<T>(rows: T[]): T {
  const [row] = rows;
  if (!row) throw new Error('nothing inserted');
  return row;
}

/** One row in every table of a user, the foods and recipes used everywhere they can be. */
async function fill(userId: string, name: string) {
  const { db } = database;
  const loggedAt = new Date('2026-12-20T11:30:00Z');
  await db.insert(schema.profiles).values({
    userId,
    sex: 'male',
    birthYear: 2005,
    heightCm: 180,
    activityLevel: 3,
    goalRateKgMonth: 1,
    trainingDays: 0b0000101,
  });
  const values = { kcal100g: 162.5, protein100g: 6, carbs100g: 30, fat100g: 2 };
  const food = id(
    await db
      .insert(schema.foods)
      .values({ ownerId: userId, source: 'user', name: `Galette ${name}`, ...values })
      .returning(),
  );
  const recipe = id(
    await db
      .insert(schema.recipes)
      .values({ userId, name: `Curry ${name}`, servings: 4, notes: 'À congeler ; 3 jours' })
      .returning(),
  );
  const template = id(
    await db
      .insert(schema.mealTemplates)
      .values({ userId, name: `Midi ${name}`, mealType: 'lunch' })
      .returning(),
  );
  await db
    .insert(schema.foodPortions)
    .values({ ownerId: userId, foodId: food.id, label: '1 galette', grams: 80 });
  await db
    .insert(schema.recipeIngredients)
    .values({ userId, recipeId: recipe.id, foodId: food.id, grams: 200, position: 0 });
  await db.insert(schema.mealTemplateItems).values([
    { userId, templateId: template.id, foodId: food.id, grams: 80, position: 0 },
    { userId, templateId: template.id, recipeId: recipe.id, servings: 1, position: 1 },
  ]);
  await db.insert(schema.favorites).values([
    { userId, foodId: food.id },
    { userId, recipeId: recipe.id },
  ]);
  const entry = {
    userId,
    date: '2026-12-20',
    mealType: 'lunch',
    kcal: 130,
    proteinG: 4.8,
    carbsG: 24,
    fatG: 1.6,
    loggedAt,
  } as const;
  await db.insert(schema.logEntries).values([
    { ...entry, foodId: food.id, label: `Galette ${name}`, grams: 80 },
    { ...entry, label: `Effacé ${name}`, deletedAt: loggedAt },
  ]);
  await db.insert(schema.waterLogs).values({ userId, date: '2026-12-20', ml: 250 });
  await db.insert(schema.weighIns).values({
    userId,
    date: '2026-12-20',
    measuredAt: loggedAt,
    weightKg: 68.45,
    source: 'healthkit',
  });
  await db.insert(schema.measurements).values({ userId, date: '2026-12-20', armCm: 36.5 });
  await db.insert(schema.weeklyTargets).values({
    userId,
    weekStart: '2026-12-14',
    maintenanceKcal: 2650,
    targetKcal: 2900,
    proteinG: 150,
    carbsG: 381,
    fatG: 86,
    method: 'formula',
    status: 'insufficient_data',
  });
  return { food, recipe };
}

/** Rows of the file, as objects; good enough without quoted line breaks. */
function parse(csv: string) {
  const [header, ...lines] = csv.replace('\uFEFF', '').trimEnd().split('\r\n');
  expect(header).toBe(EXPORT_COLUMNS.join(';'));
  return lines.map((line) => {
    const cells = line.match(/("([^"]|"")*"|[^;]*)(;|$)/g) ?? [];
    return Object.fromEntries(
      EXPORT_COLUMNS.map((column, index) => [column, (cells[index] ?? '').replace(/;$/, '')]),
    ) as Record<ExportColumn, string>;
  });
}

const OWNED: [string, PgTable, PgColumn][] = [
  ['profiles', schema.profiles, schema.profiles.userId],
  ['foods', schema.foods, schema.foods.ownerId],
  ['food_portions', schema.foodPortions, schema.foodPortions.ownerId],
  ['recipes', schema.recipes, schema.recipes.userId],
  ['recipe_ingredients', schema.recipeIngredients, schema.recipeIngredients.userId],
  ['meal_templates', schema.mealTemplates, schema.mealTemplates.userId],
  ['meal_template_items', schema.mealTemplateItems, schema.mealTemplateItems.userId],
  ['favorites', schema.favorites, schema.favorites.userId],
  ['log_entries', schema.logEntries, schema.logEntries.userId],
  ['water_logs', schema.waterLogs, schema.waterLogs.userId],
  ['weigh_ins', schema.weighIns, schema.weighIns.userId],
  ['measurements', schema.measurements, schema.measurements.userId],
  ['weekly_targets', schema.weeklyTargets, schema.weeklyTargets.userId],
  ['session', schema.session, schema.session.userId],
  ['account', schema.account, schema.account.userId],
  ['user', schema.user, schema.user.id],
];

/** Tables that still hold rows of the user. */
async function tablesWith(userId: string) {
  const found: string[] = [];
  for (const [name, table, owner] of OWNED) {
    const [row] = await database.db.select({ rows: count() }).from(table).where(eq(owner, userId));
    if (row && row.rows > 0) found.push(name);
  }
  return found;
}

describe('GET /v1/export.csv', () => {
  it('gives every kind of data, without what was deleted', async () => {
    const alice = await signUpUser(app);
    await fill(alice.id, 'Alice');
    const res = await get('/v1/export.csv', alice.cookie);

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/csv; charset=utf-8');
    expect(res.headers.get('cache-control')).toBe('no-store');
    const csv = new TextDecoder('utf-8', { ignoreBOM: true }).decode(await res.arrayBuffer());
    expect(csv.startsWith('\uFEFFtype;')).toBe(true);
    const rows = parse(csv);
    const of = (type: string) => rows.filter((row) => row.type === type);

    expect(of('compte')).toContainEqual(
      expect.objectContaining({ nom: 'email', valeur: alice.email }),
    );
    expect(of('compte')).toContainEqual(
      expect.objectContaining({ nom: 'jours de séance', valeur: 'lundi, mercredi' }),
    );
    expect(of('journal')).toEqual([
      expect.objectContaining({
        date: '2026-12-20',
        horodatage_utc: '2026-12-20T11:30:00.000Z',
        repas: 'déjeuner',
        nom: 'Galette Alice',
        quantite_g: '80',
        proteines_g: '4,8',
      }),
    ]);
    expect(of('eau')).toMatchObject([{ eau_ml: '250' }]);
    expect(of('pesee')).toMatchObject([{ poids_kg: '68,45', details: 'Apple Santé' }]);
    expect(of('mensurations')).toMatchObject([{ bras_cm: '36,5', taille_cm: '' }]);
    expect(of('cible')).toMatchObject([{ date: '2026-12-14', kcal: '2900' }]);
    expect(of('aliment')).toMatchObject([{ nom: 'Galette Alice', kcal: '162,5' }]);
    expect(of('portion')).toMatchObject([{ groupe: 'Galette Alice', nom: '1 galette' }]);
    expect(of('recette')).toMatchObject([
      { nom: 'Curry Alice', details: '"À congeler ; 3 jours"' },
    ]);
    expect(of('ingredient')).toMatchObject([{ groupe: 'Curry Alice', nom: 'Galette Alice' }]);
    expect(of('modele')).toMatchObject([{ nom: 'Midi Alice', repas: 'déjeuner' }]);
    expect(of('element_modele').map(({ nom }) => nom)).toEqual(['Galette Alice', 'Curry Alice']);
    expect(
      of('favori')
        .map(({ nom }) => nom)
        .sort(),
    ).toEqual(['Curry Alice', 'Galette Alice']);
  });

  it('gives the account alone before the onboarding', async () => {
    const user = await signUpUser(app);
    const rows = parse(await (await get('/v1/export.csv', user.cookie)).text());
    expect(new Set(rows.map(({ type }) => type))).toEqual(new Set(['compte']));
  });

  it("never holds another user's data", async () => {
    const [alice, bob] = [await signUpUser(app), await signUpUser(app)];
    await fill(alice.id, 'Alice');
    await fill(bob.id, 'Bob');
    const csv = await (await get('/v1/export.csv', bob.cookie)).text();
    expect(csv).toContain('Bob');
    expect(csv).not.toContain('Alice');
    expect(csv).not.toContain(alice.email);
  });

  it('requires a session', async () => {
    expect((await get('/v1/export.csv')).status).toBe(401);
  });
});

describe('DELETE /v1/me', () => {
  it("deletes every row of the user and nothing of another's", async () => {
    const [alice, bob] = [await signUpUser(app), await signUpUser(app)];
    await fill(alice.id, 'Alice');
    await fill(bob.id, 'Bob');
    const all = OWNED.map(([name]) => name);
    expect(await tablesWith(alice.id)).toEqual(all);

    const res = await deleteMe(alice.cookie);

    expect(res.status).toBe(204);
    expect(await tablesWith(alice.id)).toEqual([]);
    expect(await tablesWith(bob.id)).toEqual(all);
    // The session ended with the account.
    expect((await get('/v1/me', alice.cookie)).status).toBe(401);
    expect((await get('/v1/me', bob.cookie)).status).toBe(200);
  });

  it("is not blocked by another user's row pointing at a food or a recipe", async () => {
    const [alice, bob] = [await signUpUser(app), await signUpUser(app)];
    const { food } = await fill(alice.id, 'Alice');
    const { recipe } = await fill(bob.id, 'Bob');
    await database.db.insert(schema.recipeIngredients).values({
      userId: bob.id,
      recipeId: recipe.id,
      foodId: food.id,
      grams: 10,
      position: 1,
    });
    expect((await deleteMe(alice.cookie)).status).toBe(204);
    expect(await tablesWith(alice.id)).toEqual([]);
    const left = await database.db
      .select()
      .from(schema.recipeIngredients)
      .where(and(eq(schema.recipeIngredients.recipeId, recipe.id)));
    expect(left).toHaveLength(1);
  });

  it('lets the same email sign up again, with an empty account', async () => {
    const user = await signUpUser(app);
    await deleteMe(user.cookie);
    const res = await app.request('/api/auth/sign-up/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: '', email: user.email, password: 'correct horse battery' }),
    });
    expect(res.status).toBe(200);
  });

  it('requires a session', async () => {
    expect((await deleteMe()).status).toBe(401);
  });
});
