export const OPTIONAL_SCRIPT = 'holochart-headless-optional.iife.min.js';
export const GRAPH_WORKERS = {
  'layout-worker': 'holochart-headless-graph-layout-worker.js',
  'link-index-worker': 'holochart-headless-graph-link-index-worker.js',
} as const;

export const OPTIONAL_ASSETS: ReadonlySet<string> = new Set([
  OPTIONAL_SCRIPT,
  ...Object.values(GRAPH_WORKERS),
]);

export const TILE_MAP_SCRIPT = 'holochart-headless-map.iife.min.js';
export const TILE_MAP_MAKI = 'holochart-headless-map-maki.js';
export const MAPLIBRE_ENTRY = 'maplibre-gl.mjs';
export const MAPLIBRE_CSS = 'maplibre-gl.css';
export const MAPLIBRE_MODULES = [
  MAPLIBRE_ENTRY,
  'maplibre-gl-shared.mjs',
  'maplibre-gl-worker.mjs',
] as const;
export const TILE_MAP_ASSETS: ReadonlySet<string> = new Set([
  TILE_MAP_SCRIPT,
  TILE_MAP_MAKI,
  ...MAPLIBRE_MODULES,
]);
export const TILE_MAP_RASTER = 'holochart-raster.iife.min.js';
export const TILE_MAP_SVG = 'holochart-svg-export.js';
export const TILE_MAP_EXPORTERS: ReadonlySet<string> = new Set([TILE_MAP_RASTER, TILE_MAP_SVG]);
