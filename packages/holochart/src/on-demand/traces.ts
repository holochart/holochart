/**
 * The trace types `@mk7s/holochart/auto` loads when a figure uses them (SPLIT-5): every type but
 * the tile maps, whose MapLibre is an optional install. The compiler checks that the table is
 * complete. Each loader registers its types with the shared registry, as importing the entry does.
 */
import { isPlainObject, type AnyFigure } from '@mk7s/holochart-core';
import type { ChartRegistry } from '@mk7s/holochart-runtime';
import type { TraceTypes } from '../generated/figure.ts';

type TileMap = `${'scatter' | 'choropleth' | 'density'}map${'' | 'box'}`;

/**
 * A trace type that `@mk7s/holochart/auto` loads on demand (see {@link preload}).
 *
 * @example
 * ```ts
 * import { preload, type AutoTrace } from '@mk7s/holochart/auto';
 *
 * const types: AutoTrace[] = ['scatter', 'bar'];
 * await preload(types);
 * ```
 */
export type AutoTrace = Exclude<keyof TraceTypes, TileMap>;

const geo = () => import('../setup/geo.ts');
const graph = () => import('../setup/graph.ts');
const distributions = () => import('../distributions.ts');

const TRACES: Readonly<Record<AutoTrace, () => Promise<unknown>>> = {
  bar: () => import('../generated/entries/bar.ts'),
  bar3d: () => import('../generated/entries/bar3d.ts'),
  barpolar: () => import('../generated/entries/barpolar.ts'),
  beeswarm: distributions,
  box: () => import('../generated/entries/box.ts'),
  candlestick: () => import('../generated/entries/candlestick.ts'),
  carpet: () => import('../generated/entries/carpet.ts'),
  chord: graph,
  choropleth: geo,
  cone: () => import('../generated/entries/cone.ts'),
  contour: () => import('../generated/entries/contour.ts'),
  decisiontree: () => import('../setup/decisiontree.ts'),
  funnel: () => import('../generated/entries/funnel.ts'),
  funnelarea: () => import('../generated/entries/funnelarea.ts'),
  graph,
  graph3d: () => import('../setup/graph3d.ts'),
  heatmap: () => import('../generated/entries/heatmap.ts'),
  histogram: () => import('../generated/entries/histogram.ts'),
  histogram2d: () => import('../generated/entries/histogram2d.ts'),
  histogram2dcontour: () => import('../generated/entries/histogram2dcontour.ts'),
  horizon: distributions,
  icicle: () => import('../generated/entries/icicle.ts'),
  image: () => import('../generated/entries/image.ts'),
  indicator: () => import('../generated/entries/indicator.ts'),
  isosurface: () => import('../generated/entries/isosurface.ts'),
  mesh3d: () => import('../generated/entries/mesh3d.ts'),
  ohlc: () => import('../generated/entries/ohlc.ts'),
  parcats: () => import('../generated/entries/parcats.ts'),
  parcoords: () => import('../generated/entries/parcoords.ts'),
  pie: () => import('../generated/entries/pie.ts'),
  ridgeline: distributions,
  quiver: () => import('../generated/entries/quiver.ts'),
  sankey: () => import('../generated/entries/sankey.ts'),
  scatter: () => import('../generated/entries/scatter.ts'),
  scatter3d: () => import('../generated/entries/scatter3d.ts'),
  scattergeo: geo,
  contourcarpet: () => import('../generated/entries/contourcarpet.ts'),
  scattercarpet: () => import('../generated/entries/scattercarpet.ts'),
  scatterpolar: () => import('../generated/entries/scatterpolar.ts'),
  scattersmith: () => import('../generated/entries/scattersmith.ts'),
  scatterternary: () => import('../generated/entries/scatterternary.ts'),
  splom: () => import('../generated/entries/splom.ts'),
  streamtube: () => import('../generated/entries/streamtube.ts'),
  sunburst: () => import('../generated/entries/sunburst.ts'),
  surface: () => import('../generated/entries/surface.ts'),
  table: () => import('../generated/entries/table.ts'),
  treemap: () => import('../generated/entries/treemap.ts'),
  violin: () => import('../generated/entries/violin.ts'),
  volume: () => import('../generated/entries/volume.ts'),
  waterfall: () => import('../generated/entries/waterfall.ts'),
};

