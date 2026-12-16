import type { DescribedTable } from '../a11y/describe.ts';

/** Quote CSV delimiters and keep text that resembles a spreadsheet formula literal. */
function cell(value: string): string {
  if (/^\s*[=+@-]/.test(value) && !/^\s*[+-]?\d+(?:\.\d+)?(?:e[+-]?\d+)?\s*$/i.test(value)) {
    value = `'${value}`;
  }
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/** Use the trace tables' full row readers rather than the accessibility previews. */
export function csvParts(tables: readonly DescribedTable[]): string[] {
  if (!tables.length) throw new Error('This chart has no plotted data table to download.');
  const keyed = tables.map((table) => {
    const seen = new Set<string>();
    return table.columns.map((name) => {
      let key = name;
      for (let n = 2; seen.has(key); n++) key = `${name} (${n})`;
      seen.add(key);
      return key;
    });
  });
  const columns = [...new Set(keyed.flat())];
  const identify = tables.length > 1;
  let title = 'Trace';
  while (columns.includes(title)) title += ' name';
  const header = [...(identify ? [title] : []), ...columns];
  const parts = [header.map(cell).join(',') + '\r\n'];
  for (const [t, table] of tables.entries()) {
    const order = columns.map((name) => keyed[t]!.indexOf(name));
    for (let i = 0; i < table.total; i++) {
      const row = table.rows[i] ?? table.row?.(i);
      if (!row) throw new Error(`The chart cannot provide every row of ${table.title}.`);
      const fields = order.map((index) => cell(row[index] ?? ''));
      if (identify) fields.unshift(cell(table.title));
      parts.push(fields.join(',') + '\r\n');
    }
  }
  return parts;
}

export function saveCsv(
  doc: Document,
  tables: readonly DescribedTable[],
  filename: string,
): string {
  const view = doc.defaultView;
  if (!view) throw new Error('A browser window is required to download CSV.');
  const name = /\.csv$/i.test(filename) ? filename : `${filename}.csv`;
  const link = doc.createElement('a');
  const url = view.URL.createObjectURL(
    new Blob(csvParts(tables), { type: 'text/csv;charset=utf-8' }),
  );
  try {
    link.href = url;
    link.download = name;
    (doc.body ?? doc.documentElement).append(link);
    link.click();
    return name;
  } finally {
    link.remove();
    view.setTimeout(() => view.URL.revokeObjectURL(url), 1000);
  }
}
