import {
  attr,
  commonTraceAttributes,
  getIn,
  isPlainObject,
  isArrayLike,
  toNumber,
  toRGBA,
  type FullTrace,
  type FullLayout,
} from '@mk7s/holochart-core';
import {
  createLazyFillPrimitive,
  LinePrimitive,
  pointInPolygon,
  type LazyFillPrimitive,
  type Viewport,
} from '@mk7s/holochart-render';
import {
  domainRect,
  type HoverPoint,
  type SyncTraceModule,
  type TracePlotContext,
} from '@mk7s/holochart-runtime';
import { geojsonAssets, GeojsonRequest, geojsonUrl } from './geojson.ts';
import { mapHoverText, valueAt } from './map-text.ts';
import { loadMapA11y } from './a11y-loader.ts';
import { mapOf, mapSubplot, mercator, readMapLayout, shadedMapOrder } from './layout.ts';

import {
  mapColorbar,
  mapColor,
  mapColorMapping,
  mapColorscaleAttributes,
  shadedMapLayoutSchema,
  supplyShadedMapLayout,
  supplyMapColorscaleDefaults,
} from './palette.ts';

import {
  DESELECT_DIM,
  mapSelection,
  regionCenter,
  regionSelectionStyle,
  selectionMarker,
  type GeoRings,
} from './selection.ts';

const schema = attr.object({
  ...commonTraceAttributes,
  ...mapColorscaleAttributes,
  hoverinfo: attr.flaglist({
    flags: ['location', 'z', 'text', 'name'],
    extras: ['all', 'none', 'skip'],
    arrayOk: true,
    editType: 'none',
    description: "Which fields hover labels show. `'skip'` also turns hover events off.",
  }),
  subplot: mapSubplot,
  locations: attr.dataArray({
    editType: 'calc',
    description: 'Identities of the GeoJSON regions.',
  }),
  z: attr.dataArray({ editType: 'calc', description: 'Value of each region, in location order.' }),
  geojson: attr.any({
    editType: 'calc',
    description: 'A GeoJSON FeatureCollection, Feature, or HTTP(S) URL to either.',
  }),
  featureidkey: attr.string({
    editType: 'calc',
    dflt: 'id',
    description: 'Path of a matching key, e.g. properties.name.',
  }),
  text: attr.string({ arrayOk: true, editType: 'none', description: 'Text for hover labels.' }),
  marker: attr.object(
    {
      opacity: attr.number({
        min: 0,
        max: 1,
        dflt: 1,
        arrayOk: true,
        editType: 'style',
        description: 'Opacity shared by regions or one per location.',
      }),
      line: attr.object(
        {
          color: attr.color({
            arrayOk: true,
            dflt: '#444',
            editType: 'style',
            description: 'Outline color of the regions, or one per location.',
          }),
          width: attr.number({
            min: 0,
            arrayOk: true,
            dflt: 1,
            editType: 'style',
            description: 'Outline width in pixels, or one per location. 0 draws no outline.',
          }),
        },
        {
          editType: 'style',
          description: 'Region outlines.',
          examples: [{ color: 'white', width: 2 }],
        },
      ),
    },
    { editType: 'style', description: 'Region appearance.' },
  ),
  selected: regionSelectionStyle,
  unselected: regionSelectionStyle,
  below: attr.string({
    editType: 'none',
    description: 'Accepted for compatibility. Traces draw above the basemap.',
  }),
});

interface Polygon {
  rings: Float64Array[];
  coordinates: GeoRings;
}
interface Region {
  id: number | string;
  index: number;
  z: number;
  properties: unknown;
  polygons: Polygon[];
  center?: [number, number] | null;
}

export function centerOf(region: Region) {
  return region.center === undefined
    ? regionCenter(region.polygons.map((polygon) => polygon.coordinates))
    : region.center;
}

export function regionPoint(
  trace: FullTrace,
  region: Region,
  px: number,
  py: number,
  distance = 0,
): HoverPoint {
  const fields = { location: region.id, z: region.z, properties: region.properties };
  return {
    pointIndex: region.index,
    distance,
    px,
    py,
    hoverText: mapHoverText(trace, region.index, fields),
    fields,
  };
}

