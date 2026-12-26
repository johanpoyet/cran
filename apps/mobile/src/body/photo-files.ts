import { Directory, File, Paths } from 'expo-file-system';

const FOLDER = 'progress-photos';

// Private storage of the app: no other app sees it, and it is part of the iPhone backup. Paths are
// kept relative to it, since iOS can move the app's folder at an update.

function photoFile(path: string): File {
  return new File(Paths.document, path);
}

/** Address of a stored photo, for an <Image>. */
export function photoUri(path: string): string {
  return photoFile(path).uri;
}

/** Moves a photo just taken out of the cache; returns its path to store. */
export function storePhotoFile(cacheUri: string, id: string): string {
  new Directory(Paths.document, FOLDER).create({ intermediates: true, idempotent: true });
  const path = `${FOLDER}/${id}.jpg`;
  new File(cacheUri).moveSync(photoFile(path));
  return path;
}

export function deletePhotoFile(path: string): void {
  const file = photoFile(path);
  if (file.exists) file.delete();
}

/** A photo taken but not kept. */
export function discardCapture(cacheUri: string): void {
  const file = new File(cacheUri);
  if (file.exists) file.delete();
}

export function deleteAllPhotoFiles(): void {
  const folder = new Directory(Paths.document, FOLDER);
  if (folder.exists) folder.delete();
}
