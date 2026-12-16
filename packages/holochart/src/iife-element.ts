import { createChart, figureFromJSON } from '@mk7s/holochart-runtime';
import { registerElement } from './element/register.ts';

// Keep the import relative to this script when the companion is served from a CDN.
const startupAsset: string = './holochart-element-startup.js';

registerElement(
  createChart,
  figureFromJSON,
  () => import(startupAsset) as Promise<typeof import('./element/startup.ts')>,
);