export interface ChoroplethCalc {
  regions: Region[];
  x: Float64Array;
  y: Float64Array;
  rings: number[];
  polygons: number[];
  lo: number;
  hi: number;
  view?: { viewport: Viewport; height: number };
}

const waitingForGeojson = new WeakSet<ChoroplethCalc>();

function ring(input: unknown): Float64Array | undefined {
  if (!Array.isArray(input) || input.length < 4) return;
  const out = new Float64Array(input.length * 2);
  for (let i = 0; i < input.length; i++) {
    const pair = input[i];
    if (!Array.isArray(pair) || typeof pair[0] !== 'number' || typeof pair[1] !== 'number') return;
    const [x, y] = mercator(pair[0], pair[1]);
    if (!Number.isFinite(x + y)) return;
    // A non-cut antimeridian crossing would cover most of the world. GeoJSON's cut form works.
    if (i > 0 && Math.abs(x - out[2 * (i - 1)]!) > 0.5) return;
    out[2 * i] = x;
    out[2 * i + 1] = y;
  }
  return out;
}

function polygon(input: unknown): Polygon | undefined {
  if (!Array.isArray(input) || !input.length) return;
  const rings = input.map(ring);
  return rings.every((r) => r !== undefined)
    ? { rings, coordinates: input as GeoRings }
    : undefined;
}

function calcChoroplethmap(trace: FullTrace): ChoroplethCalc {
  const source = trace['geojson'];
  const url = geojsonUrl(source);
  const input = url ? geojsonAssets.get(url) : source;
  const features =
    isPlainObject(input) &&
    input['type'] === 'FeatureCollection' &&
    Array.isArray(input['features'])
      ? input['features']
      : [input];
  const ids = new Map<string, Record<string, unknown>>();
  const key = typeof trace['featureidkey'] === 'string' ? trace['featureidkey'] : 'id';
  for (const feature of features) {
    if (!isPlainObject(feature) || feature['type'] !== 'Feature') continue;
    const id = getIn(feature, key);
    if (typeof id === 'string' || typeof id === 'number') ids.set(String(id), feature);
  }
  const locations = trace['locations'] as ArrayLike<unknown> | undefined;
  const z = trace['z'] as ArrayLike<unknown> | undefined;
  const regions: Region[] = [];
  const xs: number[] = [],
    ys: number[] = [],
    rings: number[] = [],
    polygons: number[] = [];
  let lo = Infinity,
    hi = -Infinity;
  for (let i = 0; i < Math.min(locations?.length ?? 0, z?.length ?? 0); i++) {
    const id = locations![i],
      value = z![i];
    if (
      (typeof id !== 'number' && typeof id !== 'string') ||
      typeof value !== 'number' ||
      !Number.isFinite(value)
    )
      continue;
    const feature = ids.get(String(id));
    const geometry = feature?.['geometry'];
    if (!isPlainObject(geometry)) continue;
    const type = geometry['type'],
      coordinates = geometry['coordinates'];
    const source =
      type === 'Polygon'
        ? [coordinates]
        : type === 'MultiPolygon' && Array.isArray(coordinates)
          ? coordinates
          : [];
    const parts = source.map(polygon).filter((value) => value !== undefined);
    if (!parts.length) continue;
    lo = Math.min(lo, value);
    hi = Math.max(hi, value);
    regions.push({ id, index: i, z: value, properties: feature?.['properties'], polygons: parts });
    for (const poly of parts) {
      polygons.push(rings.length);
      for (const loop of poly.rings) {
        rings.push(xs.length);
        for (let j = 0; j < loop.length; j += 2) {
          xs.push(loop[j]!);
          ys.push(loop[j + 1]!);
        }
      }
    }
  }
  const calc = {
    regions,
    x: Float64Array.from(xs),
    y: Float64Array.from(ys),
    rings,
    polygons,
    lo,
    hi,
  };
  if (url && !input) waitingForGeojson.add(calc);
  return calc;
}

