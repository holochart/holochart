/**
 * Entry of `holochart-geo.iife.min.js`, the geo add-on of the script-tag build (ADR-026), loaded
 * after `holochart.iife.min.js` (and after `holochart-3d.iife.min.js` too, for the globe):
 *
 * ```html
 * <script src="holochart.iife.min.js"></script>
 * <script src="holochart-geo.iife.min.js"></script>
 * ```
 *
 * It registers the geo package (`tracesGeo`: the `geo` subplot, `scattergeo` and `choropleth`)
 * into the main script's registry and adds the package's exports to `window.Holochart`, the names
 * `@mk7s/holochart/geo` exports. It bundles the geo package with its lazy code inlined (the extra
 * projections, country names, the globe) and the 1:110m basemap; the 1:50m data stays in two
 * files next to the script (`traces-geo/src/basemap/chunks.script.ts`). three.js, core, the
 * runtime, render and traces-basic are the main script's (`scripts/build/iife-split.ts`), and a
 * banner stops the script with an error when the main script isn't loaded.
 */
import { register } from '@mk7s/holochart-runtime';
import * as geoExports from '@mk7s/holochart-traces-geo';
import type { IIFEHost } from './iife/host.ts';

type Global = Record<string, unknown> & { __iife: IIFEHost };

function install(hc: Global): void {
  const host = hc.__iife;
  if (host.version !== __HOLOCHART_VERSION__) {
    throw new Error(
      `[holochart] holochart-geo.iife.min.js ${__HOLOCHART_VERSION__} needs holochart.iife.min.js of the same version (loaded: ${host.version}).`,
    );
  }
  if ('tracesGeo' in hc) {
    console.warn(
      '[holochart] holochart-geo.iife.min.js is loaded twice; the second copy is ignored.',
    );
    return;
  }
  register(...geoExports.tracesGeo);
  for (const [name, value] of Object.entries(geoExports)) {
    // A name the main script already has keeps its value.
    if (!(name in hc)) Object.defineProperty(hc, name, { value, enumerable: true });
  }
}

install((globalThis as unknown as { Holochart: Global }).Holochart);
