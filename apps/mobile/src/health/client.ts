import {
  AuthorizationRequestStatus,
  getRequestStatusForAuthorization,
  isHealthDataAvailable,
  queryQuantitySamples,
  requestAuthorization,
} from '@kingstinct/react-native-healthkit';
import { Platform } from 'react-native';

const BODY_MASS = 'HKQuantityTypeIdentifierBodyMass';
/** The weight only, read only (spec section 9). */
const ACCESS = { toRead: [BODY_MASS] } as const;

export interface HealthWeight {
  /** Identifier of the sample in Apple Health. */
  uuid: string;
  weightKg: number;
  measuredAt: Date;
}

/** Apple Health exists on this device (iPhone only; Health Connect: ADR 0007). */
export function healthAvailable(): boolean {
  return Platform.OS === 'ios' && isHealthDataAvailable();
}

/** Shows the permission sheet of iOS, once; iOS never tells whether reading was refused. */
export async function requestWeightAccess(): Promise<void> {
  await requestAuthorization(ACCESS);
}

/** Whether the sheet was already shown on this iPhone. Reading before that crashes the app. */
export async function weightAccessRequested(): Promise<boolean> {
  return (
    (await getRequestStatusForAuthorization(ACCESS)) === AuthorizationRequestStatus.unnecessary
  );
}

/** Weights measured since a date, latest first; empty when reading was refused. */
export async function readHealthWeights(since: Date): Promise<HealthWeight[]> {
  const samples = await queryQuantitySamples(BODY_MASS, {
    unit: 'kg',
    limit: 0,
    ascending: false,
    filter: { date: { startDate: since } },
  });
  return samples.map(({ uuid, quantity, startDate }) => ({
    uuid,
    weightKg: quantity,
    measuredAt: startDate,
  }));
}
