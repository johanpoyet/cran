import { act, fireEvent, screen } from '@testing-library/react-native';
import { type Href, router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Alert } from 'react-native';

import WeightScreen from './app/(tabs)/weight';
import WeighInSheet from './app/weigh-in';
import type { LocalDatabase } from './db/types';
import { healthAvailable, readHealthWeights } from './health/client';
import { setSession, signedIn } from './test/fake-auth-client';
import { createLocalDatabase } from './test/local-database';
import { insertProfile, insertWeekTarget } from './test/targets';
import { addWeighIn, readWeighIns } from './weight/weigh-ins';

jest.mock('./auth/client', () => jest.requireActual<object>('./test/fake-auth-client'));
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: () => Promise.resolve('ab'.repeat(32)),
  getRandomBytes: (count: number) =>
    Uint8Array.from({ length: count }, () => Math.floor(Math.random() * 256)),
}));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light' },
}));
// The screens use a real local database (sql.js), created for each test.
const mockDb: { current: LocalDatabase | null } = { current: null };
jest.mock('./db/client', () => ({
  get localDb() {
    return mockDb.current;
  },
}));

const userId = signedIn.data?.user.id ?? '';
const now = new Date(2026, 11, 26, 7, 52);

let db: LocalDatabase;

beforeEach(async () => {
  jest.restoreAllMocks();
  jest.useFakeTimers({ now });
  jest.mocked(healthAvailable).mockReturnValue(false);
  jest.mocked(readHealthWeights).mockResolvedValue([]);
  db = await createLocalDatabase();
  mockDb.current = db;
});

afterEach(() => {
  jest.useRealTimers();
});

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const weight = () => screen.getByLabelText('Poids en kg');
const saved = () => readWeighIns(db, userId);

async function open(url?: Href) {
  setSession(signedIn);
  await renderRouter({ index: WeightScreen, 'weigh-in': WeighInSheet }, { initialUrl: '/' });
  if (url) {
    await act(() => {
      router.push(url);
    });
  }
}

