import {
  attr,
  toNumber,
  domainTraceAttributes,
  getIn,
  isPlainObject,
  type FullLayout,
  type FullTrace,
  type LayoutDefaultsContext,
} from '@mk7s/holochart-core';
import { range } from './range.ts';

const MAP_ID = /^map(?:[2-9]|[1-9]\d+)?$/;
const MERCATOR_LIMIT = 85.0511287798066;

/** Schema for a Web Mercator tile subplot.
 * @example
 * Use `layout: { map: { zoom: 2, style: 'white-bg' } }` for a network-free basemap.
 */
export const mapAttributes = attr.subplotObject(
  'map',
  {
    center: attr.object(
      {
        lon: attr.number({ editType: 'plot', description: 'Map center longitude in degrees.' }),
        lat: attr.number({
          min: -90,
          max: 90,
          editType: 'plot',
          description: 'Map center latitude in degrees.',
        }),
      },
      { editType: 'plot', description: 'Map center in longitude and latitude.' },
    ),
    zoom: attr.number({
      min: 0,
      max: 24,
      editType: 'plot',
      description: 'Web Mercator zoom level.',
    }),
    fitbounds: attr.enumerated({
      values: [false, 'locations'],
      dflt: 'locations',
      editType: 'plot',
      description:
        "Fit the view to the coordinates of the subplot's traces, with 20 pixels of room. `false` leaves the view at its defaults. The fit is off when the figure sets `center` or `zoom`, or has a choropleth trace on the map. It zooms in to level 16 at most.",
    }),
    uirevision: attr.any({
      editType: 'none',
      description:
        'Keep the camera that the user chose across `react` for as long as this value stays the same. Defaults to `layout.uirevision`.',
    }),
    bearing: attr.number({ editType: 'plot', description: 'Map rotation in degrees.' }),
    pitch: attr.number({
      min: 0,
      max: 85,
      editType: 'plot',
      description: 'Camera tilt in degrees.',
    }),
    style: attr.any({
      editType: 'plot',
      description:
        'A named basemap, MapLibre style object, or HTTP(S) style URL. Defaults to white-bg (no tile requests).',
    }),
    layers: attr.any({
      editType: 'plot',
      description: 'Additional raster tile and GeoJSON layers, drawn in the basemap.',
    }),
    domain: domainTraceAttributes.domain,
    bounds: attr.object(
      {
        west: attr.number({ editType: 'plot', description: 'Western edge, degrees of longitude.' }),
        east: attr.number({ editType: 'plot', description: 'Eastern edge, degrees of longitude.' }),
        south: attr.number({
          editType: 'plot',
          description: 'Southern edge, degrees of latitude.',
        }),
        north: attr.number({
          editType: 'plot',
          description: 'Northern edge, degrees of latitude.',
        }),
      },
      { editType: 'plot', description: 'Restrict panning to a bounding box in degrees.' },
    ),
  },
  { editType: 'plot', description: 'A Web Mercator tile-map subplot.' },
);

export const mapSubplot = attr.subplotId({
  dflt: 'map',
  editType: 'calc',
  description: 'The layout.map, layout.map2, … subplot to draw on.',
});

export function mapOf(trace: FullTrace): string {
  const id = trace['subplot'];
  return typeof id === 'string' && MAP_ID.test(id) ? id : 'map';
}

export function mapIds(data: readonly FullTrace[]): string[] {
  return [
    ...new Set(
      data.filter((trace) => trace.visible === true && isTileTrace(trace.type)).map(mapOf),
    ),
  ];
}

export const isTileTrace = (type: string) =>
  /^(?:scatter|choropleth|density)map(?:box)?$/.test(type);

/** West, south, east and north of the coordinates on a map, or `undefined` without any. */
function dataBounds(data: readonly FullTrace[], id: string): number[] | undefined {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const trace of data) {
    if (trace.visible !== true || !isTileTrace(trace.type) || mapOf(trace) !== id) continue;
    if (trace.type.startsWith('choropleth')) return;
    const { lon, lat } = trace as Partial<Record<string, ArrayLike<unknown>>>;
    for (let i = 0; i < Math.min(lon?.length ?? 0, lat?.length ?? 0); i++) {
      const x = toNumber(lon![i]);
      const y = toNumber(lat![i]);
      if (x === undefined || y === undefined || Math.abs(y) > 90) continue;
      box[0] = Math.min(box[0]!, x);
      box[1] = Math.min(box[1]!, y);
      box[2] = Math.max(box[2]!, x);
      box[3] = Math.max(box[3]!, y);
    }
  }
  return box[0]! <= box[2]! ? box : undefined;
}

const FIT_PADDING = 20;
const FIT_MAX_ZOOM = 16;

