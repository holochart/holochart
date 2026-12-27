import { attr, commonTraceAttributes, toNumber, type FullTrace } from '@mk7s/holochart-core';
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
import { mapHoverText, valueAt } from './map-text.ts';
import { loadMapA11y } from './a11y-loader.ts';
import { mapOf, mapSubplot, readMapLayout } from './layout.ts';
import {
  mapColorbar,
  mapColorscaleAttributes,
  shadedMapLayoutSchema,
  supplyShadedMapLayout,
  supplyMapColorscaleDefaults,
} from './palette.ts';

const schema = attr.object({
  ...commonTraceAttributes,
  ...mapColorscaleAttributes,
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
  radius: attr.number({
    min: MIN_DENSITY_RADIUS,
    max: MAX_DENSITY_RADIUS,
    dflt: DEFAULT_DENSITY_RADIUS,
    arrayOk: true,
    editType: 'style',
    description: 'Density kernel radius in CSS pixels, shared or per sample.',
  }),
  below: attr.string({
    editType: 'none',
    description: 'Accepted for compatibility. Traces draw above the basemap.',
  }),
  text: attr.string({ arrayOk: true, editType: 'none', description: 'Text for hover labels.' }),
});

export type Calc = ReturnType<typeof calculateDensity>;

export const views = new WeakMap<Calc, { viewport: Viewport; height: number; index: PointIndex }>();

export function eventData(trace: FullTrace, point: number) {
  return {
    lon: toNumber(valueAt(trace['lon'], point)),
    lat: toNumber(valueAt(trace['lat'], point)),
    z: toNumber(valueAt(trace['z'], point)),
  };
}

export function samplePoint(
  trace: FullTrace,
  pointIndex: number,
  px: number,
  py: number,
  distance = 0,
): HoverPoint {
  const fields = eventData(trace, pointIndex);
  return {
    pointIndex,
    distance,
    px,
    py,
    hoverText: mapHoverText(trace, pointIndex, fields),
    fields,
  };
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
    for (const field of ['subplot', 'lon', 'lat', 'z', 'radius', 'below', 'text']) coerce(field);
    supplyMapColorscaleDefaults(input, coerce);
  },
  colorbar: (trace, ctx, calc) =>
    calc?.hasCoordinates ? mapColorbar(trace, ctx.fullLayout, [0, calc.intensity]) : null,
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
  a11y: loadMapA11y,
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
