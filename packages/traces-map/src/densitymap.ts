import {
  attr,
  commonTraceAttributes,
  isArrayLike,
  toNumber,
  type FullTrace,
} from '@mk7s/holochart-core';
import type { HoverPoint, SyncTraceModule } from '@mk7s/holochart-runtime';
import { createLazyTraceRenderer } from '@mk7s/holochart-runtime/view';
import type { Viewport } from '@mk7s/holochart-render';
import type { PointIndex } from '@mk7s/holochart-render/picking';
import {
  calculateDensity,
  DEFAULT_DENSITY_RADIUS,
  MAX_DENSITY_RADIUS,
  MIN_DENSITY_RADIUS,
} from './density-data.ts';
import { nearestGroundPoint } from './ground-hover.ts';
import { loadMapKeyboard } from './keyboard-loader.ts';
import { mapOf, mapSubplot, readMapLayout } from './layout.ts';
import {
  mapColorbar,
  mapColorbarAttributes,
  mapColorMapping,
  shadedMapLayoutSchema,
  supplyShadedMapLayout,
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

export type Calc = ReturnType<typeof calculateDensity>;

export function colorMaximum(trace: FullTrace, calc: Calc): number {
  const max = Number(trace['zmax']);
  return max > 0 ? max : calc.intensity;
}

export const views = new WeakMap<Calc, { viewport: Viewport; height: number; index: PointIndex }>();

function valueAt(value: unknown, point: number): unknown {
  return isArrayLike(value) ? value[point] : value;
}

export function eventData(trace: FullTrace, point: number) {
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

export function samplePoint(
  trace: FullTrace,
  pointIndex: number,
  px: number,
  py: number,
  distance = 0,
): HoverPoint {
  const fields = eventData(trace, pointIndex);
  return { pointIndex, distance, px, py, hoverText: label(trace, pointIndex, fields), fields };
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
  layoutSchema: shadedMapLayoutSchema,
  supplyLayoutDefaults: supplyShadedMapLayout,
  meta: {
    description: 'A weighted density surface on a Web Mercator tile map.',
    plotlyEquivalent: 'densitymap',
    docsPage: 'tile-maps',
  },
  supplyDefaults: (input, _out, { coerce }) => {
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
    supplyMapColorbarDefaults(input, coerce);
  },
  colorbar: (trace, ctx, calc) =>
    calc?.hasCoordinates
      ? mapColorbar(mapColorMapping(trace, ctx.fullLayout, 0, colorMaximum(trace, calc)))
      : null,
  subplotDomain: (trace, layout) => readMapLayout(layout[mapOf(trace)]).domain,
  calc: calculateDensity,
  hoverPoints: (calc, trace, query) => {
    const view = views.get(calc);
    if (!view) return [];
    const hit = nearestGroundPoint(view.viewport, query, calc, view.index);
    if (!hit) return [];
    const { pointIndex, cx, cy, distance } = hit;
    return [samplePoint(trace, pointIndex, cx, view.height - cy, distance)];
  },
  a11y: loadMapKeyboard,
  eventData: (_calc, trace, pointIndex) => eventData(trace, pointIndex),
  plot: /* @__PURE__ */ createLazyTraceRenderer('densitymap', () =>
    import('./density-view.ts').then((m) => m.densityMapRenderer),
  ),
};

/**
 * Legacy trace spelling for weighted density on a MapLibre subplot.
 * @example
 * ```ts
 * const data = [{ type: 'densitymapbox', lon: [2.35], lat: [48.86], z: [4] }];
 * ```
 */
export const densitymapbox: typeof densitymap = { ...densitymap, type: 'densitymapbox' };
