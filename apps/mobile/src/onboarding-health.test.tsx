import { fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { Alert } from 'react-native';

import OnboardingLayout from './app/(onboarding)/_layout';
import BodyStep from './app/(onboarding)/body';
import type { LocalDatabase } from './db/types';
import { healthAvailable, readHealthWeights } from './health/client';
import { healthImportEnabled } from './health/import';
import { onboarding, setSession } from './test/fake-auth-client';
import { createLocalDatabase } from './test/local-database';

jest.mock('./auth/client', () => jest.requireActual<object>('./test/fake-auth-client'));
const mockDb: { current: LocalDatabase | null } = { current: null };
jest.mock('./db/client', () => ({
  get localDb() {
    return mockDb.current;
  },
}));

let db: LocalDatabase;

async function open() {
  setSession(onboarding);
  await renderRouter({ _layout: OnboardingLayout, body: BodyStep }, { initialUrl: '/body' });
}

beforeEach(async () => {
  jest.restoreAllMocks();
  db = await createLocalDatabase();
  mockDb.current = db;
  jest.mocked(healthAvailable).mockReturnValue(true);
  jest.mocked(readHealthWeights).mockResolvedValue([]);
});

const importButton = () => screen.getByRole('button', { name: 'Importer depuis Apple Santé' });
const weight = () => screen.getByRole('adjustable', { name: 'Poids actuel' });

describe('Importer depuis Apple Santé (mockup 04)', () => {
  it('fills the latest weight in and turns the import on', async () => {
    jest
      .mocked(readHealthWeights)
      .mockResolvedValue([{ uuid: 'A', weightKg: 68.43, measuredAt: new Date(2026, 0, 1) }]);
    await open();

    await fireEvent.press(importButton());

    expect(weight()).toHaveAccessibilityValue({ text: '68,4 kg' });
    expect(healthImportEnabled(db)).toBe(true);
  });

  it('keeps the weight chosen when nothing is found', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await open();

    await fireEvent.press(importButton());

    expect(alert).toHaveBeenCalledWith('Aucune pesée trouvée', expect.any(String));
    expect(weight()).toHaveAccessibilityValue({ text: '70,0 kg' });
  });

  it('is not offered without Apple Health', async () => {
    jest.mocked(healthAvailable).mockReturnValue(false);
    await open();
    expect(screen.queryByRole('button', { name: 'Importer depuis Apple Santé' })).toBeNull();
  });
});
