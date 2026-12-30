import '@testing-library/react-native/matchers';
import './src/i18n';

// expo-sqlite is native: the app's database is replaced by an empty object. Tests of the local
// database use sql.js (src/test/local-database.ts).
jest.mock('./src/db/client', () => ({ localDb: {} }));

// Files of the progress photos: the native file system is replaced, a path is its own address.
jest.mock('./src/body/photo-files', () => ({
  photoUri: jest.fn((path: string) => `file:///documents/${path}`),
  storePhotoFile: jest.fn((_cacheUri: string, id: string) => `progress-photos/${id}.jpg`),
  deletePhotoFile: jest.fn(),
  discardCapture: jest.fn(),
  deleteAllPhotoFiles: jest.fn(),
}));

// The share sheet and its file are native.
jest.mock('./src/account/export-file', () => ({ shareCsv: jest.fn(() => Promise.resolve()) }));

// The notifications are native: refused by default.
jest.mock('./src/reminders/client', () => ({
  reminderPermission: jest.fn(() => Promise.resolve('denied')),
  requestReminderPermission: jest.fn(() => Promise.resolve('denied')),
  scheduleReminders: jest.fn(() => Promise.resolve()),
  cancelReminders: jest.fn(() => Promise.resolve()),
  useTappedReminder: jest.fn(() => null),
  clearTappedReminder: jest.fn(),
}));

// The widget reads a native storage.
jest.mock('./src/widget/client', () => ({ writeWidget: jest.fn() }));

// Apple Health is native: absent by default, as on a device without it.
jest.mock('./src/health/client', () => ({
  healthAvailable: jest.fn(() => false),
  requestWeightAccess: jest.fn(() => Promise.resolve()),
  weightAccessRequested: jest.fn(() => Promise.resolve(true)),
  readHealthWeights: jest.fn(() => Promise.resolve([])),
}));

// The Sentry SDK ships ES modules Jest does not load; Sentry is disabled in tests anyway.
jest.mock('./src/lib/sentry', () => ({
  initSentry: jest.fn(),
  Sentry: {
    wrap: <T>(component: T) => component,
    captureException: jest.fn(),
    captureMessage: jest.fn(),
  },
}));
