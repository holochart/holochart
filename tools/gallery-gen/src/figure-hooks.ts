/**
 * Module hooks for `example-figures.ts`: they let Node import an example as it is written for the
 * browser. `@mk7s/holochart` keeps everything it exports, except that the functions which draw a
 * chart hand their figure to `globalThis.holochartCapture`. JSON files import without an attribute,
 * as Vite allows, and stylesheets, images and other assets are empty.
 */
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const LIBRARY = new URL('../../../packages/holochart/src/index.ts', import.meta.url).href;
const EXAMPLES = new URL('../../../examples/', import.meta.url).href;
const CAPTURE = 'capture:holochart';
const ASSET = 'capture:asset';

const CAPTURE_SOURCE = `
import { figureFromJSON } from ${JSON.stringify(LIBRARY)};
export * from ${JSON.stringify(LIBRARY)};
const capture = (el, figure) => globalThis.holochartCapture(el, figure ?? {});
export const createChart = capture;
export const newPlot = async (el, data, layout, config) =>
  capture(el, Array.isArray(data) ? { data, layout, config } : data);
export const react = newPlot;
export const fromJSON = (el, json) => capture(el, figureFromJSON(json));
`;

registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.startsWith(EXAMPLES)) {
      if (specifier === '@mk7s/holochart') return { url: CAPTURE, shortCircuit: true };
      if (/\?|\.(?:css|wasm|woff2?|otf|ttf|png|jpe?g|webp|svg|glb|csv)$/.test(specifier))
        return { url: ASSET, shortCircuit: true };
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    const module = (source: string) => ({ format: 'module', source, shortCircuit: true }) as const;
    if (url === CAPTURE) return module(CAPTURE_SOURCE);
    if (url === ASSET) return module('export default "";');
    if (url.startsWith(EXAMPLES) && url.endsWith('.json'))
      return module(`export default ${readFileSync(new URL(url), 'utf8')};`);
    return next(url, context);
  },
});
