import {
  attr,
  commonTraceAttributes,
  fontSchema,
  getIn,
  isArrayLike,
  isPlainObject,
  setIn,
  toNumber,
  toRGBA,
  type FullLayout,
  type FullTrace,
} from '@mk7s/holochart-core';
import {
  createLazyFillPrimitive,
  LinePrimitive,
  MarkerSet,
  type FillGeometryInput,
  type LazyFillPrimitive,
  type MarkerData,
  type Primitive,
  type Viewport,
  type ViewportRect,
} from '@mk7s/holochart-render';
import {
  domainRect,
  type HoverPoint,
  type SyncTraceModule,
  type TracePlotContext,
  type TraceUpdatePlan,
  type TraceView,
} from '@mk7s/holochart-runtime';
import { createLazyTraceRenderer } from '@mk7s/holochart-runtime/view';
import {
  colorscaleAttributes,
  mapColor,
  numericExtent,
  resolveColorMapping,
  supplyColorscaleDefaults,
} from '@mk7s/holochart-traces-basic';
import { Object3D } from 'three';
import { loadMapA11y } from './a11y-loader.ts';
import { mapOf, mapSubplot, mercator, readMapLayout } from './layout.ts';
import { shadedMapLayoutSchema, scatterMapColorbar, supplyShadedMapLayout } from './palette.ts';
import { DESELECT_DIM, mapSelection, scatterSelectionStyle, selectionMarker } from './selection.ts';
import { visibleMapAnchor } from './view.ts';
import type { MapScatterDetails, MapScatterDetailsInput } from './map-scatter-details.ts';
import type { MapDensityInput } from './scattermap-density.ts';

const textfont = fontSchema('Font of on-map labels. Defaults to layout.font.');

const schema = attr.object({
  ...commonTraceAttributes,
  subplot: mapSubplot,
  lon: attr.dataArray({ editType: 'calc', description: 'Point longitudes in degrees.' }),
  lat: attr.dataArray({ editType: 'calc', description: 'Point latitudes in degrees.' }),
  mode: attr.flaglist({
    flags: ['lines', 'markers', 'text'],
    extras: ['none'],
    dflt: 'markers',
    editType: 'plot',
    description: 'Draw lines, markers, text, or a combination.',
  }),
  connectgaps: attr.boolean({
    dflt: false,
    editType: 'calc',
    description: 'Connect lines and fills across missing coordinates.',
  }),
  fill: attr.enumerated({
    values: ['none', 'toself'],
    dflt: 'none',
    editType: 'calc',
    description: 'Close each path into a filled polygon.',
  }),
  fillcolor: attr.color({
    editType: 'style',
    description: 'Polygon color. Defaults to a half-transparent line or marker color.',
  }),
  below: attr.string({
    editType: 'none',
    description: 'Accepted for compatibility. Traces draw above the basemap.',
  }),
  marker: attr.object(
    {
      color: attr.color({
        arrayOk: true,
        editType: 'style',
        description: 'A CSS color, per-point CSS colors, or numbers mapped through the colorscale.',
      }),
      ...colorscaleAttributes({ colorAttr: 'marker.color', showscale: true, coloraxis: true }),
      size: attr.number({
        min: 0,
        arrayOk: true,
        dflt: 8,
        editType: 'style',
        description: 'Marker diameter in pixels.',
      }),
      opacity: attr.number({
        min: 0,
        max: 1,
        arrayOk: true,
        dflt: 1,
        editType: 'style',
        description: 'Per-point or shared opacity.',
      }),
      symbol: attr.string({
        arrayOk: true,
        dflt: 'circle',
        editType: 'style',
        description: 'A Maki icon name or one icon name per point.',
      }),
      aggregate: attr.enumerated({
        values: [false, 'auto', 'density'],
        dflt: false,
        editType: 'plot',
        description:
          "Holochart extension. Draw unweighted GPU density with 'density', or switch between density and markers with 'auto'. Individual pointer hover and area selection are available in marker mode.",
      }),
      aggregatethreshold: attr.number({
        min: 0,
        dflt: 1,
        editType: 'plot',
        description:
          'Estimated visible points per square CSS pixel above which auto mode draws density. It returns to markers below half this threshold. Traces above 16,777,216 points with auto stay in paged density mode.',
      }),
    },
    { editType: 'style', description: 'Point appearance.' },
  ),
  selected: scatterSelectionStyle,
  unselected: scatterSelectionStyle,
  line: attr.object(
    {
      color: attr.color({ editType: 'style', description: 'Line color.' }),
      width: attr.number({
        min: 0,
        dflt: 2,
        editType: 'style',
        description: 'Line width in pixels.',
      }),
    },
    { editType: 'style', description: 'Line appearance.' },
  ),
  text: attr.string({
    arrayOk: true,
    editType: 'plot',
    description: 'Per-point or shared text for labels and hover.',
  }),
  textfont,
  textposition: attr.enumerated({
    values: [
      'top left',
      'top center',
      'top right',
      'middle left',
      'middle center',
      'middle right',
      'bottom left',
      'bottom center',
      'bottom right',
    ],
    dflt: 'middle center',
    editType: 'style',
    description: 'Position of labels relative to the point.',
  }),
});

