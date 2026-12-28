import {
  attr,
  commonTraceAttributes,
  fontSchema,
  getIn,
  isArrayLike,
  isPlainObject,
  setIn,
  toNumber,
  type FullTrace,
} from '@mk7s/holochart-core';
import { type FillGeometryInput, type Viewport, type ViewportRect } from '@mk7s/holochart-render';
import { type HoverPoint, type SyncTraceModule } from '@mk7s/holochart-runtime';
import { createLazyTraceRenderer } from '@mk7s/holochart-runtime/view';
import {
  colorscaleAttributes,
  numericExtent,
  supplyColorscaleDefaults,
} from '@mk7s/holochart-traces-basic';
import { mapHoverText, valueAt } from './map-text.ts';
import { loadMapA11y } from './a11y-loader.ts';
import { mapOf, mapSubplot, mercator, readMapLayout } from './layout.ts';
import { shadedMapLayoutSchema, scatterMapColorbar, supplyShadedMapLayout } from './palette.ts';
import { mapSelection, scatterSelectionStyle } from './selection.ts';
import { visibleMapAnchor } from './view.ts';

const textfont = fontSchema('Font of on-map labels and cluster counts. Defaults to layout.font.');

const schema = attr.object({
  ...commonTraceAttributes,
  hoverinfo: attr.flaglist({
    flags: ['x', 'y', 'lon', 'lat', 'text', 'name'],
    extras: ['all', 'none', 'skip'],
    arrayOk: true,
    editType: 'none',
    description:
      "Which fields hover labels show. Use `lon` and `lat` for coordinates. `'skip'` also turns hover events off for the trace.",
  }),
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
      sizeref: attr.number({
        dflt: 1,
        editType: 'style',
        description: 'Divides a `size` array: the data units per pixel of diameter.',
      }),
      sizemin: attr.number({
        min: 0,
        dflt: 0,
        editType: 'style',
        description: 'Smallest radius in pixels of the markers of a `size` array.',
      }),
      sizemode: attr.enumerated({
        values: ['diameter', 'area'],
        dflt: 'diameter',
        editType: 'style',
        description: 'Whether a `size` array sets the diameter or the area of the markers.',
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
      angle: attr.number({
        arrayOk: true,
        dflt: 'auto',
        editType: 'style',
        description:
          "Clockwise rotation of the icons from north, in degrees. Icons with an angle turn with the map. `'auto'` keeps them upright on the screen.",
      }),
      allowoverlap: attr.boolean({
        dflt: false,
        editType: 'none',
        description: 'Accepted for compatibility. Markers that overlap are always drawn.',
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
  texttemplate: attr.string({
    arrayOk: true,
    dflt: '',
    editType: 'plot',
    description:
      'Template of the on-map labels, used instead of `text`. Variables: `%{lon}`, `%{lat}`, `%{text}`, `%{customdata}`, `%{marker.size}` and `%{marker.color}`, with optional d3 formats.',
  }),
  texttemplatefallback: attr.any({
    dflt: '-',
    editType: 'plot',
    description:
      'Shown in place of a `texttemplate` variable that has no value. `false` shows the variable as written.',
  }),
  cluster: attr.object(
    {
      enabled: attr.boolean({
        editType: 'plot',
        description:
          'Draw markers that are close to each other as one circle with their count. On by default when the trace sets another `cluster` attribute. Not used with `marker.aggregate`.',
      }),
      maxzoom: attr.number({
        min: 0,
        max: 24,
        dflt: 24,
        editType: 'plot',
        description: 'Highest zoom level with clusters. Closer in, every point stands on its own.',
      }),
      step: attr.number({
        min: -1,
        arrayOk: true,
        dflt: -1,
        editType: 'plot',
        description:
          'Point counts at which arrays of `color`, `size` and `opacity` advance to their next entry. A number advances at each of its multiples; `-1` uses the first entry for every cluster.',
      }),
      size: attr.number({
        min: 0,
        arrayOk: true,
        dflt: 20,
        editType: 'plot',
        description: 'Radius of the circles in pixels, or one radius per step.',
      }),
      color: attr.color({
        arrayOk: true,
        editType: 'plot',
        description:
          'Color of the circles, or one color per step. Defaults to the marker color, or to the trace color if `marker.color` is an array.',
      }),
      opacity: attr.number({
        min: 0,
        max: 1,
        arrayOk: true,
        dflt: 1,
        editType: 'plot',
        description: 'Opacity of the circles, or one opacity per step.',
      }),
    },
    {
      editType: 'plot',
      description:
        'Group markers that are within 50 pixels of each other. The groups change at whole zoom levels. The counts use `textfont`.',
      examples: [{ size: [15, 20, 30], color: ['#9ecae1', '#4292c6', '#08519c'], step: [10, 100] }],
    },
  ),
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
  /** `x` with `NaN` for the points that a cluster stands for at the current zoom. */
  shown?: Float64Array;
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
  if (!view || !Number.isFinite((calc.shown ?? calc.x)[index]! + calc.y[index]!)) return;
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
  const text = valueAt(trace['text'], index);
  return {
    pointIndex: index,
    distance: 0,
    px,
    py,
    x: lon,
    y: lat,
    ...(typeof text === 'string' && { text }),
    hoverText: mapHoverText(trace, index, { lon, lat }),
    fields: { lon, lat },
  };
}

const scatterMapPlot = /* @__PURE__ */ createLazyTraceRenderer<MapScatterCalc>('scattermap', () =>
  import('./scattermap-view.ts').then((module) => module.scatterMapRenderer),
);
export const scatterMapDensityMode = new WeakSet<MapScatterCalc>();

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
      'marker.sizeref',
      'marker.sizemin',
      'marker.sizemode',
      'marker.angle',
      'marker.allowoverlap',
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
    const aggregate = mode.includes('markers') && coerce('marker.aggregate');
    if (mode.includes('markers') && !aggregate) {
      const given = traceIn['cluster'];
      const keys = ['maxzoom', 'step', 'size', 'color', 'opacity'];
      const enabled = isPlainObject(given) && keys.some((key) => given[key] !== undefined);
      if (coerce('cluster.enabled', enabled)) {
        for (const key of keys)
          coerce(
            'cluster.' + key,
            key !== 'color'
              ? undefined
              : typeof markerColor === 'string'
                ? markerColor
                : defaultColor,
          );
      }
    }
    const clustered = getIn(traceOut, 'cluster.enabled') === true;
    if (mode.includes('text')) {
      coerce('textposition');
      if (coerce('texttemplate')) coerce('texttemplatefallback');
    }
    if (mode.includes('text') || clustered) {
      for (const key of Object.keys(textfont.children))
        coerce('textfont.' + key, getIn(fullLayout, 'font.' + key));
    }
    if (!mode.includes('markers')) return;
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
  plot: scatterMapPlot,
  hoverPoints: (calc, trace, q) => {
    let best: HoverPoint | undefined;
    const rect = calc.view?.rect;
    if (
      scatterMapDensityMode.has(calc) ||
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
      scatterMapDensityMode.has(calc) ||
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
