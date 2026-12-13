import { cast, type Cell, type Column, type Kind, type OpenTable } from './model.ts';

export type ChartKind =
  'line' | 'scatter' | 'bar' | 'box' | 'histogram' | 'scatterGeo' | 'scatter3d' | 'treemap';
export type Slot =
  'x' | 'y' | 'z' | 'lat' | 'lon' | 'group' | 'detail' | 'value' | 'color' | 'facetCol';
export type Axes = Partial<Record<Slot, string>>;
export interface Recipe {
  kind: ChartKind;
  title: string;
  axes: Axes;
  density?: boolean;
}

export const PLOT_LIMIT = 6000;
const DENSITY_ROWS = 50_000;
const COORDINATE = /^(?:(.+)[ _-])?(lat|latitude|lon|lng|long|longitude)$/;

const name = (column: Column | undefined) => column?.id;
const category = (column: Column) =>
  column.kind === 'categorical' &&
  !column.distinctCapped &&
  column.distinct >= 2 &&
  column.distinct <= 32;
const year = (column: Column) =>
  column.kind === 'numeric' &&
  /^year$/i.test(column.label) &&
  Number.isInteger(column.min) &&
  Number.isInteger(column.max) &&
  Number(column.min) >= 1000 &&
  Number(column.max) <= 9999;

interface Coordinates {
  lat?: Column;
  lon?: Column;
}

function coordinates(numeric: Column[]): Coordinates | undefined {
  const pairs = new Map<string, Coordinates>();
  for (const column of numeric) {
    const match = COORDINATE.exec(column.label.toLowerCase());
    if (!match) continue;
    const prefix = match[1] ?? '';
    const slot = match[2]!.startsWith('lat') ? 'lat' : 'lon';
    const bound = slot === 'lat' ? 90 : 180;
    if (!(Number(column.min) >= -bound && Number(column.max) <= bound)) continue;
    const pair = pairs.get(prefix) ?? {};
    pair[slot] ??= column;
    pairs.set(prefix, pair);
  }
  const exact = pairs.get('');
  return exact?.lat && exact.lon ? exact : [...pairs.values()].find(({ lat, lon }) => lat && lon);
}

interface Columns extends Coordinates {
  numeric: Column[];
  time?: Column;
  categories: Column[];
  summaryKey?: Column;
  anyCategory?: Column;
  rowCount: number;
}

function categoryBar(
  x: Column | undefined,
  y: Column | undefined,
  title: string,
): Recipe | undefined {
  return x && y ? { kind: 'bar', title, axes: { x: x.id, y: y.id } } : undefined;
}

/** Ordered from named geographic coordinates and time series to general distributions. */
export const RULES: readonly ((c: Columns) => Recipe | undefined)[] = [
  ({ lat, lon }) =>
    lat && lon
      ? { kind: 'scatterGeo', title: 'Locations on a map', axes: { lat: lat.id, lon: lon.id } }
      : undefined,
  ({ time, numeric }) => {
    const y = numeric.find((column) => column !== time);
    return time && y
      ? { kind: 'line', title: 'Trend over time', axes: { x: time.id, y: y.id } }
      : undefined;
  },
  ({ summaryKey, numeric: [y] }) => categoryBar(summaryKey, y, 'Values by category'),
  ({ numeric: [x, y], rowCount }) =>
    x && y
      ? {
          kind: 'scatter',
          title: rowCount >= DENSITY_ROWS ? 'Point density' : 'Relationship between two numbers',
          axes: { x: x.id, y: y.id },
          density: rowCount >= DENSITY_ROWS,
        }
      : undefined,
  ({ summaryKey, categories: [x], numeric: [y] }) =>
    summaryKey ? undefined : categoryBar(x, y, 'Totals by category'),
  ({ categories: [x], numeric: [y] }) =>
    x && y ? { kind: 'box', title: 'Spread by category', axes: { x: x.id, y: y.id } } : undefined,
  ({ numeric: [x, y, z] }) =>
    x && y && z
      ? {
          kind: 'scatter3d',
          title: 'Three numeric dimensions',
          axes: { x: x.id, y: y.id, z: z.id },
        }
      : undefined,
  ({ categories: [group, detail], numeric: [value] }) =>
    group && detail
      ? {
          kind: 'treemap',
          title: 'Nested categories',
          axes: {
            group: group.id,
            detail: detail.id,
            value: name(value && Number(value.min) >= 0 ? value : undefined),
          },
        }
      : undefined,
  ({ numeric: [x], anyCategory }) =>
    x || anyCategory
      ? {
          kind: 'histogram',
          title: x ? 'Distribution of values' : 'Counts by value',
          axes: { x: (x ?? anyCategory)!.id },
        }
      : undefined,
];

