import { act, fireEvent, screen } from '@testing-library/react-native';
import { eq } from 'drizzle-orm';
import { renderRouter } from 'expo-router/testing-library';

import ProfileScreen from './app/(tabs)/profile';
import BonusSheet from './app/goals/bonus';
import MacrosSheet from './app/goals/macros';
import * as schema from './db/schema';
import type { LocalDatabase } from './db/types';
import { readGoals, setMacros } from './goals/goals';
import { setSession, signedIn } from './test/fake-auth-client';
import { createLocalDatabase } from './test/local-database';
import { insertProfile, insertWeekTarget } from './test/targets';
import { addWeighIn } from './weight/weigh-ins';

jest.mock('./auth/client', () => jest.requireActual<object>('./test/fake-auth-client'));
jest.mock('expo-crypto', () => ({
  getRandomBytes: (count: number) =>
    Uint8Array.from({ length: count }, () => Math.floor(Math.random() * 256)),
}));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light' },
}));
const mockDb: { current: LocalDatabase | null } = { current: null };
jest.mock('./db/client', () => ({
  get localDb() {
    return mockDb.current;
  },
}));

const userId = signedIn.data?.user.id ?? '';
// Wednesday; the week started on Monday 21 December.
const today = new Date(2026, 11, 23, 10);
let db: LocalDatabase;

