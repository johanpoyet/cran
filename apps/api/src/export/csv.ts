// One table for all the data (docs/SPEC.md section 5): the first column says what a row is, each kind
// fills the columns it needs. Written for French spreadsheets: ";" between cells, decimal commas.

export const EXPORT_COLUMNS = [
  'type',
  'date',
  'horodatage_utc',
  'repas',
  'groupe',
  'nom',
  'marque',
  'portion',
  'quantite_g',
  'parts',
  'kcal',
  'proteines_g',
  'glucides_g',
  'lipides_g',
  'fibres_g',
  'sel_g',
  'poids_kg',
  'bras_cm',
  'poitrine_cm',
  'taille_cm',
  'cuisse_cm',
  'eau_ml',
  'valeur',
  'details',
] as const;

export type ExportColumn = (typeof EXPORT_COLUMNS)[number];
export type ExportCell = string | number | Date | null | undefined;
export type ExportRow = { type: string } & Partial<Record<ExportColumn, ExportCell>>;

/** Excel reads the file as UTF-8 only with it. */
const BOM = '\uFEFF';

function cell(value: ExportCell): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value).replace('.', ',');
  if (value instanceof Date) return value.toISOString();
  // A name starting like a formula would be run by the spreadsheet: the quote makes it text.
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[;"\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv(rows: readonly ExportRow[]): string {
  const lines = rows.map((row) => EXPORT_COLUMNS.map((column) => cell(row[column])).join(';'));
  return `${BOM}${[EXPORT_COLUMNS.join(';'), ...lines].join('\r\n')}\r\n`;
}
