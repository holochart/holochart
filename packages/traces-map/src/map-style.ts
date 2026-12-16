import { isPlainObject } from '@mk7s/holochart-core';
import { resolveNetworkBasemap } from './basemaps.ts';

type StyleSpecification = import('maplibre-gl').StyleSpecification;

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
