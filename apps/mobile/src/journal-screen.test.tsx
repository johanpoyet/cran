import { fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import JournalScreen from './app/(tabs)/journal';
import DaySheet from './app/day/[date]';
import MealSheet from './app/meal/[type]';
import type { LocalDatabase } from './db/types';
import { setSession, signedIn } from './test/fake-auth-client';
import { createLocalDatabase } from './test/local-database';
import { insertProfile, insertWeekTarget, logMeal } from './test/targets';
import { addWeighIn } from './weight/weigh-ins';

jest.mock('./auth/client', () => jest.requireActual<object>('./test/fake-auth-client'));
jest.mock('expo-crypto', () => ({
  getRandomBytes: (count: number) =>
    Uint8Array.from({ length: count }, () => Math.floor(Math.random() * 256)),
}));
const mockDb: { current: LocalDatabase | null } = { current: null };
jest.mock('./db/client', () => ({
  get localDb() {
    return mockDb.current;
  },
}));

const userId = signedIn.data?.user.id ?? '';
// Saturday 26 December 2026.
const now = new Date(2026, 11, 26, 15);

let db: LocalDatabase;
beforeEach(async () => {
  jest.useFakeTimers({ now });
  db = await createLocalDatabase();
  mockDb.current = db;
});
afterEach(() => {
  jest.useRealTimers();
});

const button = (name: string | RegExp) => screen.getByRole('button', { name });

async function open() {
  setSession(signedIn);
  await renderRouter(
    {
      index: JournalScreen,
      'day/[date]': DaySheet,
      'meal/[type]': MealSheet,
      'entry/[id]': () => null,
    },
    { initialUrl: '/' },
  );
}

/** Returns the id of the dinner of Thursday 24. */
function fill() {
  insertProfile(db, userId);
  insertWeekTarget(db, userId, '2026-12-14', 2900);
  logMeal(db, userId, '2026-12-16', 2900);
  logMeal(db, userId, '2026-12-21', 2900);
  logMeal(db, userId, '2026-12-22', 2700);
  logMeal(db, userId, '2026-12-23', 3100);
  logMeal(db, userId, '2026-12-26', 700);
  return logMeal(db, userId, '2026-12-24', 2900, 'dinner');
}

describe('Journal (S7-6)', () => {
  it('is empty before the first meal', async () => {
    await open();
    expect(screen.getByText(/dès ton premier repas/)).toBeOnTheScreen();
    expect(button('Semaine précédente')).toBeDisabled();
    expect(button('Semaine suivante')).toBeDisabled();
  });

  it('reviews the week, without today', async () => {
    fill();
    await open();

    expect(screen.getByText('21 – 27 décembre')).toBeOnTheScreen();
    expect(screen.getByText(/^pointillés = cible 2\s900$/)).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Moyenne : 2\s900\skcal, 0 vs cible$/)).toBeOnTheScreen();
    expect(screen.getByLabelText('Dans la cible : 2 / 5 jours, ± 150 kcal')).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Protéines moy\. : 145\sg, objectif 150\sg$/)).toBeOnTheScreen();
    expect(screen.getByLabelText('Poids (tendance) : —, pas assez de pesées')).toBeOnTheScreen();
    expect(screen.getAllByTestId('day-bar')).toHaveLength(7);
    // Latest first; Sunday is still to come.
    expect(button(/^Samedi 26, 700\skcal · P 35\sg, En cours$/)).toBeOnTheScreen();
    expect(button('Vendredi 25, Rien de saisi, Vide')).toBeOnTheScreen();
    expect(button(/^Mercredi 23, .*, Au-dessus$/)).toBeOnTheScreen();
    expect(button(/^Mardi 22, .*, Sous la cible$/)).toBeOnTheScreen();
    expect(screen.queryByText('Dimanche 27')).toBeNull();
  });

  it('goes back to the first week logged, and no further', async () => {
    fill();
    await open();
    await fireEvent.press(button('Semaine précédente'));
    expect(screen.getByText('14 – 20 décembre')).toBeOnTheScreen();
    expect(button('Semaine précédente')).toBeDisabled();
    // Monday and Tuesday come before the first meal logged.
    expect(screen.getByLabelText(/^Dans la cible : 1 \/ 5 jours/)).toBeOnTheScreen();
    expect(screen.queryByText('Mardi 15')).toBeNull();
    await fireEvent.press(button('Semaine suivante'));
    expect(button('Semaine suivante')).toBeDisabled();
  });

  it('shows the rate of the weight with the week, the gain with the month', async () => {
    fill();
    for (let week = 0; week < 6; week++) {
      addWeighIn(db, userId, {
        weightKg: 68.6 - week * 0.25,
        measuredAt: new Date(2026, 11, 26 - 7 * week, 8),
      });
    }
    await open();
    expect(screen.getByLabelText('Poids (tendance) : +0,3 kg, Dans le rythme')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('tab', { name: 'Mois' }));
    expect(screen.getByLabelText('Poids (tendance) : +1 kg, objectif +1 kg')).toBeOnTheScreen();
  });

  it('shows the month as a calendar', async () => {
    fill();
    logMeal(db, userId, '2026-11-30', 2900);
    await open();
    await fireEvent.press(screen.getByRole('tab', { name: 'Mois' }));

    expect(screen.getByText('Décembre')).toBeOnTheScreen();
    expect(button(/^Lundi 21 décembre, 2\s900\skcal, Dans la cible$/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Jeudi 31 décembre/ })).toBeNull();
    expect(screen.getByLabelText('Jeudi 31 décembre')).toBeOnTheScreen();
    await fireEvent.press(button('Mois précédent'));
    expect(screen.getByText('Novembre')).toBeOnTheScreen();
    expect(button('Mois précédent')).toBeDisabled();
    await fireEvent.press(button('Mois suivant'));
    await fireEvent.press(screen.getByRole('tab', { name: 'Semaine' }));
    expect(screen.getByText('21 – 27 décembre')).toBeOnTheScreen();
  });

  it('opens a past day, then a meal to correct, without adding to it', async () => {
    const dinner = fill();
    await open();
    await fireEvent.press(button(/^Jeudi 24, /));

    expect(screen.getByRole('header', { name: 'Jeudi 24 décembre' })).toBeOnTheScreen();
    expect(screen.getByText(/^2\s900 sur 2\s900\skcal$/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Déjeuner/ })).toBeNull();
    await fireEvent.press(button(/^Dîner, 1 aliment/));

    expect(screen.getByRole('header', { name: 'Dîner' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Ajouter un aliment' })).toBeNull();
    await fireEvent.press(button(/^Repas \d+, /));
    expect(screen).toHavePathname(`/entry/${dinner}`);
  });
});
