import * as schema from '../db/schema';
import type { LocalDatabase } from '../db/types';
import { createLocalDatabase } from '../test/local-database';
import { deletePhotoFile, storePhotoFile } from './photo-files';
import { addPhoto, countPhotos, deletePhoto, readPhoto, readPhotos, weightNear } from './photos';

jest.mock('expo-crypto', () => ({
  getRandomBytes: (count: number) =>
    Uint8Array.from({ length: count }, () => Math.floor(Math.random() * 256)),
}));

const alice = '0192f0c0-0000-7000-8000-00000000a11c';
const bob = '0192f0c0-0000-7000-8000-000000000b0b';
const today = new Date(2026, 11, 26, 9);
const before = new Date(2026, 8, 1, 9);

let db: LocalDatabase;

beforeEach(async () => {
  jest.clearAllMocks();
  db = await createLocalDatabase();
});

describe('progress photos (S7-7)', () => {
  it('keeps the photos of a pose, oldest first, and never queues them for the server', () => {
    addPhoto(db, alice, { pose: 'front', cacheUri: 'file:///cache/2.jpg', takenAt: today });
    addPhoto(db, alice, { pose: 'front', cacheUri: 'file:///cache/1.jpg', takenAt: before });
    addPhoto(db, alice, { pose: 'back', cacheUri: 'file:///cache/3.jpg', takenAt: today });
    addPhoto(db, bob, { pose: 'front', cacheUri: 'file:///cache/4.jpg', takenAt: today });

    const photos = readPhotos(db, alice, 'front');
    expect(photos.map(({ date }) => date)).toEqual(['2026-09-01', '2026-12-26']);
    expect(photos[0]?.localUri).toBe(`progress-photos/${photos[0]?.id ?? ''}.jpg`);
    expect(countPhotos(db)).toBe(4);
    expect(db.select().from(schema.pendingChanges).all()).toEqual([]);
  });

  it('deletes the row and the file, not those of another user', () => {
    addPhoto(db, alice, { pose: 'side', cacheUri: 'file:///cache/1.jpg', takenAt: today });
    const [photo] = readPhotos(db, alice, 'side');
    if (!photo) throw new Error('No photo');

    deletePhoto(db, bob, photo.id);
    expect(deletePhotoFile).not.toHaveBeenCalled();
    expect(readPhoto(db, alice, photo.id)).not.toBeNull();

    deletePhoto(db, alice, photo.id);
    expect(deletePhotoFile).toHaveBeenCalledWith(photo.localUri);
    expect(db.select().from(schema.progressPhotos).all()).toEqual([]);
  });

  it('adds nothing when the file cannot be stored', () => {
    jest.mocked(storePhotoFile).mockImplementationOnce(() => {
      throw new Error('Disk full');
    });
    expect(() => {
      addPhoto(db, alice, { pose: 'side', cacheUri: 'file:///cache/1.jpg', takenAt: today });
    }).toThrow('Disk full');
    expect(countPhotos(db)).toBe(0);
  });

  it('gives the weight of the closest weigh-in within a week', () => {
    const weighIns = [
      { date: '2026-12-26', weightKg: 69 },
      { date: '2026-12-19', weightKg: 68.5 },
      { date: '2026-12-12', weightKg: 68 },
    ];
    expect(weightNear(weighIns, '2026-12-21')).toBe(68.5);
    expect(weightNear(weighIns, '2026-12-24')).toBe(69);
    expect(weightNear(weighIns, '2026-12-05')).toBe(68);
    expect(weightNear(weighIns, '2026-12-04')).toBeNull();
    expect(weightNear([], '2026-12-04')).toBeNull();
  });
});
