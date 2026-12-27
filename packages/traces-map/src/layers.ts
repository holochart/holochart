// The script-tag build ships this module as a file of its own (`scripts/build/map-script-assets.ts`).
// Core's color names are state of the main script, so the caller passes `canonicalColor` in.
import { isPlainObject, type canonicalColor } from '@mk7s/holochart-core';
import { range } from './range.ts';

type StyleSpecification = import('maplibre-gl').StyleSpecification;
type LayerSpecification = StyleSpecification['layers'][number];
type SymbolLayout = NonNullable<Extract<LayerSpecification, { type: 'symbol' }>['layout']>;
type Source = StyleSpecification['sources'][string];
type GeojsonData = Extract<Source, { type: 'geojson' }>['data'];
type Item = Record<string, unknown>;
type ParseColor = typeof canonicalColor;

const inlineTypes = new Set([
  'Feature',
  'FeatureCollection',
  'GeometryCollection',
  'Point',
  'MultiPoint',
  'LineString',
  'MultiLineString',
  'Polygon',
  'MultiPolygon',
]);
const markerId = '__holochart_layout_marker__';
const tileTokens = /%7B(z|x|y|bbox-epsg-3857)%7D/gi;

function httpUrl(input: unknown, base: string) {
  if (typeof input !== 'string' || !input.trim()) return;
  try {
    const url = new URL(input, base);
    if ((url.protocol === 'http:' || url.protocol === 'https:') && !url.username && !url.password)
      return url.href;
  } catch {
    // Skip malformed sources without discarding the other map layers.
  }
}

function tileUrl(input: unknown, base: string) {
  if (typeof input !== 'string') return;
  if (
    !input.includes('{bbox-epsg-3857}') &&
    !['{z}', '{x}', '{y}'].every((key) => input.includes(key))
  )
    return;
  return httpUrl(input, base)?.replace(tileTokens, '{$1}');
}

function symbolLayer(
  item: Item,
  id: string,
  opacity: number,
  tint: string,
  hasSprite: boolean,
  parseColor: ParseColor,
): LayerSpecification {
  const symbol = isPlainObject(item['symbol']) ? item['symbol'] : {};
  const font = isPlainObject(symbol['textfont']) ? symbol['textfont'] : {};
  const fontStack =
    typeof font['family'] === 'string'
      ? font['family']
          .split(',')
          .map((name) => name.trim())
          .filter(Boolean)
      : [];
  const size = range(symbol['iconsize'], 0, Infinity, 10);
  const [vertical, horizontal] =
    typeof symbol['textposition'] === 'string' ? symbol['textposition'].split(' ') : [];
  const x = horizontal === 'left' ? -1 : horizontal === 'right' ? 1 : 0;
  const y = vertical === 'top' ? -1 : vertical === 'bottom' ? 1 : 0;
  const anchor =
    [y < 0 ? 'top' : y > 0 ? 'bottom' : '', x < 0 ? 'right' : x > 0 ? 'left' : '']
      .filter(Boolean)
      .join('-') || 'center';
  const rawIcon = typeof symbol['icon'] === 'string' ? symbol['icon'] : 'marker';
  const placement = symbol['placement'];
  const layout: SymbolLayout = {
    'icon-image': rawIcon === 'marker' && !hasSprite ? markerId : rawIcon,
    'icon-size': size / 10,
    'text-field': typeof symbol['text'] === 'string' ? symbol['text'] : '',
    'text-size': range(font['size'], 1, Infinity, 12),
    'text-anchor': anchor as NonNullable<SymbolLayout['text-anchor']>,
    'text-offset': [x * (0.5 + size / 100), y * (1.5 + size / 100)],
    'symbol-placement': placement === 'line' || placement === 'line-center' ? placement : 'point',
    'icon-optional': true,
    ...(fontStack.length ? { 'text-font': fontStack } : {}),
  };
  return {
    id,
    source: id,
    type: 'symbol',
    layout,
    paint: {
      'icon-color': tint,
      'icon-opacity': opacity,
      'text-color': parseColor(font['color']) ?? '#444',
      'text-opacity': opacity,
    },
  };
}