describe('Pesées (S7-1)', () => {
  it('adds a weigh-in of now', async () => {
    await open();
    expect(screen.getByText(/Ajoute ta première pesée/)).toBeOnTheScreen();

    await fireEvent.press(button('Ajouter une pesée'));
    expect(button('Enregistrer')).toBeDisabled();
    await fireEvent.changeText(weight(), '68,6');
    await fireEvent.press(button('Enregistrer'));

    expect(screen).toHavePathname('/');
    expect(saved()).toEqual([
      expect.objectContaining({ weightKg: 68.6, date: '2026-12-26', measuredAt: now }),
    ]);
    expect(screen.getByText('Aujourd’hui · 7h52')).toBeOnTheScreen();
  });

  it('adds a forgotten weigh-in on an earlier day', async () => {
    addWeighIn(db, userId, { weightKg: 68.2, measuredAt: new Date(2026, 11, 20, 8) });
    await open('/weigh-in');

    expect(screen.getByText(/Dernière pesée : 68,2/)).toBeOnTheScreen();
    expect(button('Jour suivant')).toBeDisabled();
    await fireEvent.press(button('Jour précédent'));
    expect(screen.getByText('Hier')).toBeOnTheScreen();
    await fireEvent.press(button('Jour précédent'));
    expect(screen.getByText('Jeudi 24 décembre')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Heure'), '8:15');
    await fireEvent.changeText(weight(), '68.4');
    await fireEvent.press(button('Enregistrer'));

    expect(saved()[0]).toMatchObject({
      weightKg: 68.4,
      date: '2026-12-24',
      measuredAt: new Date(2026, 11, 24, 8, 15),
    });
  });

  it('refuses a wrong weight, a wrong time and a time to come', async () => {
    await open('/weigh-in');

    await fireEvent.changeText(weight(), '686');
    await fireEvent.press(button('Enregistrer'));
    expect(screen.getByText('Le poids doit être compris entre 30 et 250 kg.')).toBeOnTheScreen();

    await fireEvent.changeText(weight(), '68,6');
    await fireEvent.changeText(screen.getByLabelText('Heure'), 'midi');
    await fireEvent.press(button('Enregistrer'));
    expect(screen.getByText('Écris l’heure comme 7h52.')).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText('Heure'), '23h00');
    await fireEvent.press(button('Enregistrer'));
    expect(screen.getByText('Cette heure n’est pas encore passée.')).toBeOnTheScreen();
    expect(saved()).toEqual([]);
  });

  it('changes a weigh-in touched in the list, keeping its moment', async () => {
    const measuredAt = new Date(2026, 11, 25, 8, 5, 42);
    addWeighIn(db, userId, { weightKg: 68.45, measuredAt });
    await open();

    await fireEvent.press(button(/^Hier · 8h05/));
    expect(screen.getByRole('header', { name: 'Modifier la pesée' })).toBeOnTheScreen();
    expect(weight()).toHaveDisplayValue('68,45');
    expect(button('Enregistrer')).toBeDisabled();
    await fireEvent.changeText(weight(), '68,3');
    await fireEvent.press(button('Enregistrer'));

    expect(saved()).toEqual([expect.objectContaining({ weightKg: 68.3, measuredAt })]);
  });

  it('deletes a weigh-in after a confirmation', async () => {
    addWeighIn(db, userId, { weightKg: 68.6, measuredAt: now });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await open();
    await fireEvent.press(button(/^Aujourd’hui · 7h52/));

    await fireEvent.press(button('Supprimer la pesée'));
    expect(saved()).toHaveLength(1);
    await act(() => {
      alert.mock.calls[0]?.[2]?.find(({ style }) => style === 'destructive')?.onPress?.();
    });

    expect(saved()).toEqual([]);
    expect(screen).toHavePathname('/');
  });

  it('shows the weigh-ins 30 at a time, with the year of the older ones', async () => {
    for (let day = 1; day <= 31; day++) {
      addWeighIn(db, userId, { weightKg: 65, measuredAt: new Date(2025, 9, day, 8) });
    }
    await open();

    expect(screen.getByText('Vendredi 31 octobre 2025 · 8h00')).toBeOnTheScreen();
    expect(screen.queryByText('Mercredi 1 octobre 2025 · 8h00')).toBeNull();
    await fireEvent.press(button('Voir plus de pesées'));
    expect(screen.getByText('Mercredi 1 octobre 2025 · 8h00')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Voir plus de pesées' })).toBeNull();
  });

  it('says when the weigh-in no longer exists', async () => {
    await open({ pathname: '/weigh-in', params: { id: 'gone' } });
    expect(screen.getByText('Cette pesée n’existe plus.')).toBeOnTheScreen();
  });
});

describe('Apple Santé (S7-2)', () => {
  const importButton = () => screen.queryByRole('button', { name: 'Importer depuis Apple Santé' });

  it('imports the weights from the card, which then goes away', async () => {
    jest.mocked(healthAvailable).mockReturnValue(true);
    jest
      .mocked(readHealthWeights)
      .mockResolvedValue([{ uuid: 'A', weightKg: 68.6, measuredAt: now }]);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await open();

    await fireEvent.press(button('Importer depuis Apple Santé'));

    expect(await screen.findByText('Aujourd’hui · 7h52')).toBeOnTheScreen();
    expect(alert).toHaveBeenCalledWith('Apple Santé est relié', '1 pesée importée.');
    expect(importButton()).toBeNull();
  });

  it('explains where to allow the reading when nothing is found', async () => {
    jest.mocked(healthAvailable).mockReturnValue(true);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await open();

    await fireEvent.press(button('Importer depuis Apple Santé'));

    expect(alert).toHaveBeenCalledWith(
      'Aucune pesée trouvée',
      expect.stringContaining('puis active Poids'),
    );
  });

  it('says when Apple Health cannot be read', async () => {
    jest.mocked(healthAvailable).mockReturnValue(true);
    jest.mocked(readHealthWeights).mockRejectedValue(new Error('Health'));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await open();

    await fireEvent.press(button('Importer depuis Apple Santé'));

    expect(alert).toHaveBeenCalledWith('Import impossible', expect.any(String));
  });

  it('is not offered without Apple Health', async () => {
    await open();
    expect(importButton()).toBeNull();
  });
});

describe('Tendance et objectif adaptatif (S7-4)', () => {
  /** Weighed every morning of the last `days` days, up to today. */
  function weighDaily(days: number, perDayKg: number) {
    for (let back = 0; back < days; back++) {
      addWeighIn(db, userId, {
        weightKg: 68.6 - back * perDayKg,
        measuredAt: new Date(2026, 11, 26 - back, 7, 30),
      });
    }
  }

  it('shows the trend, the rate against the goal and the curve', async () => {
    insertProfile(db, userId);
    insertWeekTarget(db, userId, '2026-12-14', 2900);
    weighDaily(30, 0.04);
    await open();

    expect(screen.getByText('Tendance (moyenne 7 j)')).toBeOnTheScreen();
    // The trend, and the two weigh-ins next to it in the list.
    expect(screen.getAllByText('68,5 kg')).toHaveLength(3);
    expect(screen.getByText('+0,28 kg / semaine · objectif +0,23')).toBeOnTheScreen();
    expect(screen.getByText('Dans le rythme')).toBeOnTheScreen();
    expect(
      screen.getByRole('image', { name: /^Courbe sur 3 mois, tendance de 67,4\skg à 68,5\skg/ }),
    ).toBeOnTheScreen();
    // Weighed for 30 days only: the curve starts there.
    expect(screen.getByText('27 nov.')).toBeOnTheScreen();
    expect(screen.getByText('26 déc.')).toBeOnTheScreen();
  });

  it.each([
    ['Trop vite', 0.08],
    ['Trop lent', 0],
  ])('says "%s"', async (label, perDayKg) => {
    insertProfile(db, userId);
    insertWeekTarget(db, userId, '2026-12-14', 2900);
    weighDaily(30, perDayKg);
    await open();
    expect(screen.getByText(label)).toBeOnTheScreen();
  });

  it('shows the last weigh-in while there are too few for a trend', async () => {
    addWeighIn(db, userId, { weightKg: 68.2, measuredAt: new Date(2026, 11, 25, 8) });
    await open();

    expect(screen.getByText('Dernière pesée · Hier')).toBeOnTheScreen();
    expect(screen.getByText(/ton rythme s’affichera au bout de 4 semaines/)).toBeOnTheScreen();
    // One day is not a curve.
    expect(screen.getByText(/Ta courbe apparaîtra dès 2 jours/)).toBeOnTheScreen();
    expect(screen.queryByRole('image')).toBeNull();
    expect(screen.queryByText('Objectif adaptatif')).toBeNull();
  });

  it('draws the weigh-ins from two days on, before there is a trend', async () => {
    weighDaily(2, 0.04);
    await open();
    expect(screen.getByRole('image', { name: 'Courbe des pesées sur 3 mois' })).toBeOnTheScreen();
    expect(screen.queryByText(/Ta courbe apparaîtra/)).toBeNull();
  });

  it('works with one weigh-in a week, over the chosen period', async () => {
    insertProfile(db, userId);
    insertWeekTarget(db, userId, '2026-12-14', 2900);
    for (let week = 0; week < 60; week++) {
      addWeighIn(db, userId, {
        weightKg: 68.6 - week * 0.28,
        measuredAt: new Date(2026, 11, 26 - 7 * week, 7, 30),
      });
    }
    await open();

    expect(screen.getByText('Tendance (6 semaines)')).toBeOnTheScreen();
    expect(screen.getByText('+0,28 kg / semaine · objectif +0,23')).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: '3 mois' })).toBeSelected();
    expect(screen.getByText('27 sept.')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('tab', { name: '1 an' }));
    expect(screen.getByRole('image', { name: /^Courbe sur 1 an/ })).toBeOnTheScreen();
    expect(screen.getByText('déc. 2025')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('tab', { name: '1 mois' }));
    expect(screen.getByText('27 nov.')).toBeOnTheScreen();
  });

  it('has no curve when nothing was weighed in the period', async () => {
    addWeighIn(db, userId, { weightKg: 68.2, measuredAt: new Date(2026, 7, 3, 8) });
    await open();
    expect(screen.getByText('Dernière pesée · Lundi 3 août')).toBeOnTheScreen();
    expect(screen.queryByRole('image')).toBeNull();
  });

  it('shows the maintenance, the target and the gain of the month', async () => {
    insertProfile(db, userId);
    insertWeekTarget(db, userId, '2026-12-14', 2900);
    weighDaily(40, 0.04);
    await open();

    expect(
      screen.getByLabelText(/^Maintien estimé : 2\s650\skcal, selon ton profil$/),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText(/^Cible conseillée : .*, inchangée cette semaine$/),
    ).toBeOnTheScreen();
    // 25 days at 40 g a day since the 1st.
    expect(screen.getByText('+1 kg sur +1 kg')).toBeOnTheScreen();
    expect(screen.getByRole('progressbar', { name: /^Décembre/ })).toHaveAccessibilityValue({
      now: 100,
    });
  });

  it('shows the change of an adapted target, before any weigh-in too', async () => {
    insertProfile(db, userId);
    insertWeekTarget(db, userId, '2026-12-14', 2900);
    insertWeekTarget(db, userId, '2026-12-21', 2950, 'adaptive');
    await open();

    expect(screen.getByText('selon tes dernières semaines')).toBeOnTheScreen();
    expect(screen.getByText('+50 kcal cette semaine')).toBeOnTheScreen();
    expect(screen.getByText('à partir de 2 pesées ce mois-ci')).toBeOnTheScreen();
  });

  it('presents the first target', async () => {
    insertProfile(db, userId);
    insertWeekTarget(db, userId, '2026-12-21', 2900);
    await open();
    expect(screen.getByText('ta première cible')).toBeOnTheScreen();
  });
});
