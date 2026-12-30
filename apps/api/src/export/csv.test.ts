import { describe, expect, it } from 'vitest';

import { EXPORT_COLUMNS, type ExportRow, toCsv } from './csv';

const line = (row: ExportRow) => toCsv([row]).split('\r\n').slice(1).join('\r\n');
const cells = (values: Partial<ExportRow>) =>
  `${EXPORT_COLUMNS.map((column) => values[column] ?? '').join(';')}\r\n`;

describe('toCsv', () => {
  it('starts with the BOM and the columns', () => {
    expect(toCsv([])).toBe(`\uFEFF${EXPORT_COLUMNS.join(';')}\r\n`);
  });

  it('writes decimal commas, instants and empty cells', () => {
    expect(
      line({
        type: 'pesee',
        poids_kg: 68.4,
        horodatage_utc: new Date('2026-12-20T07:00:00Z'),
        nom: null,
      }),
    ).toBe(cells({ type: 'pesee', poids_kg: '68,4', horodatage_utc: '2026-12-20T07:00:00.000Z' }));
  });

  it('quotes separators, quotes and line breaks', () => {
    expect(line({ type: 'recette', nom: 'Riz ; "curry"', details: 'a\nb' })).toBe(
      cells({ type: 'recette', nom: '"Riz ; ""curry"""', details: '"a\nb"' }),
    );
  });

  it.each(['=1+1', '+33', '-5', '@SUM(A1)'])('never lets %s run as a formula', (nom) => {
    expect(line({ type: 'journal', nom })).toBe(cells({ type: 'journal', nom: `'${nom}` }));
  });
});