function colors(
  trace: FullTrace,
  layout: FullLayout,
  calc: ChoroplethCalc,
  selectedPoints: readonly number[] | null | undefined,
) {
  const mapping = mapColorMapping(trace, layout, [calc.lo, calc.hi]);
  const fill = new Float32Array(calc.polygons.length * 4);
  const opacity = getIn(trace, 'marker.opacity');
  const lineColor = getIn(trace, 'marker.line.color');
  const lineWidth = getIn(trace, 'marker.line.width');
  const outline =
    !mapping || lineWidth === 0
      ? undefined
      : {
          color: new Float32Array(calc.x.length * 4),
          width: isArrayLike(lineWidth) ? new Float32Array(calc.x.length) : Number(lineWidth ?? 1),
        };
  const selected = selectedPoints ? new Set(selectedPoints) : undefined;
  const on = selectionMarker(trace, 'selected')?.opacity;
  const off = selectionMarker(trace, 'unselected')?.opacity;
  let polygon = 0,
    vertex = 0;
  for (const region of mapping ? calc.regions : []) {
    const own = Number(valueAt(opacity, region.index) ?? 1);
    const alpha = selected
      ? selected.has(region.index)
        ? (on ?? own)
        : (off ?? own * DESELECT_DIM)
      : own;
    const color = mapColor(region.z, mapping!);
    color[3] *= alpha;
    for (const _polygon of region.polygons) fill.set(color, 4 * polygon++);
    if (!outline) continue;
    const start = vertex;
    for (const { rings } of region.polygons) for (const loop of rings) vertex += loop.length / 2;
    const stroke = toRGBA(String(valueAt(lineColor, region.index))) ?? [0.27, 0.27, 0.27, 1];
    const [r, g, b, a] = stroke;
    for (let i = start; i < vertex; i++) outline.color.set([r, g, b, a * alpha], 4 * i);
    if (typeof outline.width !== 'number')
      outline.width.fill(toNumber(valueAt(lineWidth, region.index)) ?? 0, start, vertex);
  }
  return { fill, outline };
}

class ChoroplethMapView {
  #fill?: LazyFillPrimitive;
  #outline?: LinePrimitive;
  #viewport?: Viewport;
  #calc?: ChoroplethCalc;
  #request?: GeojsonRequest;
  #recalc?: () => void;

