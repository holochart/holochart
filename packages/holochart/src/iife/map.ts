/**
 * Entry of `holochart-map.iife.min.js`: the MapLibre tile-map traces, which the main script loads
 * when a figure first needs them. MapLibre itself, its worker and its stylesheet are files in
 * `maplibre/` next to the script, fetched when the first map is drawn
 * (`scripts/build/map-script-assets.ts`).
 */
import * as api from '@mk7s/holochart-traces-map';
import { installFamily } from './family-pack.ts';

export const modules = api.tracesMap;
installFamily('map', modules, api);
