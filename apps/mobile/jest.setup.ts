import '@testing-library/react-native/matchers';
import './src/i18n';

// expo-sqlite is native: the app's database is replaced by an empty object. Tests of the local
// database use sql.js (src/test/local-database.ts).
jest.mock('./src/db/client', () => ({ localDb: {} }));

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
