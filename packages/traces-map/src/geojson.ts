import { isPlainObject } from '@mk7s/holochart-core';
import type { Primitive } from '@mk7s/holochart-render';
import { Object3D } from 'three';

export const geojsonAssets = new Map<string, object>();

export function geojsonUrl(source: unknown): string | undefined {
  if (typeof source !== 'string' || !source.trim()) return;
  try {
    // Resolve relative URLs against the same base the figure's origin policy uses.
    const url = new URL(source, globalThis.location?.href);
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href;
  } catch {
    // The trace has no resolvable URL.
  }
}

/** Keeps the chart's update pending until this view's GeoJSON arrives or fails. */
export class GeojsonRequest implements Primitive<never> {
  readonly object = new Object3D();
  readonly href: string;
  readonly ready: Promise<void>;
  #controller = new AbortController();

  constructor(href: string, recalc: () => void) {
    this.href = href;
    this.object.visible = false;
    const canceled = this.#controller.signal;
    const signal = AbortSignal.any([canceled, AbortSignal.timeout(30_000)]);
    this.ready = new Promise<void>((resolve) => {
      const done = () => {
        signal.removeEventListener('abort', onAbort);
        resolve();
      };
      const onAbort = () => {
        if (!canceled.aborted) this.#warn();
        done();
      };
      // Readiness must settle on abort even if the fetch or response body is still pending.
      signal.addEventListener('abort', onAbort, { once: true });
      void this.#load(signal, recalc).then(done, done);
    });
  }

  async #load(signal: AbortSignal, recalc: () => void): Promise<void> {
    try {
      const response = await fetch(this.href, { signal });
      if (!response.ok) throw new Error('GeoJSON request failed');
      const data: unknown = await response.json();
      if (
        !isPlainObject(data) ||
        (data['type'] !== 'Feature' &&
          (data['type'] !== 'FeatureCollection' || !Array.isArray(data['features'])))
      )
        throw new Error('Expected a GeoJSON Feature or FeatureCollection');
      if (signal.aborted) return;
      if (!geojsonAssets.has(this.href)) geojsonAssets.set(this.href, data);
    } catch {
      if (signal.aborted) return;
      if (!geojsonAssets.has(this.href)) {
        this.#warn();
        return;
      }
    }
    recalc();
  }

  #warn(): void {
    console.warn('[holochart] Could not load the GeoJSON for this choropleth map.');
  }

  update(): void {}
  setTransform(): void {}
  setViewport(): void {}
  dispose(): void {
    this.#controller.abort();
  }
}