function geojsonLayer(
  item: Item,
  id: string,
  opacity: number,
  hasSprite: boolean,
  parseColor: ParseColor,
): LayerSpecification | undefined {
  const tint = parseColor(item['color']) ?? '#444';
  switch (item['type'] ?? 'circle') {
    case 'circle': {
      const circle = isPlainObject(item['circle']) ? item['circle'] : {};
      return {
        id,
        source: id,
        type: 'circle',
        paint: {
          'circle-color': tint,
          'circle-opacity': opacity,
          'circle-radius': range(circle['radius'], 0, Infinity, 15),
        },
      };
    }
    case 'line': {
      const line = isPlainObject(item['line']) ? item['line'] : {};
      const dash = Array.isArray(line['dash']) ? line['dash'] : [];
      return {
        id,
        source: id,
        type: 'line',
        paint: {
          'line-color': tint,
          'line-opacity': opacity,
          'line-width': range(line['width'], 0, Infinity, 2),
          ...(dash.length &&
          dash.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0) &&
          dash.some((n) => n > 0)
            ? { 'line-dasharray': dash }
            : {}),
        },
      };
    }
    case 'fill': {
      const fill = isPlainObject(item['fill']) ? item['fill'] : {};
      return {
        id,
        source: id,
        type: 'fill',
        paint: {
          'fill-color': tint,
          'fill-opacity': opacity,
          'fill-outline-color': parseColor(fill['outlinecolor']) ?? '#444',
        },
      };
    }
    case 'symbol':
      return symbolLayer(item, id, opacity, tint, hasSprite, parseColor);
  }
}

/** MapLibre loads the data and paints the layout layers. These shapes are independent of traces. */
export function mapLayers(
  style: StyleSpecification,
  input: unknown,
  base: string,
  untrusted: boolean,
  parseColor: ParseColor,
): StyleSpecification {
  if (!Array.isArray(input)) return style;
  const sources = { ...style.sources };
  const layers = [...style.layers];
  input.forEach((item, i) => {
    if (!isPlainObject(item) || item['visible'] === false) return;
    const sourceType = item['sourcetype'] ?? 'geojson';
    let id = `holochart-${sourceType === 'raster' ? 'raster' : 'geojson'}-${i}`;
    while (Object.hasOwn(sources, id) || layers.some((layer) => layer.id === id)) id += '_';
    const opacity = range(item['opacity'], 0, 1, 1);
    const inputSource = item['source'];
    let source: Source;
    let layer: LayerSpecification | undefined;
    if (sourceType === 'raster' && !untrusted) {
      const urls = Array.isArray(inputSource) ? inputSource : [inputSource];
      const tiles = urls.map((url) => tileUrl(url, base)).filter((url) => url !== undefined);
      if (!tiles.length) return;
      source = { type: 'raster', tileSize: 256, tiles };
      layer = { id, source: id, type: 'raster', paint: { 'raster-opacity': opacity } };
    } else if (sourceType === 'geojson') {
      const type = isPlainObject(inputSource) ? inputSource['type'] : undefined;
      const data =
        typeof type === 'string' && inlineTypes.has(type)
          ? (inputSource as GeojsonData)
          : untrusted
            ? undefined
            : httpUrl(inputSource, base);
      if (!data) return;
      source = { type: 'geojson', data };
      layer = geojsonLayer(item, id, opacity, Boolean(style.sprite), parseColor);
    } else return;
    if (!layer) return;

    const attribution = item['sourceattribution'];
    if (typeof attribution === 'string') {
      source.attribution = untrusted
        ? attribution.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
        : attribution;
    }
    sources[id] = source;
    const before = layers.findIndex(({ id }) => id === item['below']);
    layers.splice(before >= 0 ? before : layers.length, 0, {
      ...layer,
      minzoom: range(item['minzoom'], 0, 24),
      maxzoom: range(item['maxzoom'], 0, 24, 24),
    });
  });
  return { ...style, sources, layers };
}

export function addMarkerFallback(map: import('maplibre-gl').Map) {
  map.on('style.load', () => {
    if (
      map.hasImage(markerId) ||
      !map
        .getStyle()
        .layers.some(
          (layer) => layer.type === 'symbol' && layer.layout?.['icon-image'] === markerId,
        )
    )
      return;
    // A local signed-distance marker can be tinted with the layer's icon color.
    const size = 16;
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const index = (y * size + x) * 4;
        const distance = Math.hypot(x - 7.5, y - 7.5);
        data[index + 3] = range(128 + (5 - distance) * 28, 0, 255);
      }
    }
    map.addImage(markerId, { width: size, height: size, data }, { sdf: true });
  });
}