function numbers(value: unknown): ArrayLike<unknown> {
  return isArrayLike(value) ? value : [];
}

export interface MapScatterCalc {
  lon: Float64Array;
  lat: Float64Array;
  x: Float64Array;
  y: Float64Array;
  starts: number[];
  fill?: FillGeometryInput;
  view?: { viewport: Viewport; rect: ViewportRect; height: number };
}

function fillGeometry(
  x: Float64Array,
  y: Float64Array,
  starts: number[],
): FillGeometryInput | undefined {
  const px: number[] = [],
    py: number[] = [],
    rings: number[] = [];
  let start = 0;
  for (let run = 0; run <= starts.length; run++) {
    const end = starts[run] ?? x.length;
    const ring = px.length;
    for (let i = start; i < end; i++) {
      if (!Number.isFinite(x[i]! + y[i]!)) continue;
      px.push(x[i]!);
      py.push(y[i]!);
    }
    // Closing a polygon must respect the same dateline break as its other edges.
    if (px.length - ring >= 3 && Math.abs(px.at(-1)! - px[ring]!) <= 0.5) rings.push(ring);
    else px.length = py.length = ring;
    start = end;
  }
  if (rings.length) return { x: px, y: py, rings };
}

function calcScattermap(trace: FullTrace): MapScatterCalc {
  const a = numbers(trace['lon']);
  const b = numbers(trace['lat']);
  const n = Math.min(a.length, b.length);
  const lon = new Float64Array(n),
    lat = new Float64Array(n);
  const x = new Float64Array(n),
    y = new Float64Array(n);
  const starts: number[] = [];
  const connectGaps = trace['connectgaps'] === true;
  const filled = trace['fill'] === 'toself';
  let previousX = NaN;
  for (let i = 0; i < n; i++) {
    lon[i] = toNumber(a[i]) ?? NaN;
    lat[i] = toNumber(b[i]) ?? NaN;
    [x[i], y[i]] = mercator(lon[i]!, lat[i]!);
    if (!Number.isFinite(x[i])) {
      if (!connectGaps) previousX = NaN;
      continue;
    }
    // Break at dateline crossings and give each fill between disconnected points its own ring.
    if (i > 0 && (Math.abs(x[i]! - previousX) > 0.5 || (filled && Number.isNaN(previousX))))
      starts.push(i);
    previousX = x[i]!;
  }
  return { lon, lat, x, y, starts, fill: filled ? fillGeometry(x, y, starts) : undefined };
}

export function sampleAnchor(calc: MapScatterCalc, index: number) {
  const view = calc.view;
  if (!view || !Number.isFinite(calc.x[index]! + calc.y[index]!)) return;
  return visibleMapAnchor(view.viewport, view.height, calc.lon[index]!, calc.lat[index]!);
}

