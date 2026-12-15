/** Optional browser-only tile map traces. Import the MapLibre stylesheet and configure its worker. */
import { register } from '@mk7s/holochart-runtime';
import { tracesMap } from '@mk7s/holochart-traces-map';
// The module augmented below: in the program wherever this entry is (an augmentation adds none).
import type {} from './core.ts';
import type { TraceTypes } from './generated/figure.ts';

register(...tracesMap);

export * from '@mk7s/holochart-traces-map';

// With `@mk7s/holochart/core`, these trace types join its figures (`CoreFigure`, backlog PL-R2).
declare module '@mk7s/holochart/core' {
  interface CoreTraceTypes {
    choroplethmap: TraceTypes['choroplethmap'];
    choroplethmapbox: TraceTypes['choroplethmapbox'];
    densitymap: TraceTypes['densitymap'];
    densitymapbox: TraceTypes['densitymapbox'];
    scattermap: TraceTypes['scattermap'];
    scattermapbox: TraceTypes['scattermapbox'];
  }
}