export const AUTO_TRACES = Object.keys(TRACES) as readonly AutoTrace[];

/** The loadable type a trace's `type` names, with Plotly's GL aliases as core reads them. */
export function autoTrace(type: unknown): AutoTrace | undefined {
  // No `type` is a scatter, as in the defaults.
  const name = String(type ?? 'scatter').replace(/^(scatter(?:polar)?)gl$/, '$1');
  return Object.hasOwn(TRACES, name) ? (name as AutoTrace) : undefined;
}

/** Fetch and register the types that are missing. Returns nothing when all are there. */
export function loadTraces(
  registry: ChartRegistry,
  types: Iterable<AutoTrace>,
): void | Promise<void> {
  const missing = [...new Set(types)].filter((type) => !registry.getTrace(type));
  if (missing.length === 0) return;
  return Promise.all([...new Set(missing.map((type) => TRACES[type]))].map((load) => load())).then(
    () => undefined,
  );
}

/** `layout` attributes a trace module brings, and the smallest type that has each. */
export const LAYOUT_OWNERS: Readonly<Record<string, AutoTrace>> = {
  barcornerradius: 'bar',
  bargap: 'bar',
  bargroupgap: 'bar',
  barmode: 'bar',
  barnorm: 'bar',
  boxgap: 'box',
  boxgroupgap: 'box',
  boxmode: 'box',
  coloraxis: 'scatter',
  colorscale: 'scatter',
  colorscaleInterpolation: 'scatter',
  extendfunnelareacolors: 'funnelarea',
  extendiciclecolors: 'icicle',
  extendpiecolors: 'pie',
  extendsunburstcolors: 'sunburst',
  extendtreemapcolors: 'treemap',
  funnelareacolorway: 'funnelarea',
  funnelgap: 'funnel',
  funnelgroupgap: 'funnel',
  funnelmode: 'funnel',
  geo: 'scattergeo',
  hiddenlabels: 'pie',
  iciclecolorway: 'icicle',
  piecolorway: 'pie',
  polar: 'scatterpolar',
  scattergap: 'scatter',
  scattermode: 'scatter',
  scene: 'scatter3d',
  sunburstcolorway: 'sunburst',
  smith: 'scattersmith',
  ternary: 'scatterternary',
  treemapcolorway: 'treemap',
  violingap: 'violin',
  violingroupgap: 'violin',
  violinmode: 'violin',
  waterfallgap: 'waterfall',
  waterfallgroupgap: 'waterfall',
  waterfallmode: 'waterfall',
};

/** The trace types of a figure. A frame changes the figure's traces, not their types. */
export function dataTraces(figure: AnyFigure): Set<AutoTrace> {
  const types = new Set<AutoTrace>();
  for (const trace of Array.isArray(figure.data) ? (figure.data as unknown[]) : []) {
    const type = isPlainObject(trace) ? autoTrace(trace['type']) : undefined;
    if (type) types.add(type);
  }
  return types;
}

/**
 * The types that bring the layout attributes no registered trace has: `barmode` with no bars, or an
 * empty `scene`, which draws. Without them the attribute would count as unknown.
 */
export function layoutTraces(registry: ChartRegistry, figure: AnyFigure): Set<AutoTrace> {
  const types = new Set<AutoTrace>();
  const known = registry.core.getLayoutSchema().children;
  for (const key of Object.keys(figure.layout ?? {})) {
    const name = key.replace(/\d+$/, '');
    if (Object.hasOwn(LAYOUT_OWNERS, name) && !Object.hasOwn(known, name)) {
      types.add(LAYOUT_OWNERS[name]!);
    }
  }
  return types;
}
