import {
  attr,
  domainTraceAttributes,
  isPlainObject,
  type FullLayout,
  type FullTrace,
  type LayoutDefaultsContext,
} from '@mk7s/holochart-core';
import { resolveNetworkBasemap } from './basemaps.ts';

// Keep the optional peer scoped to the private type so the declaration bundler can erase it.
type StyleSpecification = import('maplibre-gl').StyleSpecification;

const MAP_ID = /^map(?:[2-9]|[1-9]\d+)?$/;
const MERCATOR_LIMIT = 85.0511287798066;
const range = (n: unknown, min: number, max: number, otherwise = 0) =>
  typeof n === 'number' && Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : otherwise;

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
      description:
        'Additional raster tile layers with sourcetype, source, sourceattribution and opacity.',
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

export function supplyMapLayout(
  _input: Readonly<Record<string, unknown>>,
  layout: FullLayout,
  ctx: LayoutDefaultsContext,
) {
  mapIds(ctx.fullData).forEach((id) => {
    const get = (key: string, fallback?: unknown) => ctx.coerce(`${id}.${key}`, fallback);
    layout[id] = {
      center: { lon: get('center.lon', 0), lat: get('center.lat', 0) },
      zoom: get('zoom', 0),
      pitch: get('pitch', 0),
      bearing: get('bearing', 0),
      domain: { x: get('domain.x', [0, 1]), y: get('domain.y', [0, 1]) },
      style: get('style', 'white-bg'),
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

const blank = (): StyleSpecification => ({
  version: 8,
  sources: {},
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#ffffff' } }],
});

/** Untrusted figures cannot start any tile, sprite, glyph or style fetch in this first version. */
export function resolveMapStyle(
  value: unknown,
  untrusted: boolean,
  base: string,
): {
  style: StyleSpecification | string;
  warning?: string;
  attribution?: string;
  transformRequest?: (url: string) => { url: string };
} {
  if (value === undefined || value === 'white-bg') return { style: blank() };
  if (untrusted)
    return { style: blank(), warning: 'Network map styles are disabled for untrusted figures.' };
  if (value === 'open-street-map') {
    return {
      style: {
        version: 8,
        sources: {
          osm: {
            type: 'raster',
            tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
            tileSize: 256,
            maxzoom: 19,
            attribution:
              '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
          },
        },
        layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
      },
    };
  }
  if (
    isPlainObject(value) &&
    value['version'] === 8 &&
    isPlainObject(value['sources']) &&
    Array.isArray(value['layers'])
  ) {
    // The basemap must share the overlay's coordinate frame. The style can never switch to globe.
    return {
      style: {
        ...value,
        projection: { type: 'mercator' },
        terrain: undefined,
      } as unknown as StyleSpecification,
    };
  }
  if (typeof value === 'string') {
    const resolved = resolveNetworkBasemap(value, base);
    if (resolved) return 'style' in resolved ? resolved : { style: blank(), ...resolved };
  }
  return {
    style: blank(),
    warning: 'Unsupported map style. Use a named basemap, MapLibre style object, or style URL.',
  };
}

/** MapLibre handles tile loading; Plotly-style raster entries become MapLibre sources/layers. */
export function rasterLayers(
  style: StyleSpecification,
  input: unknown,
  base: string,
): StyleSpecification {
  if (!Array.isArray(input)) return style;
  const sources = { ...style.sources };
  const layers = [...style.layers];
  input.forEach((item, i) => {
    if (
      !isPlainObject(item) ||
      item['visible'] === false ||
      item['sourcetype'] !== 'raster' ||
      !Array.isArray(item['source'])
    )
      return;
    const tiles = item['source'].flatMap((value: unknown) => {
      if (typeof value !== 'string' || !['{z}', '{x}', '{y}'].every((key) => value.includes(key)))
        return [];
      try {
        // Keep the tile placeholders literal; URL serializes them in some URL components.
        const url = new URL(value, base);
        if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return [];
        return [url.href.replace(/%7B([zxy])%7D/gi, '{$1}')];
      } catch {
        return [];
      }
    });
    if (!tiles.length) return;
    let id = `holochart-raster-${i}`;
    while (Object.hasOwn(sources, id) || layers.some((layer) => layer.id === id)) id += '_';
    const attribution = item['sourceattribution'];
    sources[id] = {
      type: 'raster',
      tiles,
      tileSize: 256,
      ...(typeof attribution === 'string' && { attribution }),
    };
    layers.push({
      id,
      source: id,
      type: 'raster',
      paint: { 'raster-opacity': range(item['opacity'], 0, 1, 1) },
    });
  });
  return { ...style, sources, layers };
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
