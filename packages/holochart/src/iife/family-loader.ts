import { isPlainObject, type AnyFigure } from '@mk7s/holochart-core';
import { registry, type ChartRegistry, type Registrable } from '@mk7s/holochart-runtime';
import { companion } from './companion.ts';
import { FAMILY_TRACES as traces } from './family-traces.ts';
import { registerMissing, type ClassicFamily } from './family-pack.ts';

interface Pack {
  readonly modules: readonly Registrable[];
}

const loaders = {
  stats: companion<Pack>('stats', 'HolochartStats'),
  sci: companion<Pack>('sci', 'HolochartSci'),
  carpet: companion<Pack>('carpet', 'HolochartCarpet'),
  contourcarpet: companion<Pack>('contourcarpet', 'HolochartContourcarpet'),
  smith: companion<Pack>('smith', 'HolochartSmith'),
  hier: companion<Pack>('hier', 'HolochartHier'),
  finance: companion<Pack>('finance', 'HolochartFinance'),
  express: companion<Pack>('express', 'HolochartExpress'),
  graph: companion<Pack>('graph', 'HolochartGraph'),
  graph3d: companion<Pack>('graph3d', 'HolochartGraph3d'),
  map: companion<Pack>('map', 'HolochartMap'),
};
type Family = keyof typeof loaders;

/** Called by a family script when it installs (`installFamily`). */
export function provideFamily(family: ClassicFamily, pack: Pack): void {
  loaders[family].provide(pack);
}

const families = new Map<string, Family>(
  (Object.keys(traces) as (keyof typeof traces)[]).flatMap((family) =>
    traces[family].map((trace) => [trace, family] as const),
  ),
);

/** The family of a trace type, with Plotly's GL aliases (`scatterpolargl`) as core reads them. */
const familyOf = (type: string): Family | undefined =>
  families.get(type) ?? families.get(type.replace(/^(scatter(?:polar)?)gl$/, '$1'));

async function loadFamily(family: Family, doc: Document): Promise<Pack> {
  // These packs use the histogram grid and contour engines from the stats pack.
  if (family === 'sci' || family === 'contourcarpet') await loaders.stats.load(doc);
  return loaders[family].load(doc);
}

/** Fetch the companions for the requested trace types or families without drawing a chart. */
export async function preload(types: readonly string[], doc = document): Promise<void> {
  const needed = new Set<Family>();
  for (const type of types) {
    if (Object.hasOwn(loaders, type)) needed.add(type as Family);
    else if (!registry.getTrace(type)) {
      const family = familyOf(type);
      if (family) needed.add(family);
    }
  }
  await Promise.all([...needed].map((family) => loadFamily(family, doc)));
}

const OPTIONAL = /^(?:graph|map)/;

/** Used before defaults, including on updates that introduce a family the chart didn't use. */
export function loadClassicTraces(
  target: ChartRegistry,
  { data }: AnyFigure,
  doc: Document,
): void | Promise<void> {
  let needed: Set<Family> | undefined;
  for (const trace of data ?? []) {
    const type = isPlainObject(trace) ? trace['type'] : undefined;
    if (typeof type !== 'string') continue;
    const family = familyOf(type);
    if (family && !target.getTrace(type)) (needed ??= new Set()).add(family);
  }
  if (!needed) return;
  return Promise.all(
    [...needed].map((family) =>
      loadFamily(family, doc)
        .then((pack) => registerMissing(target, pack.modules))
        .catch((error: unknown) => {
          // Hosts that inline the scripts (the notebook widget) may leave these out, and `graph3d`
          // needs the 3D add-on: draw the figure's other traces, as for any unknown trace type.
          if (!OPTIONAL.test(family)) throw error;
          console.warn(`[holochart] ${String(error)}`);
        }),
    ),
  ).then(() => undefined);
}
