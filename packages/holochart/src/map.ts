/** Optional browser-only tile map traces. Import the MapLibre stylesheet and configure its worker. */
import { register } from '@mk7s/holochart-runtime';
import { tracesMap } from '@mk7s/holochart-traces-map';

register(...tracesMap);

export * from '@mk7s/holochart-traces-map';