  #loadGeojson(ctx: TracePlotContext<ChoroplethCalc>) {
    this.#recalc = ctx.recalc;
    const url = geojsonUrl(ctx.trace['geojson']);
    const cached = url && geojsonAssets.has(url);
    // Another view can finish loading between our calc and draw, while the pipeline yielded.
    if (cached && waitingForGeojson.delete(ctx.calc)) ctx.recalc?.();
    const pending = cached ? undefined : url;
    if (this.#request?.href === pending) return;
    if (this.#request) ctx.remove(this.#request);
    this.#request = pending ? new GeojsonRequest(pending, () => this.#recalc?.()) : undefined;
    if (this.#request) ctx.add(this.#request);
  }

  update(ctx: TracePlotContext<ChoroplethCalc>) {
    if (!ctx.plotArea || !ctx.subplotViewport) return;
    this.#loadGeojson(ctx);
    const id = mapOf(ctx.trace);
    const domain = readMapLayout(ctx.fullLayout[id]).domain;
    const rect = domainRect(ctx.plotArea, domain.x, domain.y);
    const viewport = ctx.subplotViewport(id, { kind: '2d', rect });
    const { calc, trace } = ctx;
    calc.view = { viewport, height: ctx.viewport.rect.height };
    if (viewport !== this.#viewport) {
      if (this.#fill) ctx.remove(this.#fill);
      if (this.#outline) ctx.remove(this.#outline);
      this.#fill = this.#outline = undefined;
    }
    this.#viewport = viewport;
    const { fill, outline } = colors(trace, ctx.fullLayout, calc, ctx.selectedPoints);
    const opacity = Number(trace['opacity'] ?? 1);
    const data = { color: fill, opacity };
    const geometry = { x: calc.x, y: calc.y, rings: calc.rings, polygons: calc.polygons };
    if (!this.#fill) {
      this.#fill = createLazyFillPrimitive(ctx.primitives, { ...data, ...geometry });
      ctx.add(this.#fill, viewport);
    } else {
      this.#fill.update(this.#calc === calc ? data : { ...data, ...geometry });
    }
    this.#fill.object.renderOrder = shadedMapOrder(-2, ctx.index);
    if (outline) {
      const line = { ...outline, opacity };
      const paths = { x: calc.x, y: calc.y, starts: calc.rings };
      if (!this.#outline) {
        this.#outline = new LinePrimitive(ctx.primitives, { ...line, ...paths });
        ctx.add(this.#outline, viewport);
      } else this.#outline.update(this.#calc === calc ? line : { ...line, ...paths });
      // Above this trace's regions, below the next trace's.
      this.#outline.object.renderOrder = shadedMapOrder(-2, ctx.index + 0.5);
    } else if (this.#outline) {
      ctx.remove(this.#outline);
      this.#outline = undefined;
    }
    this.#calc = calc;
  }
}

/**
 * Draw GeoJSON regions on a tile map, shaded by value.
 * @example
 * ```ts
 * const data = [{ type: 'choroplethmap', locations: ['district-1'], z: [12] }];
 * ```
 */
export const choroplethmap: SyncTraceModule<ChoroplethCalc, typeof schema.children> = {
  type: 'choroplethmap',
  categories: ['domain'],
  schema,
  layoutSchema: shadedMapLayoutSchema,
  supplyLayoutDefaults: supplyShadedMapLayout,
  meta: {
    description: 'GeoJSON regions colored by value on a Web Mercator tile map.',
    plotlyEquivalent: 'choroplethmap',
    docsPage: 'tile-maps',
  },
  supplyDefaults: (input, _out, { coerce }) => {
    for (const field of [
      'subplot',
      'locations',
      'z',
      'geojson',
      'featureidkey',
      'text',
      'marker.opacity',
      'marker.line.color',
      'marker.line.width',
      'selected.marker.opacity',
      'unselected.marker.opacity',
      'below',
    ])
      coerce(field);
    supplyMapColorscaleDefaults(input, coerce);
  },
  colorbar: (trace, ctx, calc) =>
    calc?.regions.length ? mapColorbar(trace, ctx.fullLayout, [calc.lo, calc.hi]) : null,
  subplotDomain: (trace, layout) => readMapLayout(layout[mapOf(trace)]).domain,
  calc: calcChoroplethmap,
  plot: {
    create: (ctx) => {
      const view = new ChoroplethMapView();
      view.update(ctx);
      return view;
    },
  },
  hoverPoints: (calc, trace, q) => {
    const { viewport, height } = calc.view ?? {};
    if (!viewport || height === undefined || q.cx === undefined || q.cy === undefined) return [];
    const { rect, projector } = viewport;
    if (
      !projector ||
      q.cx < rect.x ||
      q.cx > rect.x + rect.width ||
      q.cy < rect.y ||
      q.cy > rect.y + rect.height
    )
      return [];
    const [x, y] = projector.unproject(q.cx - rect.x, q.cy - rect.y);
    if (!Number.isFinite(x + y)) return [];
    for (let i = calc.regions.length - 1; i >= 0; i--) {
      const item = calc.regions[i]!;
      if (
        item.polygons.some(
          ({ rings: [outer, ...holes] }) =>
            outer &&
            pointInPolygon(x, y, outer) &&
            !holes.some((hole) => pointInPolygon(x, y, hole)),
        )
      ) {
        // A containing region is the fallback when a nearby sample can be hovered.
        return [regionPoint(trace, item, q.cx, height - q.cy, q.distance)];
      }
    }
    return [];
  },
  a11y: loadMapA11y,
  selectPoints: (calc, _trace, query) => {
    if (!calc.view) return [];
    const contains = mapSelection(calc.view.viewport, query);
    const selected: number[] = [];
    for (const region of calc.regions) {
      const point = (region.center = centerOf(region));
      if (point && contains(...point)) selected.push(region.index);
    }
    return selected;
  },
  eventData: (calc, _trace, index) => {
    const item = calc.regions.find((r) => r.index === index);
    if (!item) return {};
    const [lon, lat] = item.center ?? [];
    return { location: item.id, z: item.z, properties: item.properties, lon, lat };
  },
};

/**
 * Legacy trace spelling for GeoJSON regions on the same MapLibre subplot.
 * @example
 * ```ts
 * const data = [{ type: 'choroplethmapbox', locations: ['district-1'], z: [12] }];
 * ```
 */
export const choroplethmapbox: typeof choroplethmap = {
  ...choroplethmap,
  type: 'choroplethmapbox',
};
