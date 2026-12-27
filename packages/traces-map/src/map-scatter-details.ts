// The optional scatter-map feature path: simple circles and lines need neither this code nor Maki.
import { getIn, isArrayLike, toNumber } from '@mk7s/holochart-core';
import { symbols, type MarkerData, type MarkerSet, type Viewport } from '@mk7s/holochart-render';
import type { TracePlotContext } from '@mk7s/holochart-runtime';
import { onMapFrame } from './map-frame.ts';
import type { MapLabels } from './map-labels.ts';
import type { MapScatterCalc } from './scattermap.ts';

export interface MapScatterDetailsInput {
  ctx: TracePlotContext<MapScatterCalc>;
  viewport: Viewport;
  labels: Viewport | undefined;
  marker: MarkerSet | undefined;
  symbol: unknown;
  size: MarkerData['size'] | undefined;
  opacity: number;
}

function registerIcon(value: unknown, makiPath: (name: string) => string | undefined): string {
  if (typeof value !== 'string') return 'circle';
  const name = value.trim().toLowerCase();
  if (name === 'circle') return name;
  const path = makiPath(name);
  if (!path) return 'circle';

  const key = 'holochart-maki:' + name;
  if (!symbols.has(key)) {
    try {
      symbols.register(key, { path, viewBox: [0, 0, 15, 15] });
    } catch (error) {
      // The shared atlas is bounded. Keep the point visible if other custom symbols filled it.
      if (error instanceof RangeError) return 'circle';
      throw error;
    }
  }
  return key;
}

export class MapScatterDetails {
  #input?: MapScatterDetailsInput;
  #text?: MapLabels;
  #symbol?: Pick<MapScatterDetailsInput, 'marker' | 'symbol'>;
  #bearing = 0;
  #stop?: () => void;

  async update(input: MapScatterDetailsInput) {
    const previous = this.#input;
    this.#input = input;
    if (input.viewport !== previous?.viewport) {
      this.#stop?.();
      this.#stop = onMapFrame(input.viewport, () => this.#rotate(false));
    }
    this.#rotate(true);
    await Promise.all([this.#applyLabels(input, previous?.labels), this.#applySymbols(input)]);
  }

  /** Icons with an angle are fixed to the map, so they turn against its bearing. */
  #rotate(changed: boolean) {
    const { marker, viewport, ctx } = this.#input!;
    const angle = getIn(ctx.trace, 'marker.angle');
    // How east and south move a point sideways on the screen, which the pitch does not change.
    const matrix = viewport.projector?.camera.projectionMatrix.elements;
    const turn = matrix ? Math.atan2(matrix[4]!, matrix[0]!) : 0;
    const bearing = Math.round((turn * 18000) / Math.PI) / 100;
    if (!changed && bearing === this.#bearing) return;
    this.#bearing = bearing;
    // `'auto'` is not a number: upright on the screen.
    const rotation = (value: unknown) => (toNumber(value) ?? bearing) - bearing;
    marker?.update({
      angle: isArrayLike(angle) ? Float32Array.from(angle, rotation) : rotation(angle),
    });
  }

  async #applyLabels(input: MapScatterDetailsInput, previous: Viewport | undefined) {
    const { ctx, labels } = input;
    if (this.#text && previous !== labels) {
      ctx.remove(this.#text);
      this.#text = undefined;
    }
    if (!labels) return;
    if (!this.#text) {
      const code = await import('./map-labels.ts').catch(() => {
        console.warn('[holochart] Could not load map labels.');
      });
      if (!code || this.#input !== input) return;
      this.#text = new code.MapLabels(input, labels);
      ctx.add(this.#text, labels);
    }
    this.#text.object.renderOrder = ctx.index;
    this.#text.apply(input);
    await this.#text.ready;
  }

  async #applySymbols(input: MapScatterDetailsInput) {
    const { marker, symbol } = input;
    if (!marker || (this.#symbol?.marker === marker && this.#symbol.symbol === symbol)) return;
    if (!symbol || symbol === 'circle') {
      marker.update({ symbol: 'circle' });
    } else {
      const loaded = await import('./maki-icons.ts').catch(() => {
        console.warn('[holochart] Could not load Maki map marker icons.');
      });
      if (this.#input !== input) return;
      const resolve = loaded
        ? (value: unknown) => registerIcon(value, loaded.makiPath)
        : () => 'circle';
      marker.update({ symbol: Array.isArray(symbol) ? symbol.map(resolve) : resolve(symbol) });
    }
    this.#symbol = { marker, symbol };
    await marker.ready;
  }

  dispose() {
    this.#stop?.();
    this.#input = undefined;
    this.#text = undefined;
    this.#symbol = undefined;
  }
}
