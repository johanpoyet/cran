import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { Alert } from 'react-native';

import { shareCsv } from './account/export-file';
import AccountScreen from './app/settings/account';
import DeleteAccountSheet from './app/settings/delete-account';
import { clearLocalData } from './db/local-data';
import { pendingCount } from './sync/queue';
import { requestSync } from './sync/scheduler';
import { authClient, setSession, signedIn } from './test/fake-auth-client';
import { mockFetchFailure, mockFetchResponse } from './test/fetch';

jest.mock('./auth/client', () => jest.requireActual<object>('./test/fake-auth-client'));
jest.mock('./db/local-data', () => ({ clearLocalData: jest.fn(), claimLocalData: jest.fn() }));
jest.mock('./sync/queue', () => ({ pendingCount: jest.fn(() => 0) }));
jest.mock('./sync/scheduler', () => ({ requestSync: jest.fn(() => Promise.resolve()) }));
jest.mock('./body/photos', () => ({
  ...jest.requireActual<object>('./body/photos'),
  countPhotos: jest.fn(() => 0),
}));

let alert: jest.SpyInstance<void, Parameters<typeof Alert.alert>>;
beforeEach(() => {
  jest.clearAllMocks();
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  jest.mocked(pendingCount).mockReturnValue(0);
});
afterEach(() => {
  jest.restoreAllMocks();
});

async function open(initialUrl = '/settings/account') {
  setSession(signedIn);
  await renderRouter(
    { 'settings/account': AccountScreen, 'settings/delete-account': DeleteAccountSheet },
    { initialUrl },
  );
}
const button = (name: string) => screen.getByRole('button', { name });
/** Touches the red button of the last alert. */
async function confirmAlert() {
  await act(async () => {
    alert.mock.lastCall?.[2]?.find(({ style }) => style === 'destructive')?.onPress?.();
    // The timers are fake with the router: lets the promises of the request finish.
    for (let turn = 0; turn < 20; turn++) await Promise.resolve();
  });
}

function mockCsv(text: string) {
  return jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(text, { status: 200 }));
}

describe('Export (S8-4)', () => {
  const exportButton = 'Exporter mes données (CSV)';

  it('sends the changes of the phone, then shares the file of the API', async () => {
    const fetchMock = mockCsv('type;date\r\n');
    await open();
    expect(screen.getByText('johan@example.com')).toBeOnTheScreen();
    await fireEvent.press(button(exportButton));

    expect(requestSync).toHaveBeenCalled();
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://api.test/v1/export.csv');
    expect(shareCsv).toHaveBeenCalledWith(
      expect.stringMatching(/^cran-\d{4}-\d{2}-\d{2}\.csv$/),
      '\uFEFFtype;date\r\n',
    );
    expect(alert).not.toHaveBeenCalled();
    expect(button(exportButton)).toBeOnTheScreen();
  });

  it('says what the file misses', async () => {
    mockCsv('type;date\r\n');
    jest.mocked(pendingCount).mockReturnValue(2);
    await open();
    await fireEvent.press(button(exportButton));
    expect(shareCsv).toHaveBeenCalled();
    expect(alert).toHaveBeenCalledWith(
      'Export incomplet',
      '2 changements n’ont pas encore été envoyés au serveur : ils ne sont pas dans le fichier.',
    );
  });

  it('explains a failure', async () => {
    mockFetchFailure();
    await open();
    await fireEvent.press(button(exportButton));
    expect(alert).toHaveBeenCalledWith(
      'L’export n’a pas abouti',
      'Impossible de joindre Cran. Vérifie ta connexion et réessaie.',
    );
    expect(shareCsv).not.toHaveBeenCalled();
  });
});

describe('Suppression du compte (S8-4)', () => {
  async function ask() {
    await open('/settings/delete-account');
    expect(button('Supprimer définitivement')).toBeDisabled();
    await fireEvent.press(
      screen.getByRole('checkbox', { name: 'Je comprends que mes données seront perdues.' }),
    );
    await fireEvent.press(button('Supprimer définitivement'));
  }

  it('opens from the account', async () => {
    await open();
    await fireEvent.press(button('Supprimer mon compte'));
    expect(screen).toHavePathname('/settings/delete-account');
  });

  it('deletes nothing before the second confirmation', async () => {
    const fetchMock = mockCsv('');
    await ask();
    expect(alert.mock.lastCall?.[0]).toBe('Supprimer ton compte ?');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(clearLocalData).not.toHaveBeenCalled();
  });

  it('deletes on the server, then on the phone', async () => {
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 204 }));
    await ask();
    await confirmAlert();
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.test/v1/me',
      expect.objectContaining({ method: 'DELETE' }),
    );
    expect(clearLocalData).toHaveBeenCalledTimes(1);
    expect(authClient.signOut).toHaveBeenCalled();
  });

  it('erases nothing from the phone when the server cannot be reached', async () => {
    mockFetchFailure();
    await ask();
    await confirmAlert();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Ton compte n’a pas été supprimé. Impossible de joindre Cran. Vérifie ta connexion et réessaie.',
    );
    expect(clearLocalData).not.toHaveBeenCalled();
  });

  it('asks to sign in again once the session is over', async () => {
    mockFetchResponse(401, { error: { code: 'unauthorized' } });
    await ask();
    await confirmAlert();
    expect(screen.getByRole('alert')).toHaveTextContent(/Ta session a expiré/);
    expect(clearLocalData).not.toHaveBeenCalled();
  });
});
