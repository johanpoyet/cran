import { uuidV7 } from '@cran/shared';
import { CryptoDigestAlgorithm, digestStringAsync, getRandomBytes } from 'expo-crypto';

/** Id of a new row: UUID v7 generated on the device (spec section 3). */
export function newId(): string {
  return uuidV7(Date.now(), getRandomBytes(10));
}

/**
 * Id made from a name: the same on every device and after signing in again, so that the server
 * never holds the same thing twice (UUID version 8, from a hash of the name).
 */
export async function stableId(name: string): Promise<string> {
  const hash = await digestStringAsync(CryptoDigestAlgorithm.SHA256, name);
  const variant = ((parseInt(hash.charAt(16), 16) & 0x3) | 0x8).toString(16);
  return [
    hash.slice(0, 8),
    hash.slice(8, 12),
    `8${hash.slice(13, 16)}`,
    `${variant}${hash.slice(17, 20)}`,
    hash.slice(20, 32),
  ].join('-');
}
