import { isMissing, Table } from '../data/table.ts';
import type { ColumnKey, ListKey } from './args.ts';

type Axis = 'x' | 'y';
const distributions = new Set(['box', 'violin', 'strip']);
const supported = new Set([
  'scatter',
  'line',
  'area',
  'bar',
  'funnel',
  'histogram',
  ...distributions,
  'densityHeatmap',
  'densityContour',
]);

interface WideInput {
  axis: Axis;
  columns: string[];
  variable: string;
  value: string;
  cross: string;
  count: string;
  defaultCross: 'index' | 'variable' | 'none';
}

/** Named series take precedence over inline values only when every entry names a column. */
export function wideInput(
  fn: string,
  table: Table,
  options: Readonly<Record<string, unknown>>,
  identifierKeys: readonly string[],
): WideInput | undefined {
  if (!supported.has(fn)) return undefined;
  const selected = (ref: unknown): ref is string[] =>
    Array.isArray(ref) &&
    ref.length > 0 &&
    Array.from(ref).every((name) => typeof name === 'string' && table.has(name));
  const x = selected(options['x']) ? options['x'] : undefined;
  const y = selected(options['y']) ? options['y'] : undefined;
  if (x && y) throw new Error(`${fn}: wide-form column lists can be given on x or y, not both.`);
  const histogram = fn === 'histogram';
  const horizontal = options['orientation'] === 'h';
  const axis = x ? 'x' : y ? 'y' : horizontal === histogram ? 'y' : 'x';
  const ids = new Set(
    identifierKeys.flatMap((key) => {
      const ref = options[key];
      return Array.isArray(ref)
        ? ref
        : key === 'hoverData' && ref && typeof ref === 'object'
          ? Object.keys(ref)
          : [ref];
    }),
  );
  const columns =
    x ??
    y ??
    (options['x'] == null && options['y'] == null
      ? table.names.filter((name) => !ids.has(name))
      : []);
  if (columns.length === 0) return undefined;
  const reserved = new Set(table.names);
  const name = (base: string) => {
    let result = base;
    for (let n = 1; reserved.has(result); n++) result = `${base}_${n}`;
    reserved.add(result);
    return result;
  };
  return {
    axis,
    columns: [...new Set(columns)],
    variable: name('variable'),
    value: name('value'),
    cross: name('index'),
    count: name('count'),
    defaultCross: histogram ? 'none' : distributions.has(fn) ? 'variable' : 'index',
  };
}

/** Unpivot once so facets, frames, hover, error bars and aggregation use the usual group engine. */
export function meltWide(
  fn: string,
  table: Table,
  wide: WideInput,
  cols: Partial<Record<ColumnKey, string>>,
  lists: Partial<Record<ListKey, string[]>>,
): Table {
  const { axis, columns, variable, value, cross, count, defaultCross } = wide;
  const other = axis === 'x' ? 'y' : 'x';
  const out = new Map<string, unknown[]>();
  const ids = new Set([...Object.values(cols), ...Object.values(lists).flat()]);
  for (const name of ids) {
    if (!table.has(name)) continue;
    const values = table.column(name);
    out.set(
      name,
      columns.flatMap(() => values),
    );
  }
  const kinds = new Set(
    columns
      .filter((name) => table.column(name).some((v) => !isMissing(v)))
      .map((name) => table.type(name)),
  );
  if (kinds.size > 1) throw new Error(`${fn}: wide-form columns must all have the same data type.`);
  out.set(
    variable,
    columns.flatMap((name) => Array<string>(table.length).fill(name)),
  );
  out.set(
    value,
    columns.flatMap((name) => table.column(name)),
  );
  cols[axis] = value;
  if (cols[other] === undefined && defaultCross === 'variable') cols[other] = variable;
  if (fn === 'bar' && kinds.has('categorical')) {
    // Categorical wide bars count each series' observations at the observed category.
    out.set(count, Array<number>(table.length * columns.length).fill(1));
    cols[axis] = count;
    cols[other] = value;
  } else if (cols[other] === undefined && defaultCross === 'index') {
    out.set(
      cross,
      Array.from({ length: table.length * columns.length }, (_, i) => i % table.length),
    );
    cols[other] = cross;
  }
  if (fn !== 'densityHeatmap' && !distributions.has(fn)) cols.color ??= variable;
  return new Table(out);
}