beforeEach(async () => {
  jest.useFakeTimers({ now: today, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  db = await createLocalDatabase();
  mockDb.current = db;
  insertProfile(db, userId, { trainingDays: 0b0000101 });
  insertWeekTarget(db, userId, '2026-12-21', 2900);
  addWeighIn(db, userId, { weightKg: 68.4, measuredAt: new Date(2026, 11, 20, 8) });
});
afterEach(() => {
  jest.useRealTimers();
});

async function open() {
  setSession(signedIn);
  await renderRouter(
    { index: ProfileScreen, 'goals/macros': MacrosSheet, 'goals/bonus': BonusSheet },
    { initialUrl: '/' },
  );
  await act(() => Promise.resolve());
}
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const profile = () => db.select().from(schema.profiles).get();
const goals = () => readGoals(db, userId, '2026-12-23');

describe('Objectifs (S8-3)', () => {
  it('shows the target of the week, its macros and the training days', async () => {
    await open();
    expect(screen.getByRole('radio', { name: '+1 kg par mois' })).toBeChecked();
    expect(screen.getByLabelText('Maintien estimé : 2 650 kcal')).toBeOnTheScreen();
    expect(screen.getByLabelText('Surplus : +250 kcal')).toBeOnTheScreen();
    expect(screen.getByLabelText('Cible quotidienne : 2 900 kcal')).toBeOnTheScreen();
    expect(screen.getByText('base 68,4 kg')).toBeOnTheScreen();
    expect(button('Protéines, 2,2 g / kg : 150 g')).toBeOnTheScreen();
    expect(button('Lipides, 1,25 g / kg : 86 g')).toBeOnTheScreen();
    expect(screen.getByLabelText('Glucides, le reste des calories : 381 g')).toBeOnTheScreen();
    expect(screen.getByText('21 % protéines · 52 % glucides · 27 % lipides')).toBeOnTheScreen();
    expect(screen.getByRole('checkbox', { name: 'Lundi' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Mardi' })).not.toBeChecked();
    expect(screen.queryByText(/lundi prochain/)).toBeNull();
  });

  it('announces a new rate for Monday, without changing this week', async () => {
    db.delete(schema.pendingChanges).run();
    await open();
    await fireEvent.press(screen.getByRole('radio', { name: '+1,5 kg par mois' }));

    expect(profile()?.goalRateKgMonth).toBe(1.5);
    expect(screen.getByLabelText('Cible quotidienne : 3 030 kcal')).toBeOnTheScreen();
    expect(screen.getByText(/Cette semaine, ta cible reste à 2 900 kcal/)).toBeOnTheScreen();
    expect(db.select().from(schema.weeklyTargets).all()).toMatchObject([{ targetKcal: 2900 }]);
    expect(db.select().from(schema.pendingChanges).all()).toMatchObject([
      { tableName: 'profiles' },
    ]);

    await fireEvent.press(screen.getByRole('radio', { name: '+1 kg par mois' }));
    expect(screen.queryByText(/lundi prochain/)).toBeNull();
  });

  it('changes the macros per kilo, for Monday too', async () => {
    await open();
    await fireEvent.press(button('Modifier les macros'));
    expect(button('Enregistrer')).toBeDisabled();
    await fireEvent.press(button('Plus de protéines'));
    await fireEvent.press(button('Moins de lipides'));
    expect(screen.getByText('157 g par jour')).toBeOnTheScreen();
    expect(screen.getByText('82 g par jour')).toBeOnTheScreen();
    expect(
      screen.getByText('Il reste 383 g de glucides pour atteindre 2 900 kcal.'),
    ).toBeOnTheScreen();
    await fireEvent.press(button('Enregistrer'));

    expect(profile()).toMatchObject({ proteinGPerKg: 2.3, fatGPerKg: 1.2 });
    expect(button('Protéines, 2,3 g / kg : 157 g')).toBeOnTheScreen();
    expect(screen.getByText(/Cette semaine : 150 g de protéines/)).toBeOnTheScreen();
    // The calories do not change: nothing to announce about them.
    expect(screen.queryByText(/ta cible reste/)).toBeNull();
  });

  it('refuses protein and fat over the target', async () => {
    db.update(schema.weeklyTargets).set({ maintenanceKcal: 1300, targetKcal: 1550 }).run();
    db.update(schema.profiles).set({ proteinGPerKg: 3.4, fatGPerKg: 1 }).run();
    await open();
    await fireEvent.press(button('Modifier les macros'));
    await fireEvent.press(button('Plus de protéines'));
    expect(button('Enregistrer')).toBeDisabled();
    expect(screen.getByText(/C’est trop pour 1 550 kcal/)).toBeOnTheScreen();
  });

  it('changes the training days and the bonus from today', async () => {
    await open();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Mardi' }));
    expect(profile()?.trainingDays).toBe(0b0000111);

    await fireEvent.press(button(/^Cibles jour d’entraînement/));
    await fireEvent.press(button('50 kcal de plus'));
    expect(screen.getByText('soit 50 g de glucides en plus')).toBeOnTheScreen();
    await fireEvent.press(button('Enregistrer'));
    expect(profile()?.trainingBonusKcal).toBe(200);
    expect(screen.getByText('+200 kcal en glucides les jours de séance')).toBeOnTheScreen();

    const toggle = () => screen.getByRole('switch', { name: 'Cibles jour d’entraînement' });
    await fireEvent(toggle(), 'valueChange', false);
    expect(profile()?.trainingBonusKcal).toBe(0);
    expect(screen.getByText('La même cible tous les jours')).toBeOnTheScreen();
    await fireEvent(toggle(), 'valueChange', true);
    expect(profile()?.trainingBonusKcal).toBe(150);
  });

  it('asks for the days when none is chosen', async () => {
    db.update(schema.profiles).set({ trainingDays: 0 }).run();
    await open();
    expect(screen.getByText('Choisis tes jours de séance.')).toBeOnTheScreen();
  });
});

describe('readGoals', () => {
  it('has nothing to show before the profile and a target', async () => {
    db.delete(schema.weeklyTargets).run();
    expect(goals()).toBeNull();
    db = await createLocalDatabase();
    expect(goals()).toBeNull();
  });

  it('no longer announces the change once the next week has started', () => {
    setMacros(db, userId, { proteinGPerKg: 2, fatGPerKg: 1.25 }, today);
    expect(goals()?.next).toMatchObject({ proteinG: 137, fatG: 86 });
    insertWeekTarget(db, userId, '2026-12-28', 2900);
    expect(readGoals(db, userId, '2026-12-28')?.next).toBeNull();
  });

  it('forgets a change undone during the week', () => {
    setMacros(db, userId, { proteinGPerKg: 2, fatGPerKg: 1.25 }, today);
    setMacros(db, userId, { proteinGPerKg: 1.8, fatGPerKg: 1 }, today);
    setMacros(db, userId, { proteinGPerKg: 2.2, fatGPerKg: 1.25 }, today);
    expect(goals()?.next).toBeNull();
  });

  it('announces nothing while the target of the week is still to be made', () => {
    db.update(schema.weeklyTargets).set({ weekStart: '2026-12-14' }).run();
    setMacros(db, userId, { proteinGPerKg: 2, fatGPerKg: 1.25 }, today);
    expect(goals()?.next).toBeNull();
  });

  it('works without any weigh-in', () => {
    db.delete(schema.weighIns).where(eq(schema.weighIns.userId, userId)).run();
    expect(goals()).toMatchObject({ weightKg: null, baseKg: null, next: null });
  });
});
