import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';

import { exportData } from './account';

/** Export of the data, one at a time, with its error or its warning in an alert. */
export function useExport(): { exporting: boolean; startExport: () => void } {
  const { t } = useTranslation();
  const [exporting, setExporting] = useState(false);

  async function run() {
    setExporting(true);
    const result = await exportData();
    setExporting(false);
    if (result.status === 'error') {
      Alert.alert(t('account.exportFailed'), t(`account.errors.${result.error}`));
    } else if (result.missing > 0) {
      Alert.alert(
        t('account.exportPartial'),
        t('account.exportMissing', { count: result.missing }),
      );
    }
  }

  return {
    exporting,
    startExport: () => {
      if (!exporting) void run();
    },
  };
}