/** Write the camera that shows the data of a fitted map in `rect` to its layout. */
export function fitMapLayout(map: unknown, rect: { width: number; height: number }): void {
  const box = isPlainObject(map) ? (map['_fitBounds'] as number[] | undefined) : undefined;
  if (!box) return;
  const [west, south, east, north] = box as [number, number, number, number];
  const [, top] = mercator(0, north);
  const [, bottom] = mercator(0, south);
  const width = (east - west) / 360;
  const height = bottom - top;
  const turn = (range((map as FullLayout)['bearing'], -360, 360) * Math.PI) / 180;
  const [cos, sin] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))];
  // The world is 512 pixels wide at zoom 0.
  const scale = Math.min(
    (rect.width - 2 * FIT_PADDING) / (512 * (width * cos + height * sin)),
    (rect.height - 2 * FIT_PADDING) / (512 * (width * sin + height * cos)),
  );
  Object.assign(map as FullLayout, {
    zoom: scale > 0 ? range(Math.log2(scale), 0, FIT_MAX_ZOOM, FIT_MAX_ZOOM) : 0,
    center: { lon: (west + east) / 2, lat: latitude((top + bottom) / 2) },
  });
}

export function supplyMapLayout(
  input: Readonly<Record<string, unknown>>,
  layout: FullLayout,
  ctx: LayoutDefaultsContext,
) {
  mapIds(ctx.fullData).forEach((id) => {
    const get = (key: string, fallback?: unknown) => ctx.coerce(`${id}.${key}`, fallback);
    const camera = ['center.lon', 'center.lat', 'zoom'].some(
      (key) => getIn(input, `${id}.${key}`) !== undefined,
    );
    const fitbounds = get('fitbounds');
    layout[id] = {
      center: { lon: get('center.lon', 0), lat: get('center.lat', 0) },
      zoom: get('zoom', 0),
      pitch: get('pitch', 0),
      bearing: get('bearing', 0),
      domain: { x: get('domain.x', [0, 1]), y: get('domain.y', [0, 1]) },
      style: get('style', 'white-bg'),
      fitbounds,
      _fitBounds: fitbounds && !camera ? dataBounds(ctx.fullData, id) : undefined,
      uirevision: get('uirevision', layout['uirevision']),
      layers: get('layers'),
      bounds: Object.fromEntries(
        ['west', 'south', 'east', 'north'].map((key) => [key, get('bounds.' + key)]),
      ),
    };
  });
}
type Pair = [number, number];
export interface MapLayout {
  center: Pair;
  zoom: number;
  pitch: number;
  bearing: number;
  domain: { x: Pair; y: Pair };
  style: unknown;
  layers: unknown;
  bounds?: [Pair, Pair];
}

export function readMapLayout(value: unknown): MapLayout {
  const map = isPlainObject(value) ? value : {};
  const center = isPlainObject(map['center']) ? map['center'] : {};
  const domain = isPlainObject(map['domain']) ? map['domain'] : {};
  const pair = (extent: unknown): Pair => {
    if (!Array.isArray(extent) || extent.length !== 2) return [0, 1];
    const a = range(extent[0], 0, 1),
      b = range(extent[1], 0, 1, 1);
    return a < b ? [a, b] : [0, 1];
  };
  const bounds = isPlainObject(map['bounds']) ? map['bounds'] : {};
  const { west, south, east, north } = bounds;
  return {
    center: [
      range(center['lon'], -180, 180),
      range(center['lat'], -MERCATOR_LIMIT, MERCATOR_LIMIT),
    ],
    zoom: range(map['zoom'], 0, 24),
    pitch: range(map['pitch'], 0, 85),
    bearing: range(map['bearing'], -360, 360),
    domain: { x: pair(domain['x']), y: pair(domain['y']) },
    style: map['style'],
    layers: map['layers'],
    ...(typeof west === 'number' &&
    typeof east === 'number' &&
    typeof south === 'number' &&
    typeof north === 'number' &&
    west < east &&
    south < north
      ? {
          bounds: [
            [range(west, -180, 180), range(south, -MERCATOR_LIMIT, MERCATOR_LIMIT)],
            [range(east, -180, 180), range(north, -MERCATOR_LIMIT, MERCATOR_LIMIT)],
          ],
        }
      : {}),
  };
}

/** Longitude/latitude in degrees → normalized Mercator. Invalid data stays a gap. */
export function mercator(lon: number, lat: number): Pair {
  if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lat) > 90) return [NaN, NaN];
  const r = (range(lat, -MERCATOR_LIMIT, MERCATOR_LIMIT) * Math.PI) / 180;
  return [
    lon === 180 ? 1 : ((((lon + 180) % 360) + 360) % 360) / 360,
    (1 - Math.asinh(Math.tan(r)) / Math.PI) / 2,
  ];
}
/** Normalized Mercator → latitude in degrees. */
export const latitude = (y: number) =>
  (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

/** The shaded layers draw beneath scatter traces, with later traces on top within each family. */
export function shadedMapOrder(layer: -2 | -1, index: number): number {
  return layer + index / (index + 1);
}
