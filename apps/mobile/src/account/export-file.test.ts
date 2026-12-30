import { Share } from 'react-native';

import type * as exportFile from './export-file';

const { shareCsv } = jest.requireActual<typeof exportFile>('./export-file');

const mockFiles = new Map<string, string>();
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'file:///cache' },
  File: class {
    uri: string;
    constructor(folder: string, name: string) {
      this.uri = `${folder}/${name}`;
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    create() {
      mockFiles.set(this.uri, '');
    }
    write(text: string) {
      mockFiles.set(this.uri, text);
      return Promise.resolve();
    }
    delete() {
      mockFiles.delete(this.uri);
    }
  },
}));

describe('shareCsv', () => {
  it('shares the file, then deletes it', async () => {
    let shared: string | undefined;
    jest.spyOn(Share, 'share').mockImplementation((content) => {
      shared = mockFiles.get((content as { url: string }).url);
      return Promise.resolve({ action: Share.dismissedAction, activityType: undefined });
    });
    await shareCsv('cran.csv', 'type;date');
    expect(shared).toBe('type;date');
    expect(mockFiles.size).toBe(0);
  });

  it('deletes it when the sheet fails too', async () => {
    jest.spyOn(Share, 'share').mockRejectedValue(new Error('no window'));
    await expect(shareCsv('cran.csv', 'type;date')).rejects.toThrow('no window');
    expect(mockFiles.size).toBe(0);
  });
});
