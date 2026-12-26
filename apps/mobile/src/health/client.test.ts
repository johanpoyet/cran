import {
  AuthorizationRequestStatus,
  getRequestStatusForAuthorization,
  isHealthDataAvailable,
  queryQuantitySamples,
  requestAuthorization,
} from '@kingstinct/react-native-healthkit';
import { Platform } from 'react-native';

import {
  healthAvailable,
  readHealthWeights,
  requestWeightAccess,
  weightAccessRequested,
} from './client';

jest.unmock('./client');
jest.mock('@kingstinct/react-native-healthkit', () => ({
  AuthorizationRequestStatus: { unknown: 0, shouldRequest: 1, unnecessary: 2 },
  getRequestStatusForAuthorization: jest.fn(),
  isHealthDataAvailable: jest.fn(() => true),
  queryQuantitySamples: jest.fn(),
  requestAuthorization: jest.fn(() => Promise.resolve(true)),
}));

const readOnly = { toRead: ['HKQuantityTypeIdentifierBodyMass'] };

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Apple Health client', () => {
  it('is there on an iPhone only', () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    jest.mocked(isHealthDataAvailable).mockReturnValue(true);
    expect(healthAvailable()).toBe(true);
    jest.mocked(isHealthDataAvailable).mockReturnValue(false);
    expect(healthAvailable()).toBe(false);

    jest.replaceProperty(Platform, 'OS', 'android');
    jest.mocked(isHealthDataAvailable).mockReturnValue(true);
    expect(healthAvailable()).toBe(false);
  });

  it('asks to read the weight, and to write nothing', async () => {
    await requestWeightAccess();
    expect(requestAuthorization).toHaveBeenCalledWith(readOnly);
  });

  it('knows whether the permission was already asked', async () => {
    jest
      .mocked(getRequestStatusForAuthorization)
      .mockResolvedValue(AuthorizationRequestStatus.unnecessary);
    expect(await weightAccessRequested()).toBe(true);
    jest
      .mocked(getRequestStatusForAuthorization)
      .mockResolvedValue(AuthorizationRequestStatus.shouldRequest);
    expect(await weightAccessRequested()).toBe(false);
  });

  it('reads every weight since a date, in kg', async () => {
    const since = new Date(2026, 8, 27);
    const startDate = new Date(2026, 11, 26, 7, 52);
    jest
      .mocked(queryQuantitySamples)
      .mockResolvedValue([{ uuid: 'A', quantity: 68.6, startDate }] as never);

    expect(await readHealthWeights(since)).toEqual([
      { uuid: 'A', weightKg: 68.6, measuredAt: startDate },
    ]);
    expect(queryQuantitySamples).toHaveBeenCalledWith(
      'HKQuantityTypeIdentifierBodyMass',
      expect.objectContaining({ unit: 'kg', limit: 0, filter: { date: { startDate: since } } }),
    );
  });
});
