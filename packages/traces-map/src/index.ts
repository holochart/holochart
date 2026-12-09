import type { Registrable } from '@mk7s/holochart-runtime';
import { choroplethmap, choroplethmapbox } from './choroplethmap.ts';
import { densitymap, densitymapbox } from './densitymap.ts';
import { scattermap, scattermapbox } from './scattermap.ts';
import { tileMapComponent } from './view.ts';

// Needed by selective map entries without registering the whole map family.
export { tileMapComponent } from './view.ts';

export { choroplethmap, choroplethmapbox } from './choroplethmap.ts';
export { densitymap, densitymapbox } from './densitymap.ts';
export { scattermap, scattermapbox } from './scattermap.ts';
export { mapAttributes } from './layout.ts';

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
