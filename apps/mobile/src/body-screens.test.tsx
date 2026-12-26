import { act, fireEvent, screen } from '@testing-library/react-native';
import { useCameraPermissions } from 'expo-camera';
import { type Href, router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Alert, Linking } from 'react-native';

import WeightScreen from './app/(tabs)/weight';
import BodyScreen from './app/weight/body';
import ProgressCameraScreen from './app/weight/camera';
import CompareScreen from './app/weight/compare';
import MeasurementSheet from './app/weight/measurement';
import PhotoScreen from './app/weight/photo';
import { addMeasurement, readMeasurements } from './body/measurements';
import { discardCapture } from './body/photo-files';
import { addPhoto, type Pose, readPhotos } from './body/photos';
import type { LocalDatabase } from './db/types';
import { setSession, signedIn } from './test/fake-auth-client';
import { createLocalDatabase } from './test/local-database';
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

interface CameraProps {
  ref?: { current: unknown };
  facing?: string;
  onCameraReady?: () => void;
}
let camera: CameraProps | null = null;
const mockTakePicture = jest.fn();
// The camera is native: a view that keeps its props and takes the photo given by the test.
jest.mock('expo-camera', () => ({
  CameraView: (props: CameraProps) => {
    camera = props;
    if (props.ref) props.ref.current = { takePictureAsync: mockTakePicture };
    return null;
  },
  useCameraPermissions: jest.fn(),
}));

function permission(granted: boolean) {
  jest
    .mocked(useCameraPermissions)
    .mockReturnValue([
      { granted, canAskAgain: false, status: granted ? 'granted' : 'denied' } as never,
      jest.fn(),
      jest.fn(),
    ]);
}

const userId = signedIn.data?.user.id ?? '';
const none = { armCm: null, chestCm: null, waistCm: null, thighCm: null };
let db: LocalDatabase;

beforeEach(async () => {
  jest.restoreAllMocks();
  jest.useFakeTimers({ now: new Date(2026, 11, 26, 7, 52) });
  mockTakePicture.mockReset().mockResolvedValue({ uri: 'file:///cache/shot.jpg' });
  jest.mocked(discardCapture).mockClear();
  camera = null;
  permission(true);
  db = await createLocalDatabase();
  mockDb.current = db;
});

afterEach(() => {
  jest.useRealTimers();
});

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const photoOf = (name: RegExp) => screen.getByRole('imagebutton', { name });
const measures = () => readMeasurements(db, userId);

function takePhoto(pose: Pose, takenAt: Date) {
  addPhoto(db, userId, { pose, cacheUri: 'file:///cache/shot.jpg', takenAt });
}

async function open(url?: Href) {
  setSession(signedIn);
  await renderRouter(
    {
      index: WeightScreen,
      'weight/body': BodyScreen,
      'weight/measurement': MeasurementSheet,
      'weight/camera': ProgressCameraScreen,
      'weight/photo': PhotoScreen,
      'weight/compare': CompareScreen,
    },
    { initialUrl: '/' },
  );
  if (url) {
    await act(() => {
      router.push(url);
    });
  }
}

async function wait(seconds: number) {
  for (let second = 0; second < seconds; second += 1) {
    await act(() => jest.advanceTimersByTimeAsync(1000));
  }
}

describe('Mensurations (S7-7)', () => {
  it('opens from the weight tab, which tells how old the last measure is', async () => {
    addMeasurement(db, userId, { ...none, date: '2026-12-14', armCm: 36.5 });
    await open();

    await fireEvent.press(button('Mensurations & photos, Dernière mesure il y a 12 jours'));

    expect(screen).toHavePathname('/weight/body');
  });

  it('adds only the measures taken', async () => {
    await open('/weight/body');
    expect(screen.getByLabelText(/^Bras \(contracté\) : —/)).toBeOnTheScreen();

    await fireEvent.press(button('Nouvelle mesure'));
    expect(button('Enregistrer')).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('Bras (contracté)'), '36,5');
    await fireEvent.changeText(screen.getByLabelText('Tour de taille'), '79');
    await fireEvent.press(button('Enregistrer'));

    expect(screen).toHavePathname('/weight/body');
    expect(measures()).toEqual([
      expect.objectContaining({ ...none, date: '2026-12-26', armCm: 36.5, waistCm: 79 }),
    ]);
    expect(
      screen.getByLabelText(/^Bras \(contracté\) : 36,5\scm, première mesure/),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/évolution depuis/)).toBeNull();
  });

  it('shows the change since the first measure, dated when it began later', async () => {
    addMeasurement(db, userId, { ...none, date: '2026-09-01', armCm: 36, waistCm: 79 });
    addMeasurement(db, userId, { ...none, date: '2026-10-03', chestCm: 98 });
    addMeasurement(db, userId, {
      date: '2026-12-26',
      armCm: 36.5,
      chestCm: 97,
      waistCm: 79,
      thighCm: 56,
    });
    await open('/weight/body');

    expect(screen.getByText(/évolution depuis le 1(er)? sept\./)).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Bras .* : 36,5\scm, \+0,5 cm$/)).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Poitrine : 97\scm, −1 cm depuis le 3 oct\.$/)).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Tour de taille : 79\scm, inchangé$/)).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Cuisse : 56\scm, première mesure$/)).toBeOnTheScreen();
  });

  it('refuses a typing mistake', async () => {
    await open('/weight/measurement');

    await fireEvent.changeText(screen.getByLabelText('Bras (contracté)'), '365');
    await fireEvent.press(button('Enregistrer'));

    expect(
      screen.getByText('Chaque mesure doit être comprise entre 10 et 250 cm.'),
    ).toBeOnTheScreen();
    expect(measures()).toEqual([]);
  });

  it('changes then deletes a measure of the history', async () => {
    addMeasurement(db, userId, { ...none, date: '2026-12-25', armCm: 36.5 });
    await open('/weight/body');

    await fireEvent.press(button('Hier, Bras 36,5'));
    const arm = screen.getByLabelText('Bras (contracté)');
    expect(arm).toHaveDisplayValue('36,5');
    await fireEvent.changeText(arm, '37');
    await fireEvent.press(button('Enregistrer'));
    expect(measures()[0]).toMatchObject({ armCm: 37, date: '2026-12-25' });

    const alert = jest.spyOn(Alert, 'alert').mockImplementation();
    await fireEvent.press(button('Hier, Bras 37'));
    await fireEvent.press(button('Supprimer la mesure'));
    await act(() => {
      alert.mock.calls[0]?.[2]?.[1]?.onPress?.();
    });
    expect(measures()).toEqual([]);
  });
});

