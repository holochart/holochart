/** Single-script delivery for offline export and the inline MCP App. */
import { register } from '@mk7s/holochart-runtime';
import { tracesGeo } from '@mk7s/holochart-traces-geo';

register(...tracesGeo);

/** All trace modules are already installed in the all-in-one script. */
export function preload(_types: readonly string[]): Promise<void> {
  return Promise.resolve();
}

export * from './index.ts';
export { choropleth, scattergeo, geoComponent, tracesGeo } from '@mk7s/holochart-traces-geo';
