import {
  deleteAllPhotoFiles,
  deletePhotoFile,
  discardCapture,
  photoUri,
  storePhotoFile,
} from './photo-files';

jest.unmock('./photo-files');

// The native file system, reduced to the set of the paths that exist.
const mockDisk = new Set<string>();
jest.mock('expo-file-system', () => {
  class Entry {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((part) => (typeof part === 'string' ? part : part.uri)).join('/');
    }
    get exists() {
      return mockDisk.has(this.uri);
    }
    create() {
      mockDisk.add(this.uri);
    }
    moveSync(destination: Entry) {
      mockDisk.delete(this.uri);
      mockDisk.add(destination.uri);
    }
    delete() {
      if (!mockDisk.has(this.uri)) throw new Error('No such file');
      for (const path of mockDisk) if (path.startsWith(this.uri)) mockDisk.delete(path);
    }
  }
  return { File: Entry, Directory: Entry, Paths: { document: { uri: 'file:///documents' } } };
});

const folder = 'file:///documents/progress-photos';

beforeEach(() => {
  mockDisk.clear();
});

describe('photo files (S7-7)', () => {
  it('moves a photo out of the cache and keeps a relative path', () => {
    mockDisk.add('file:///cache/shot.jpg');

    const path = storePhotoFile('file:///cache/shot.jpg', 'a');

    expect(path).toBe('progress-photos/a.jpg');
    expect(photoUri(path)).toBe(`${folder}/a.jpg`);
    expect([...mockDisk]).toEqual([folder, `${folder}/a.jpg`]);
  });

  it('deletes one photo, or all of them, even when already gone', () => {
    mockDisk.add('file:///cache/a.jpg').add('file:///cache/b.jpg').add('file:///cache/c.jpg');
    const path = storePhotoFile('file:///cache/a.jpg', 'a');
    storePhotoFile('file:///cache/b.jpg', 'b');

    deletePhotoFile(path);
    deletePhotoFile(path);
    expect(mockDisk.has(`${folder}/a.jpg`)).toBe(false);
    expect(mockDisk.has(`${folder}/b.jpg`)).toBe(true);

    discardCapture('file:///cache/c.jpg');
    discardCapture('file:///cache/c.jpg');
    deleteAllPhotoFiles();
    deleteAllPhotoFiles();
    expect(mockDisk.size).toBe(0);
  });
});
