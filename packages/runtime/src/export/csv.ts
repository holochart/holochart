import { MAX_TABLE_ROWS } from '../a11y/describe.ts';
import { describe } from '../pipeline/description.ts';
import { destroyedError } from '../pipeline/mount.ts';
import type { ChartState } from '../pipeline/state.ts';
import { loadCsvExport } from './csv-loader.ts';

export async function downloadCsv(runtime: ChartState, filename = 'newplot'): Promise<string> {
  await runtime.chart.ready;
  if (runtime.destroyed) throw destroyedError();
  let data = describe(runtime, MAX_TABLE_ROWS);
  if (runtime.partsLoad) {
    await runtime.partsLoad;
    if (runtime.destroyed) throw destroyedError();
    data = describe(runtime, MAX_TABLE_ROWS);
  }
  const maxRows = (data?.tables ?? []).reduce(
    (max, table) => (table.row ? max : Math.max(max, table.total)),
    MAX_TABLE_ROWS,
  );
  if (maxRows > MAX_TABLE_ROWS) data = describe(runtime, maxRows);
  const doc = runtime.chart.element.ownerDocument;
  const { saveCsv } = await loadCsvExport(doc);
  return saveCsv(doc, data?.tables ?? [], filename);
}
