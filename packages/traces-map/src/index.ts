import type { Registrable } from '@mk7s/holochart-runtime';
import { choroplethmap, choroplethmapbox } from './choroplethmap.ts';
import { densitymap, densitymapbox } from './densitymap.ts';
import { scattermap, scattermapbox } from './scattermap.ts';
import { tileMapComponent } from './view.ts';

export { choroplethmap, choroplethmapbox } from './choroplethmap.ts';
export { densitymap, densitymapbox } from './densitymap.ts';
export { scattermap, scattermapbox } from './scattermap.ts';
export { mapAttributes } from './layout.ts';
export { setMapBasemapCredentials, type MapBasemapCredentials } from './basemaps.ts';

/**
 * Optional Web Mercator subplots. The host supplies MapLibre's CSS and worker URL.
 * @example
 * ```ts
 * import { register } from '@mk7s/holochart-runtime';
 * import { tracesMap } from '@mk7s/holochart-traces-map';
 * register(...tracesMap);
 * ```
 */
export const tracesMap: readonly Registrable[] = [
  scattermap,
  scattermapbox,
  choroplethmap,
  choroplethmapbox,
  densitymap,
  densitymapbox,
  tileMapComponent,
];

/**
 * Figure input types of this package's traces: one per trace type (`ScattermapTrace`, …) and
 * their union, generated from the attribute schemas by `tools/schema-gen`.
 */
export type * from './generated/traces.ts';
