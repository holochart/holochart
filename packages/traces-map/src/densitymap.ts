import {
  attr,
  commonTraceAttributes,
  isArrayLike,
  toNumber,
  type FullTrace,
} from '@mk7s/holochart-core';
import { domainRect, type SyncTraceModule, type TracePlotContext } from '@mk7s/holochart-runtime';
import type { Viewport } from '@mk7s/holochart-render';
import { PointIndex } from '@mk7s/holochart-render/picking';
import {
  DEFAULT_DENSITY_RADIUS,
  DensityLayer,
  MAX_DENSITY_RADIUS,
  MIN_DENSITY_RADIUS,
} from './density-layer.ts';
import { nearestGroundPoint } from './ground-hover.ts';
import {
  mapAttributes,
  mapOf,
  mapSubplot,
  mercator,
  readMapLayout,
  supplyMapLayout,
} from './layout.ts';
import {
  mapColorbar,
  mapColorbarAttributes,
  palette,
  supplyMapColorbarDefaults,
} from './palette.ts';

const schema = attr.object({
  ...commonTraceAttributes,
  ...mapColorbarAttributes,
  hoverinfo: attr.flaglist({
    flags: ['x', 'y', 'lon', 'lat', 'z', 'text', 'name'],
    extras: ['all', 'none', 'skip'],
    arrayOk: true,
    editType: 'none',
    description:
      "Which fields hover labels show. Use `lon` and `lat` for coordinates and `z` for the sample weight. `'skip'` also turns hover events off for the trace.",
  }),
  subplot: mapSubplot,
  lon: attr.dataArray({ editType: 'calc', description: 'Longitudes of weighted points.' }),
  lat: attr.dataArray({ editType: 'calc', description: 'Latitudes of weighted points.' }),
  z: attr.dataArray({
    editType: 'calc',
    description: 'Non-negative point weights. The default is 1.',
  }),
  zmax: attr.number({
    min: 0,
    editType: ['style', 'layout'],
    description: 'Accumulated weight at the top of the colorscale.',
  }),
  radius: attr.number({
    min: MIN_DENSITY_RADIUS,
    max: MAX_DENSITY_RADIUS,
    dflt: DEFAULT_DENSITY_RADIUS,
    arrayOk: true,
    editType: 'style',
    description: 'Density kernel radius in CSS pixels, shared or per sample.',
  }),
  colorscale: attr.any({
    editType: 'style',
    description: 'A named colorscale or list of [stop, color] pairs.',
  }),
  reversescale: attr.boolean({ editType: 'style', description: 'Reverse the colorscale.' }),
  text: attr.string({ arrayOk: true, editType: 'none', description: 'Text for hover labels.' }),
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
  let hasCoordinates = false;
  for (let i = 0; i < n; i++) {
    [x[i], y[i]] = mercator(toNumber(lon![i]) ?? NaN, toNumber(lat![i]) ?? NaN);
    weight[i] = values ? Math.max(0, toNumber(values[i]) ?? 0) : 1;
    if (Number.isFinite(x[i]! + y[i]!)) {
      hasCoordinates = true;
      intensity = Math.max(intensity, weight[i]!);
    }
  }
  return { x, y, weight, intensity, hasCoordinates };
}
type Calc = ReturnType<typeof calculate>;

function colorMaximum(trace: FullTrace, calc: Calc): number {
  const max = Number(trace['zmax']);
  return max > 0 ? max : calc.intensity;
}

const views = new WeakMap<Calc, { viewport: Viewport; height: number; index: PointIndex }>();

function valueAt(value: unknown, point: number): unknown {
  return isArrayLike(value) ? value[point] : value;
}

function eventData(trace: FullTrace, point: number) {
  return {
    lon: toNumber(valueAt(trace['lon'], point)),
    lat: toNumber(valueAt(trace['lat'], point)),
    z: toNumber(valueAt(trace['z'], point)),
  };
}

function label(trace: FullTrace, i: number, { lon, lat, z }: ReturnType<typeof eventData>) {
  const info = String(valueAt(trace['hoverinfo'], i) ?? 'all').split('+');
  const all = info.includes('all');
  const showLon = all || info.includes('lon') || info.includes('x');
  const showLat = all || info.includes('lat') || info.includes('y');
  const lines: string[] = [];
  if (showLon && showLat) lines.push(`(${lat}°, ${lon}°)`);
  else if (showLon) lines.push(`lon: ${lon}°`);
  else if (showLat) lines.push(`lat: ${lat}°`);
  if (z !== undefined && (all || info.includes('z'))) lines.push(`z: ${z}`);
  if (all || info.includes('text')) {
    const text = valueAt(trace['hovertext'], i) || valueAt(trace['text'], i);
    if (typeof text === 'string' && text) lines.push(text);
  }
  return lines.join('<br>');
}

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
    const previous = views.get(ctx.calc);
    views.set(ctx.calc, {
      viewport,
      height: ctx.viewport.rect.height,
      index: previous?.index ?? new PointIndex(ctx.calc.x, ctx.calc.y),
    });
    const radius = ctx.trace['radius'];
    const data = {
      ...ctx.calc,
      intensity: colorMaximum(ctx.trace, ctx.calc),
      opacity: Number(ctx.trace['opacity'] ?? 1),
      radius: isArrayLike(radius) ? radius : (toNumber(radius) ?? DEFAULT_DENSITY_RADIUS),
      ramp: palette(ctx.trace),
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
      'text',
    ])
      coerce(field);
    supplyMapColorbarDefaults(coerce);
  },
  colorbar: (trace, _ctx, calc) =>
    calc?.hasCoordinates ? mapColorbar(trace, 0, colorMaximum(trace, calc)) : null,
  subplotDomain: (trace, layout) => readMapLayout(layout[mapOf(trace)]).domain,
  calc: calculate,
  hoverPoints: (calc, trace, query) => {
    const view = views.get(calc);
    if (!view) return [];
    const hit = nearestGroundPoint(view.viewport, query, calc, view.index);
    if (!hit) return [];
    const { pointIndex, cx, cy, distance } = hit;
    const fields = eventData(trace, pointIndex);
    return [
      {
        pointIndex,
        distance,
        px: cx,
        py: view.height - cy,
        hoverText: label(trace, pointIndex, fields),
        fields,
      },
    ];
  },
  eventData: (_calc, trace, pointIndex) => eventData(trace, pointIndex),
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
