/**
 * The JSON form of Express (backlogv3 V3-AG6): a few keys an agent writes instead of a figure.
 *
 * ```json
 * {
 *   "datasets": { "sales": { "month": ["Jan", "Feb"], "revenue": [12, 30], "region": ["N", "S"] } },
 *   "express": "bar", "dataset": "sales", "x": "month", "y": "revenue", "color": "region",
 *   "layout": { "title": { "text": "Revenue" } }
 * }
 * ```
 *
 * `express` names the function (`scatter`, `line`, `bar`, `histogram`, `pie`, …, the names of
 * `hx`), every other key is that function's option of the same name, except: `data` (rows or
 * columns) or `dataset` (a name in `datasets`) is the table; `layout` and `config` are merged over
 * the figure the function returns. So `{ "express": "scatter", "x": "a" }` is
 * `hx.scatter(table, { x: 'a' })`.
 */
import type { FigureInput } from '@mk7s/holochart-core';
import { area, line, scatter } from '../charts/scatter.ts';
import { bar, timeline } from '../charts/bar.ts';
import { box, histogram, strip, violin } from '../charts/distribution.ts';
import { densityContour, densityHeatmap } from '../charts/density.ts';
import { ecdf } from '../charts/ecdf.ts';
import { funnel, funnelArea } from '../charts/funnel.ts';
import { choropleth, lineGeo, scatterGeo } from '../charts/geo.ts';
import { adjacencyMatrix, chord, graph } from '../charts/graph.ts';
import { icicle, sunburst, treemap } from '../charts/hierarchy.ts';
import { imshow } from '../charts/imshow.ts';
import { parallelCategories, parallelCoordinates, scatterMatrix } from '../charts/multidim.ts';
import { pie } from '../charts/pie.ts';
import { barPolar, linePolar, scatterPolar } from '../charts/polar.ts';
import { line3d, scatter3d } from '../charts/scatter3d.ts';
import { lineTernary, scatterTernary } from '../charts/ternary.ts';

type SpecFunction = (data: unknown, options: Record<string, unknown>) => unknown;

/** The functions a spec may name, by name. */
const FUNCTIONS: Readonly<Record<string, unknown>> = {
  adjacencyMatrix,
  area,
  bar,
  barPolar,
  box,
  chord,
  choropleth,
  densityContour,
  densityHeatmap,
  ecdf,
  funnel,
  funnelArea,
  graph,
  histogram,
  icicle,
  imshow,
  line,
  line3d,
  lineGeo,
  linePolar,
  lineTernary,
  parallelCategories,
  parallelCoordinates,
  pie,
  scatter,
  scatter3d,
  scatterGeo,
  scatterMatrix,
  scatterPolar,
  scatterTernary,
  strip,
  sunburst,
  timeline,
  treemap,
  violin,
};

/** The names `express` accepts. */
export const SPEC_FUNCTIONS: readonly string[] = Object.keys(FUNCTIONS);

/** Keys of a spec that are not options of the function. */
const RESERVED = new Set(['express', 'data', 'dataset', 'datasets', 'layout', 'config']);

/** The JSON form of an Express call. @experimental */
export interface ExpressSpec {
  /** The function: `'scatter'`, `'bar'`, … (see {@link SPEC_FUNCTIONS}). */
  readonly express: string;
  /** The table: rows (`[{ … }]`) or columns (`{ col: [...] }`). */
  readonly data?: unknown;
  /** The table, by name in {@link datasets}. */
  readonly dataset?: string;
  readonly datasets?: Readonly<Record<string, unknown>>;
  /** Merged over the figure's layout (objects key by key). */
  readonly layout?: Readonly<Record<string, unknown>>;
  readonly config?: Readonly<Record<string, unknown>>;
  /** Every other key is an option of the function. */
  readonly [option: string]: unknown;
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && !ArrayBuffer.isView(v);

/** Whether `value` is a spec rather than a figure: an object with a string `express`. */
export function isExpressSpec(value: unknown): value is ExpressSpec {
  return isObject(value) && typeof value['express'] === 'string';
}

/** `over` merged into `base`, plain objects key by key (arrays and values replace). */
function merge(
  base: Record<string, unknown>,
  over: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(over)) {
    if (key === '__proto__') continue;
    const prior = out[key];
    out[key] = isObject(prior) && isObject(value) ? merge(prior, value) : value;
  }
  return out;
}

/**
 * The figure a spec describes: `hx[spec.express](table, options)` with `layout` and `config`
 * merged over it.
 * @throws {TypeError} For an unknown function name, a missing dataset, or both `data` and `dataset`.
 * @experimental
 */
export function fromSpec(spec: ExpressSpec): FigureInput {
  const name = spec.express;
  const fn = Object.hasOwn(FUNCTIONS, name) ? FUNCTIONS[name] : undefined;
  if (typeof fn !== 'function') {
    throw new TypeError(`Unknown express function '${name}': one of ${SPEC_FUNCTIONS.join(', ')}`);
  }
  if (spec.data !== undefined && spec.dataset !== undefined) {
    throw new TypeError('An express spec gives data or dataset, not both');
  }
  let table: unknown = spec.data;
  if (spec.dataset !== undefined) {
    const datasets = spec.datasets;
    if (!isObject(datasets) || !Object.hasOwn(datasets, spec.dataset)) {
      throw new TypeError(`Dataset '${spec.dataset}' is not in datasets`);
    }
    table = datasets[spec.dataset];
    if (isObject(table) && typeof table['url'] === 'string') {
      throw new TypeError(`Dataset '${spec.dataset}' is a URL, not columns`);
    }
  }
  const options: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(spec)) {
    if (!RESERVED.has(key) && key !== '__proto__') options[key] = value;
  }
  const figure = (fn as SpecFunction)(table, options) as FigureInput;
  return {
    ...figure,
    layout: merge((figure.layout ?? {}) as Record<string, unknown>, spec.layout ?? {}),
    ...(spec.config !== undefined
      ? { config: merge((figure.config ?? {}) as Record<string, unknown>, spec.config) }
      : {}),
  } as FigureInput;
}
