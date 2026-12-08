/**
 * Where the basemap data comes from in the script-tag geo add-on (`holochart-geo.iife.min.js`,
 * ADR-026): the add-on's build swaps this module in for `chunks.ts`
 * (`scripts/build/iife-split.ts`). A single script cannot load lazy chunks, so the 1:110m data,
 * which most maps draw, is part of the script, and the 1:50m data (about 290 kB min + gzip) stays
 * in two files shipped next to it ({@link SCRIPT_BASEMAP_FILES}), fetched the first time a map
 * asks for `resolution: 50`: the add-on loaded from `https://cdn.example/holochart/dist/` reads
 * `https://cdn.example/holochart/dist/holochart-geo-base-50m.json`.
 *
 * The script's URL is read while the script first runs (`document.currentScript` is only set
 * then). If it cannot be found, the files resolve against the page URL; pages that serve the data
 * elsewhere set Plotly's `config.topojsonURL`, which does not use these files at all.
 */
import type { GeoResolution } from '../geo/types.ts';
import type { BasemapPart } from './chunks.ts';
import base110m from './generated/base-110m.ts';
import extras110m from './generated/extras-110m.ts';

export type { BasemapPart } from './chunks.ts';

/** The 1:50m data files next to the add-on script, by part. */
export const SCRIPT_BASEMAP_FILES: Readonly<Record<BasemapPart, string>> = {
  base: 'holochart-geo-base-50m.json',
  extras: 'holochart-geo-extras-50m.json',
};

/** URL of the running geo add-on script, if it can be determined. Exported for tests. */
export function findGeoScriptURL(doc: Document | undefined): string | undefined {
  if (!doc) return undefined;
  const current = doc.currentScript as { src?: unknown } | null;
  if (current && typeof current.src === 'string' && current.src !== '') return current.src;
  const scripts = doc.getElementsByTagName('script');
  for (let i = scripts.length - 1; i >= 0; i--) {
    const src = scripts[i]?.src ?? '';
    if (/\/holochart-geo[^/]*\.js([?#]|$)/.test(src)) return src;
  }
  return undefined;
}

/** Captured at evaluation time, while `document.currentScript` is still the add-on. */
const SCRIPT_URL = findGeoScriptURL(typeof document === 'undefined' ? undefined : document);

/** The JSON text of one data chunk: inlined for 1:110m, fetched next to the script for 1:50m. */
export async function loadChunk(part: BasemapPart, resolution: GeoResolution): Promise<string> {
  if (resolution !== 50) return part === 'base' ? base110m : extras110m;
  const file = new URL(SCRIPT_BASEMAP_FILES[part], SCRIPT_URL ?? document.baseURI);
  const response = await fetch(file);
  if (!response.ok) {
    throw new Error(
      `[holochart] ${file.href} answered ${response.status}: the 1:50m basemap files ship next to holochart-geo.iife.min.js.`,
    );
  }
  return response.text();
}