export function samplePoint(
  calc: MapScatterCalc,
  trace: FullTrace,
  index: number,
  px: number,
  py: number,
): HoverPoint {
  const lon = calc.lon[index]!,
    lat = calc.lat[index]!;
  const raw = trace['text'];
  const text = Array.isArray(raw) ? raw[index] : raw;
  return {
    pointIndex: index,
    distance: 0,
    px,
    py,
    x: lon,
    y: lat,
    ...(typeof text === 'string' && { text }),
    fields: { lon, lat },
  };
}

const fallback: NonNullable<ReturnType<typeof toRGBA>> = [0.12, 0.36, 0.72, 1];
const color = (v: unknown) => (typeof v === 'string' ? toRGBA(v) : null) ?? fallback;
const number = (v: unknown, dflt: number) =>
  typeof v === 'number' && Number.isFinite(v) ? v : dflt;

function markerColors(marker: Readonly<Record<string, unknown>> | undefined, layout: FullLayout) {
  const values = marker?.['color'];
  if (!isArrayLike(values)) return color(values);
  const mapping = resolveColorMapping(marker, layout);
  const rgba = new Float32Array(values.length * 4);
  for (let i = 0; i < values.length; i++) {
    const value = values[i];
    rgba.set(
      mapping && typeof value === 'number' ? mapColor(value, mapping, fallback) : color(value),
      i * 4,
    );
  }
  return rgba;
}
/** Only expand the marker attributes that a selection actually changes. */
function styleSelection(
  data: Pick<MarkerData, 'color' | 'opacity' | 'size'>,
  trace: FullTrace,
  selectedPoints: readonly number[],
  count: number,
  traceOpacity: number,
) {
  const on = selectionMarker(trace, 'selected');
  const off = selectionMarker(trace, 'unselected');
  const selected = new Set(selectedPoints);
  const at = (value: number | ArrayLike<number> | undefined, i: number, fallback: number) =>
    isArrayLike(value) ? (value[i] ?? fallback) : (value ?? fallback);

  if (
    (!on && !off) ||
    isArrayLike(data.opacity) ||
    on?.opacity !== undefined ||
    off?.opacity !== undefined
  ) {
    const base = data.opacity;
    data.opacity = Float32Array.from({ length: count }, (_, i) => {
      const opacity = at(base, i, traceOpacity);
      const override = (selected.has(i) ? on : off)?.opacity;
      return override === undefined
        ? opacity * (selected.has(i) ? 1 : DESELECT_DIM)
        : override * traceOpacity;
    });
  }

  if (on?.size !== undefined || off?.size !== undefined) {
    const base = data.size;
    data.size = Float32Array.from(
      { length: count },
      (_, i) => (selected.has(i) ? on : off)?.size ?? at(base, i, 8),
    );
  }

  if (on?.color || off?.color) {
    const base = data.color ?? fallback;
    const selectedColor = on?.color ? color(on.color) : undefined;
    const unselectedColor = off?.color ? color(off.color) : undefined;
    const colors = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const start = i * 4;
      const original =
        base instanceof Float32Array
          ? start + 4 <= base.length
            ? base.subarray(start, start + 4)
            : fallback
          : base;
      colors.set((selected.has(i) ? selectedColor : unselectedColor) ?? original, start);
    }
    data.color = colors;
  }
}

const warnedBelow = new WeakSet<Viewport>();
const densityMode = new WeakSet<MapScatterCalc>();
const mapDensity = /* @__PURE__ */ createLazyTraceRenderer<MapDensityInput>(
  'scattermap density',
  () => import('./scattermap-density.ts').then((module) => module.scatterMapDensityRenderer),
);

/** Track the lazy load in chart readiness, and keep only the latest inputs while it loads. */
class LazyMapScatterDetails implements Primitive<MapScatterDetailsInput> {
  readonly object = new Object3D();
  ready: Promise<void>;
  #input?: MapScatterDetailsInput;
  #details?: MapScatterDetails;

