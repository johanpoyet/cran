import { Download } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { ListRow } from '../ui';
import { useExport } from './use-export';

/** "Exporter mes données (CSV)", in "Objectifs" (mockup 30) and in the account screen. */
export function ExportRow({ separator = false }: { separator?: boolean }) {
  const { t } = useTranslation();
  const { exporting, startExport } = useExport();
  return (
    <ListRow
      title={t(exporting ? 'account.exporting' : 'account.export')}
      icon={Download}
      separator={separator}
      onPress={startExport}
    />
  );
}
