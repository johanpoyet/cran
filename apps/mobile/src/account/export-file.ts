import { File, Paths } from 'expo-file-system';
import { Share } from 'react-native';

/**
 * Opens the share sheet with a CSV file (Files, Mail, AirDrop…). The file holds health data: it is
 * deleted as soon as the sheet closes.
 */
export async function shareCsv(name: string, csv: string): Promise<void> {
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  try {
    await file.write(csv);
    await Share.share({ url: file.uri });
  } finally {
    if (file.exists) file.delete();
  }
}