  constructor(input: MapScatterDetailsInput) {
    this.#input = input;
    this.ready = import('./map-scatter-details.ts').then(
      ({ MapScatterDetails }) => {
        if (!this.#input) return;
        this.#details = new MapScatterDetails();
        return this.#details.update(this.#input);
      },
      () => console.warn('[holochart] Could not load map marker icons and labels.'),
    );
  }

  update(input: MapScatterDetailsInput) {
    this.#input = input;
    if (this.#details) this.ready = this.#details.update(input);
  }

  setTransform() {}
  setViewport() {}
  dispose() {
    this.#input = undefined;
    this.#details?.dispose();
  }
}

class ScatterMapView {
  #markers: MarkerSet | undefined;
  #line: LinePrimitive | undefined;
  #fill: LazyFillPrimitive | undefined;
  #details?: LazyMapScatterDetails;
  #density?: TraceView<MapDensityInput>;
  #viewport: Viewport | undefined;
  #ctx!: TracePlotContext<MapScatterCalc>;

  constructor(ctx: TracePlotContext<MapScatterCalc>) {
    this.update(ctx);
  }

  update(ctx: TracePlotContext<MapScatterCalc>, plan?: TraceUpdatePlan) {
    this.#ctx = ctx;
    const id = mapOf(ctx.trace);
    const layout = readMapLayout(ctx.fullLayout[id]);
    if (!ctx.plotArea || !ctx.subplotViewport) return;
    const rect = domainRect(ctx.plotArea, layout.domain.x, layout.domain.y);
    const viewport = ctx.subplotViewport(id, { kind: '2d', rect });
    if (viewport !== this.#viewport) {
      if (this.#markers) ctx.remove(this.#markers);
      if (this.#line) ctx.remove(this.#line);
      if (this.#fill) ctx.remove(this.#fill);
      this.#markers = this.#line = this.#fill = undefined;
      this.#viewport = viewport;
    }
    const { calc, trace } = ctx;
    calc.view = { rect, viewport, height: ctx.viewport.rect.height };
    if (trace['below'] && !warnedBelow.has(viewport)) {
      warnedBelow.add(viewport);
      console.warn('[holochart] Map traces draw above the basemap. The below setting is ignored.');
    }
    const mode = String(trace['mode'] ?? 'markers').split('+');
    const order = ctx.index * 3;
    const opacity = number(trace['opacity'], 1);
    const line = trace['line'] as Record<string, unknown> | undefined;
    const marker = trace['marker'] as Record<string, unknown> | undefined;
    if (calc.fill) {
      const inherited =
        (mode.includes('lines') && line?.['color']) ||
        (mode.includes('markers') && marker?.['color']);
      const [r, g, b] = color(inherited);
      const fillColor =
        typeof trace['fillcolor'] === 'string'
          ? color(trace['fillcolor'])
          : ([r, g, b, 0.5] as const);
      const data = { ...calc.fill, color: fillColor, opacity };
      if (!this.#fill) {
        this.#fill = createLazyFillPrimitive(ctx.primitives, data);
        ctx.add(this.#fill, viewport);
      } else this.#fill.update(data);
      this.#fill.object.renderOrder = order;
    } else if (this.#fill) {
      ctx.remove(this.#fill);
      this.#fill = undefined;
    }
    if (mode.includes('lines')) {
      const data = {
        x: calc.x,
        y: calc.y,
        starts: calc.starts,
        connectGaps: trace['connectgaps'] === true,
        opacity,
        color: color(line?.['color']),
        width: number(line?.['width'], 2),
      };
      if (!this.#line) {
        this.#line = new LinePrimitive(ctx.primitives, data);
        ctx.add(this.#line, viewport);
      } else this.#line.update(data);
      this.#line.object.renderOrder = order + 1;
    } else if (this.#line) {
      ctx.remove(this.#line);
      this.#line = undefined;
    }
    const drawMarkers = mode.includes('markers');
    if (drawMarkers && marker?.['aggregate']) {
      const densityInput: MapDensityInput = {
        scatter: calc,
        mapViewport: viewport,
        showMarkers: (visible: boolean) => {
          if (visible) densityMode.delete(calc);
          else densityMode.add(calc);
          this.#drawMarkers(visible);
        },
      };
      const densityCtx = { ...ctx, calc: densityInput };
      if (!this.#density) {
        densityInput.showMarkers(false);
        this.#density = mapDensity.create(densityCtx);
      } else if (plan) this.#density.update(densityCtx, plan);
    } else {
      this.dispose();
      this.#drawMarkers(drawMarkers);
    }
  }

  #drawMarkers(visible: boolean) {
    const viewport = this.#viewport!;
    const ctx = this.#ctx;
    const { calc, trace } = ctx;
    const marker = trace['marker'] as Record<string, unknown> | undefined;
    const opacity = number(trace['opacity'], 1);
    let size: MarkerData['size'] | undefined;
    if (visible) {
      const s = marker?.['size'],
        o = marker?.['opacity'];
      const data = {
        x: calc.x,
        y: calc.y,
        color: markerColors(marker, ctx.fullLayout),
        size: isArrayLike(s) ? Float32Array.from(s, (n) => number(n, 8)) : number(s, 8),
        opacity: isArrayLike(o)
          ? Float32Array.from(o, (n) => opacity * number(n, 1))
          : opacity * number(o, 1),
      };
      if (ctx.selectedPoints)
        styleSelection(data, trace, ctx.selectedPoints, calc.x.length, opacity);
      size = data.size;
      if (!this.#markers) {
        this.#markers = new MarkerSet(ctx.primitives, data);
        ctx.add(this.#markers, viewport);
      } else this.#markers.update(data);
      this.#markers.object.renderOrder = ctx.index * 3 + 2;
    } else if (this.#markers) {
      ctx.remove(this.#markers);
      this.#markers = undefined;
    }
    const symbol = this.#markers && marker?.['symbol'];
    const labels =
      String(trace['mode']).includes('text') && trace['text']
        ? ctx.subplotViewport?.(mapOf(trace) + '-labels', { kind: '2d', rect: viewport.rect })
        : undefined;
    if (this.#details || labels || (symbol && symbol !== 'circle')) {
      const input = { ctx, viewport, labels, marker: this.#markers, symbol, size, opacity };
      if (this.#details) this.#details.update(input);
      else ctx.add((this.#details = new LazyMapScatterDetails(input)));
    }
  }

  dispose() {
    this.#density?.dispose?.();
    this.#density = undefined;
    densityMode.delete(this.#ctx.calc);
  }

  hoverPointAt(index: number) {
    const { calc, trace } = this.#ctx;
    const at = sampleAnchor(calc, index);
    return at && samplePoint(calc, trace, index, ...at);
  }
}

/**
 * Points, lines and filled polygons on an opt-in MapLibre basemap.
 * @example
 * ```ts
 * const data = [{ type: 'scattermap', lat: [41.88], lon: [-87.63] }];
 * ```
 */
export const scattermap: SyncTraceModule<MapScatterCalc, typeof schema.children> = {
  type: 'scattermap',
  categories: ['domain', 'showLegend', 'scatter-like'],
  schema,
  meta: {
    description: 'Points, lines and filled polygons on a Web Mercator tile map.',
    plotlyEquivalent: 'scattermap',
    docsPage: 'tile-maps',
  },
  layoutSchema: shadedMapLayoutSchema,
  supplyLayoutDefaults: supplyShadedMapLayout,
  supplyDefaults: (traceIn, traceOut, { coerce, fullLayout, defaultColor }) => {
    const markerColor = coerce('marker.color', defaultColor);
    coerce('line.color', typeof markerColor === 'string' ? markerColor : defaultColor);
    for (const key of [
      'lat',
      'lon',
      'subplot',
      'mode',
      'connectgaps',
      'fill',
      'fillcolor',
      'marker.size',
      'marker.opacity',
      'marker.symbol',
      'selected.marker.color',
      'selected.marker.size',
      'selected.marker.opacity',
      'unselected.marker.color',
      'unselected.marker.size',
      'unselected.marker.opacity',
      'line.width',
      'text',
      'below',
    ])
      coerce(key);

    const mode = String(traceOut['mode']);
    if (mode.includes('text')) {
      coerce('textposition');
      for (const key of Object.keys(textfont.children))
        coerce('textfont.' + key, getIn(fullLayout, 'font.' + key));
    }
    if (!mode.includes('markers')) return;
    const aggregate = coerce('marker.aggregate');
    if (aggregate) {
      coerce('marker.colorscale');
      coerce('marker.reversescale');
      if (aggregate === 'auto') coerce('marker.aggregatethreshold');
    }
    const input = traceIn['marker'];
    const marker = isPlainObject(input) ? input : undefined;
    let colors = getIn(traceOut, 'marker.color');
    if (
      Array.isArray(colors) &&
      colors.some((value) => typeof value === 'string' && toNumber(value) !== undefined)
    ) {
      // D3 CSV examples pass numeric colors as strings. Preserve CSS colors in mixed arrays.
      colors = colors.map((value) => toNumber(value) ?? value);
      setIn(traceOut, 'marker.color', colors);
    }
    if (!isArrayLike(colors)) return;
    const [min, max] = numericExtent(colors);
    if (min <= max) {
      supplyColorscaleDefaults(
        marker,
        (key, fallback) =>
          coerce(
            key,
            key === 'marker.showscale' && isPlainObject(marker?.['colorbar']) ? true : fallback,
          ),
        'marker.',
        { inTrace: true, showscale: true },
      );
    }
  },
  colorbar: scatterMapColorbar,
  subplotDomain: (trace, layout) => readMapLayout(layout[mapOf(trace)]).domain,
  calc: calcScattermap,
  plot: { create: (ctx) => new ScatterMapView(ctx) },
  hoverPoints: (calc, trace, q) => {
    let best: HoverPoint | undefined;
    const rect = calc.view?.rect;
    if (
      densityMode.has(calc) ||
      !rect ||
      q.cx === undefined ||
      q.cy === undefined ||
      q.cx < rect.x ||
      q.cx > rect.x + rect.width ||
      q.cy < rect.y ||
      q.cy > rect.y + rect.height
    )
      return [];
    for (let i = 0; i < calc.x.length; i++) {
      const at = sampleAnchor(calc, i);
      if (!at) continue;
      const distance = Math.hypot(q.px - at[0], q.py - at[1]);
      if (distance <= (best?.distance ?? q.distance)) {
        best = { ...samplePoint(calc, trace, i, ...at), distance };
      }
    }
    return best ? [best] : [];
  },
  a11y: loadMapA11y,
  eventData: (calc, _trace, i) => ({ lon: calc.lon[i], lat: calc.lat[i] }),
  selectPoints: (calc, trace, query) => {
    if (
      densityMode.has(calc) ||
      !calc.view ||
      !String(trace['mode'] ?? 'markers').includes('markers')
    )
      return [];
    const contains = mapSelection(calc.view.viewport, query);
    const selected: number[] = [];
    for (let i = 0; i < calc.x.length; i++) {
      if (Number.isFinite(calc.x[i]! + calc.y[i]!) && contains(calc.lon[i]!, calc.lat[i]!))
        selected.push(i);
    }
    return selected;
  },
};

/**
 * Legacy trace spelling. Use a MapLibre style in `layout.map`.
 * @example
 * ```ts
 * const data = [{ type: 'scattermapbox', lon: [-87.63], lat: [41.88] }];
 * ```
 */
export const scattermapbox: typeof scattermap = { ...scattermap, type: 'scattermapbox' };
