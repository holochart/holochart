import { attr, commonTraceAttributes, type FullTrace } from '@mk7s/holochart-core';
import { domainRect, type SyncTraceModule, type TracePlotContext } from '@mk7s/holochart-runtime';
import type { Viewport } from '@mk7s/holochart-render';
import { DensityLayer } from './density-layer.ts';
import {
  mapAttributes,
  mapOf,
  mapSubplot,
  mercator,
  readMapLayout,
  supplyMapLayout,
} from './layout.ts';
import { palette } from './palette.ts';

const schema = attr.object({
  ...commonTraceAttributes,
  subplot: mapSubplot,
  lon: attr.dataArray({ editType: 'calc', description: 'Longitudes of weighted points.' }),
  lat: attr.dataArray({ editType: 'calc', description: 'Latitudes of weighted points.' }),
  z: attr.dataArray({
    editType: 'calc',
    description: 'Non-negative point weights. The default is 1.',
  }),
  zmax: attr.number({
    min: 0,
    editType: 'style',
    description: 'Accumulated weight at the top of the colorscale.',
  }),
  radius: attr.number({
    min: 1,
    max: 100,
    dflt: 20,
    editType: 'style',
    description: 'Radius of the density kernel, in CSS pixels.',
  }),
  colorscale: attr.any({
    editType: 'style',
    description: 'A named colorscale or list of [stop, color] pairs.',
  }),
  reversescale: attr.boolean({ editType: 'style', description: 'Reverse the colorscale.' }),
});

function calculate(trace: FullTrace) {
  const lon = trace['lon'] as ArrayLike<unknown> | undefined,
    lat = trace['lat'] as ArrayLike<unknown> | undefined;
  const values = trace['z'] as ArrayLike<unknown> | undefined;
  const n = Math.min(lon?.length ?? 0, lat?.length ?? 0);
  const x = new Float64Array(n),
    y = new Float64Array(n),
    weight = new Float64Array(n);
  let intensity = 1;
  for (let i = 0; i < n; i++) {
    const lng = lon![i],
      phi = lat![i],
      value = values ? values[i] : 1;
    [x[i], y[i]] = mercator(
      typeof lng === 'number' ? lng : NaN,
      typeof phi === 'number' ? phi : NaN,
    );
    weight[i] = typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : 0;
    if (Number.isFinite(x[i]! + y[i]!)) intensity = Math.max(intensity, weight[i]!);
  }
  return { x, y, weight, intensity };
}
type Calc = ReturnType<typeof calculate>;

class DensityMapView {
  #layer?: DensityLayer;
  #viewport?: Viewport;

  update(ctx: TracePlotContext<Calc>) {
    if (!ctx.plotArea || !ctx.subplotViewport) return;
    const id = mapOf(ctx.trace);
    const domain = readMapLayout(ctx.fullLayout[id]).domain;
    const rect = domainRect(ctx.plotArea, domain.x, domain.y);
    const viewport = ctx.subplotViewport(id, { kind: '2d', rect });
    if (this.#layer && this.#viewport !== viewport) {
      ctx.remove(this.#layer);
      this.#layer = undefined;
    }
    this.#viewport = viewport;
    const max = Number(ctx.trace['zmax']);
    const data = {
      ...ctx.calc,
      intensity: max > 0 ? max : ctx.calc.intensity,
      opacity: Number(ctx.trace['opacity'] ?? 1),
      radius: Number(ctx.trace['radius'] ?? 20),
      ramp: palette(ctx.trace['colorscale'], ctx.trace['reversescale'] === true),
    };
    if (!this.#layer) {
      this.#layer = new DensityLayer(data);
      ctx.add(this.#layer, viewport);
    } else this.#layer.update(data);
  }
}

/**
 * Accumulate weighted point kernels on a Web Mercator tile map.
 * @example
 * ```ts
 * const data = [{ type: 'densitymap', lon: [2.35], lat: [48.86], z: [4], radius: 30 }];
 * ```
 */
export const densitymap: SyncTraceModule<Calc, typeof schema.children> = {
  type: 'densitymap',
  categories: ['domain'],
  schema,
  layoutSchema: { map: mapAttributes },
  supplyLayoutDefaults: supplyMapLayout,
  meta: {
    description: 'A weighted density surface on a Web Mercator tile map.',
    plotlyEquivalent: 'densitymap',
    docsPage: 'tile-maps',
  },
  supplyDefaults: (_input, _out, { coerce }) => {
    for (const field of [
      'subplot',
      'lon',
      'lat',
      'z',
      'zmax',
      'radius',
      'colorscale',
      'reversescale',
    ])
      coerce(field);
  },
  subplotDomain: (trace, layout) => readMapLayout(layout[mapOf(trace)]).domain,
  calc: calculate,
  plot: {
    create: (ctx) => {
      const view = new DensityMapView();
      view.update(ctx);
      return view;
    },
  },
};

/**
 * Legacy trace spelling for weighted density on a MapLibre subplot.
 * @example
 * ```ts
 * const data = [{ type: 'densitymapbox', lon: [2.35], lat: [48.86], z: [4] }];
 * ```
 */
export const densitymapbox: typeof densitymap = { ...densitymap, type: 'densitymapbox' };