describe('Photos (S7-7)', () => {
  it('takes a photo with the self-timer and keeps it', async () => {
    await open('/weight/body');
    expect(button('Comparer')).toBeDisabled();
    await fireEvent.press(screen.getByRole('tab', { name: 'Profil' }));
    await fireEvent.press(button('Prendre une photo'));

    expect(camera?.facing).toBe('front');
    expect(button('Prendre la photo')).toBeDisabled();
    await act(() => {
      camera?.onCameraReady?.();
    });
    await fireEvent.press(button('Changer de caméra'));
    expect(camera?.facing).toBe('back');
    await fireEvent.press(button('Prendre la photo'));
    expect(screen.getByText('10')).toBeOnTheScreen();
    await wait(9);
    expect(screen.getByText('1')).toBeOnTheScreen();
    expect(mockTakePicture).not.toHaveBeenCalled();
    await wait(1);
    expect(mockTakePicture).toHaveBeenCalledTimes(1);

    await fireEvent.press(button('Garder'));
    expect(screen).toHavePathname('/weight/body');
    expect(readPhotos(db, userId, 'side')).toEqual([
      expect.objectContaining({ date: '2026-12-26' }),
    ]);
    // The test routes are not stacked: the screen starts again on "Face".
    await fireEvent.press(screen.getByRole('tab', { name: 'Profil' }));
    expect(photoOf(/^Photo Profil/)).toBeOnTheScreen();
  });

  it('stops the timer, and takes a photo again', async () => {
    await open('/weight/camera');
    await act(() => {
      camera?.onCameraReady?.();
    });
    await fireEvent.press(screen.getByRole('tab', { name: '3 s' }));
    await fireEvent.press(button('Prendre la photo'));
    await wait(1);
    await fireEvent.press(button('Arrêter le retardateur'));
    await wait(5);
    expect(mockTakePicture).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('tab', { name: 'Sans' }));
    await fireEvent.press(button('Prendre la photo'));
    await fireEvent.press(button('Reprendre'));
    expect(discardCapture).toHaveBeenCalledWith('file:///cache/shot.jpg');
    expect(button('Prendre la photo')).toBeOnTheScreen();
    expect(readPhotos(db, userId, 'front')).toEqual([]);
  });

  it('says when the photo could not be taken', async () => {
    mockTakePicture.mockRejectedValue(new Error('Camera'));
    await open('/weight/camera');
    await act(() => {
      camera?.onCameraReady?.();
    });
    await fireEvent.press(screen.getByRole('tab', { name: 'Sans' }));
    await fireEvent.press(button('Prendre la photo'));
    expect(screen.getByText('La photo n’a pas pu être prise. Réessaie.')).toBeOnTheScreen();
    expect(button('Prendre la photo')).toBeEnabled();
  });

  it('opens the settings when the camera is refused', async () => {
    permission(false);
    const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await open('/weight/camera');
    await fireEvent.press(button('Ouvrir les réglages'));
    expect(settings).toHaveBeenCalled();
  });

  it('compares the first and the latest photo, then the others', async () => {
    addWeighIn(db, userId, { weightKg: 66.6, measuredAt: new Date(2026, 9, 2, 8) });
    takePhoto('front', new Date(2026, 9, 1));
    takePhoto('front', new Date(2026, 10, 2));
    takePhoto('front', new Date(2026, 11, 20));
    await open('/weight/body');
    expect(photoOf(/20 déc\.$/)).toBeOnTheScreen();

    await fireEvent.press(button('Comparer'));
    expect(photoOf(/oct\. · 66,6\skg$/)).toBeOnTheScreen();
    expect(photoOf(/20 déc\.$/)).toBeOnTheScreen();
    expect(button('Photo « avant » précédente')).toBeDisabled();
    expect(button('Photo « après » suivante')).toBeDisabled();

    await fireEvent.press(button('Photo « après » précédente'));
    expect(photoOf(/2 nov\.$/)).toBeOnTheScreen();
    // The "before" photo always stays before the other.
    expect(button('Photo « avant » suivante')).toBeDisabled();

    await fireEvent.press(screen.getByRole('tab', { name: 'Dos' }));
    expect(screen.getByText('Il faut 2 photos de la même pose pour comparer.')).toBeOnTheScreen();
  });

  it('deletes a photo from its screen', async () => {
    takePhoto('front', new Date(2026, 11, 20));
    await open('/weight/body');
    const alert = jest.spyOn(Alert, 'alert').mockImplementation();

    await fireEvent.press(photoOf(/^Photo Face/));
    await fireEvent.press(button('Supprimer la photo'));
    expect(readPhotos(db, userId, 'front')).toHaveLength(1);
    await act(() => {
      alert.mock.calls[0]?.[2]?.[1]?.onPress?.();
    });

    expect(screen).toHavePathname('/weight/body');
    expect(readPhotos(db, userId, 'front')).toEqual([]);
  });
});
