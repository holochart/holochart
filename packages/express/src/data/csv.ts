/**
 * CSV parsing for Express (plan E23.1): RFC 4180 text into a {@link Table}, with numbers typed
 * the way pandas' `read_csv` types them, so `px`-style inference (numeric, date, categorical) sees
 * the same columns. The parser is core's, which reads datasets from a URL with it too.
 */
import { csvColumns, type CSVOptions } from '@mk7s/holochart-core/csv';
import { Table } from './table.ts';

export { parseCSVRecords, type CSVOptions } from '@mk7s/holochart-core/csv';

/**
 * Parse CSV text (RFC 4180) into a {@link Table}, like pandas' `read_csv`: the first record names
 * the columns; columns whose non-empty fields are all numbers become numbers; empty fields are
 * missing (`null`). Dates stay ISO strings, which Express reads as dates. Records shorter than the
 * header are padded with missing values.
 *
 * @example
 * ```ts
 * const table = fromCSV('city,temp\n"Paris, FR",21.5\nOslo,12\n');
 * table.column('temp'); // [21.5, 12]
 * ```
 * @throws {Error} For malformed quoting and for records with more fields than the header.
 */
export function fromCSV(text: string, options: CSVOptions = {}): Table {
  return new Table(csvColumns(text, options));
}
