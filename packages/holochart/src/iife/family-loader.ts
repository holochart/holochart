import { isPlainObject, type AnyFigure } from '@mk7s/holochart-core';
import { registry, type ChartRegistry, type Registrable } from '@mk7s/holochart-runtime';
import { companion } from 'holochart:load-classic';
import { registerMissing } from './family-pack.ts';

interface Pack {
  readonly modules: readonly Registrable[];
}

const loaders = {
  stats: companion<Pack>('stats', 'HolochartStats'),
  sci: companion<Pack>('sci', 'HolochartSci'),
  hier: companion<Pack>('hier', 'HolochartHier'),
  finance: companion<Pack>('finance', 'HolochartFinance'),
  express: companion<Pack>('express', 'HolochartExpress'),
};
type Family = keyof typeof loaders;

const traces: Record<Exclude<Family, 'express'>, readonly string[]> = {
  stats: [
    'histogram',
    'histogram2d',
    'histogram2dcontour',
    'box',
    'violin',
    'splom',
    'parcoords',
    'parcats',
  ],
  sci: ['heatmap', 'image', 'contour', 'scatterpolar', 'barpolar'],
  hier: ['sunburst', 'treemap', 'icicle', 'sankey'],
  finance: ['ohlc', 'candlestick', 'waterfall', 'funnel', 'funnelarea', 'indicator'],
};
const families = new Map<string, Family>();
for (const family of Object.keys(traces) as (keyof typeof traces)[])
  for (const trace of traces[family]) families.set(trace, family);

async function loadFamily(family: Family, doc: Document): Promise<Pack> {
  // The scientific pack uses the histogram grid and contour engines from the stats pack.
  if (family === 'sci') await loaders.stats.load(doc);
  return loaders[family].load(doc);
}

/** Fetch the companions for the requested trace types or families without drawing a chart. */
export async function preload(types: readonly string[], doc = document): Promise<void> {
  const needed = new Set<Family>();
  for (const type of types) {
    if (Object.hasOwn(loaders, type)) needed.add(type as Family);
    else if (!registry.getTrace(type)) {
      const family = families.get(type);
      if (family) needed.add(family);
    }
  }
  await Promise.all([...needed].map((family) => loadFamily(family, doc)));
}

/** Used before defaults, including on updates that introduce a family the chart didn't use. */
export function loadClassicTraces(
  target: ChartRegistry,
  data: AnyFigure['data'],
  doc: Document,
): void | Promise<void> {
  let needed: Set<Family> | undefined;
  for (const trace of data ?? []) {
    const type = isPlainObject(trace) ? trace['type'] : undefined;
    if (typeof type !== 'string') continue;
    const family = families.get(type);
    if (family && !target.getTrace(type)) (needed ??= new Set()).add(family);
  }
  if (!needed) return;
  return Promise.all([...needed].map((family) => loadFamily(family, doc))).then((packs) => {
    for (const pack of packs) registerMissing(target, pack.modules);
  });
}
