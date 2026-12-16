import { describe, expect, it } from 'vitest';
import { csvParts } from './csv-save.ts';

describe('plotted table CSV', () => {
  it('keeps duplicate headings distinct, quotes cells and neutralizes formulas', () => {
    const parts = csvParts([
      {
        title: 'Results',
        caption: '',
        columns: ['Value', 'Value', 'Note'],
        rows: [['-2.5', '=SUM(1,2)', 'a "quote"\nand a line']],
        total: 1,
      },
    ]);
    expect(parts.join('')).toBe(
      'Value,Value (2),Note\r\n-2.5,"\'=SUM(1,2)","a ""quote""\nand a line"\r\n',
    );
  });

  it('combines different tables and reads past their previews', () => {
    const parts = csvParts([
      { title: 'A', caption: '', columns: ['x'], rows: [['1']], total: 2, row: () => ['2'] },
      { title: 'B', caption: '', columns: ['y'], rows: [['3']], total: 1 },
    ]);
    expect(parts.join('')).toBe('Trace,x,y\r\nA,1,\r\nA,2,\r\nB,,3\r\n');
  });
});