export function suggest(columns: readonly Column[], rowCount: number): Recipe[] {
  const present = columns.filter((column) => column.distinct > 0);
  const numeric = present.filter((column) => column.kind === 'numeric');
  // Repeated numeric years may belong to different entities that would be joined by one line.
  const time =
    present.find((column) => column.kind === 'date') ??
    numeric.find(
      (column) =>
        year(column) &&
        !column.distinctCapped &&
        column.distinct >= 2 &&
        column.distinct === rowCount - column.missing,
    );
  const map = coordinates(numeric);
  const first = columns[0];
  const summaryKey =
    !map && first && category(first) && first.distinct === rowCount ? first : undefined;
  const inputs = {
    numeric,
    time,
    categories: present.filter(category),
    summaryKey,
    anyCategory: present.find((column) => column.kind === 'categorical'),
    ...map,
    rowCount,
  };
  return RULES.flatMap((rule) => {
    const recipe = rule(inputs);
    return recipe ? [recipe] : [];
  });
}

export const SLOTS: Readonly<Record<ChartKind, readonly Slot[]>> = {
  line: ['x', 'y', 'color', 'facetCol'],
  scatter: ['x', 'y', 'color', 'facetCol'],
  bar: ['x', 'y', 'color', 'facetCol'],
  box: ['x', 'y', 'color', 'facetCol'],
  histogram: ['x', 'color', 'facetCol'],
  scatterGeo: ['lat', 'lon', 'color'],
  scatter3d: ['x', 'y', 'z', 'color'],
  treemap: ['group', 'detail', 'value'],
};
export const OPTIONAL = new Set<Slot>(['color', 'facetCol', 'value']);
const categoricalSlots = new Set<Slot>(['group', 'detail', 'facetCol']);

export function slotAllows(recipe: Recipe, slot: Slot, c: Column): boolean {
  if (slot === 'color') return c.kind === 'numeric' || (category(c) && c.distinct <= 16);
  if (slot === 'facetCol') return !recipe.density && category(c) && c.distinct <= 6;
  if (categoricalSlots.has(slot)) return category(c);
  if (slot === 'value') return c.kind === 'numeric' && Number(c.min) >= 0;
  if (slot === 'x') {
    if (recipe.kind === 'line') return c.kind === 'date' || year(c);
    if (recipe.kind === 'bar' || recipe.kind === 'box') return category(c);
    if (recipe.kind === 'histogram') return c.kind !== 'date';
  }
  return c.kind === 'numeric';
}

export interface ChartInput {
  rows: Record<string, Cell>[];
  options: Record<string, unknown>;
}

export function thin<T>(rows: readonly T[], limit: number): T[] {
  const n = Math.min(limit, rows.length);
  return Array.from({ length: n }, (_, i) => rows[Math.floor((i * rows.length) / n)]!);
}

/** Only columns used by this chart are in its exported data. Never include the whole source. */
export function chartInput(
  table: OpenTable,
  columns: readonly Column[],
  recipe: Recipe,
  limit = PLOT_LIMIT,
): ChartInput {
  const slots = SLOTS[recipe.kind];
  const usage = slots
    .flatMap((slot) => {
      const id = recipe.axes[slot];
      const index = columns.findIndex((column) => column.id === id);
      return index >= 0 ? [{ slot, column: columns[index]!, index }] : [];
    })
    .filter(({ slot }) => !recipe.density || (slot !== 'color' && slot !== 'facetCol'));
  const used = [...new Map(usage.map((entry) => [entry.column.id, entry])).values()];
  const label = Object.fromEntries(used.map(({ column }) => [column.id, column.label]));
  const kind = new Map<string, Kind>(used.map(({ column }) => [column.id, column.kind]));
  const options: Record<string, unknown> = { labels: label };
  for (const { slot, column } of usage) {
    if (slot === 'group' || slot === 'detail' || slot === 'value') continue;
    options[slot] = column.id;
  }
  if (recipe.kind === 'treemap') {
    options['path'] = [recipe.axes.group, recipe.axes.detail].filter(Boolean);
    if (recipe.axes.value) options['values'] = recipe.axes.value;
  }
  const rows = thin(table.rows, limit).map((row) =>
    Object.fromEntries(
      used.map(({ column, index }) => [column.id, cast(row[index] ?? null, kind.get(column.id)!)]),
    ),
  );
  // Invalid values introduced by a type correction are gaps. For hierarchical paths, omit
  // incomplete leaves rather than allowing missing intermediate levels to invalidate the chart.
  const ready =
    recipe.kind === 'treemap'
      ? rows.filter((r) => (options['path'] as string[]).every((id) => r[id] !== null))
      : rows;
  if (recipe.kind === 'line') {
    const x = recipe.axes.x!;
    ready.sort((a, b) => String(a[x] ?? '').localeCompare(String(b[x] ?? '')));
  }
  return { rows: ready, options };
}
