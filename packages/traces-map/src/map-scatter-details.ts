// The optional scatter-map feature path: simple circles and lines need neither this code nor Maki.
import { getIn, isArrayLike, toNumber, toRGBA } from '@mk7s/holochart-core';
import {
  MarkerSet,
  symbols,
  textContrastColor,
  type MarkerData,
  type Viewport,
} from '@mk7s/holochart-render';
import type { TracePlotContext } from '@mk7s/holochart-runtime';
import { latitude, mapOf, readMapLayout } from './layout.ts';
import { onMapFrame } from './map-frame.ts';
import type { MapLabels } from './map-labels.ts';
import type { MapScatterCalc } from './scattermap.ts';
import type { MapProjector } from './view.ts';

export interface MapScatterDetailsInput {
  ctx: TracePlotContext<MapScatterCalc>;
  viewport: Viewport;
  labels: Viewport | undefined;
  marker: MarkerSet | undefined;
  symbol: unknown;
  size: MarkerData['size'] | undefined;
  opacity: number;
  /** `cluster` is on, and the trace has markers. */
  clustered: boolean;
}

type LabelCode = typeof import('./map-labels.ts');
type ClusterCode = typeof import('./clusters.ts');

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
  #labelCode?: LabelCode;
  #clusterCode?: ClusterCode;
  #clusters?: { level: number; markers: MarkerSet; counts?: MapLabels };
  #symbol?: Pick<MapScatterDetailsInput, 'marker' | 'symbol'>;
  #bearing = 0;
  #stop?: () => void;

  async update(input: MapScatterDetailsInput) {
    const previous = this.#input;
    this.#input = input;
    if (input.viewport !== previous?.viewport) {
      this.#stop?.();
      this.#stop = onMapFrame(input.viewport, () => {
        this.#rotate(false);
        this.#regroup();
      });
    }
    this.#rotate(true);
    if (previous && (previous.labels !== input.labels || previous.viewport !== input.viewport))
      this.#dropLabels(previous.ctx);
    if (!input.clustered) this.#dropClusters(input.ctx);
    await Promise.all([this.#applyLabels(input), this.#applySymbols(input)]);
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

  #dropClusters(ctx: MapScatterDetailsInput['ctx']) {
    if (this.#clusters?.counts) ctx.remove(this.#clusters.counts);
    if (this.#clusters) ctx.remove(this.#clusters.markers);
    this.#clusters = undefined;
  }

  #dropLabels(ctx: MapScatterDetailsInput['ctx']) {
    this.#dropClusters(ctx);
    if (this.#text) ctx.remove(this.#text);
    this.#text = undefined;
  }

  async #applyLabels(input: MapScatterDetailsInput) {
    if (!input.labels) return;
    if (!this.#labelCode || (input.clustered && !this.#clusterCode)) {
      const [labelCode, clusterCode] = await Promise.all([
        import('./map-labels.ts').catch(() => {
          console.warn('[holochart] Could not load map labels.');
        }),
        input.clustered
          ? import('./clusters.ts').catch(() => {
              console.warn('[holochart] Could not load map clusters.');
            })
          : undefined,
      ]);
      this.#labelCode = labelCode ?? undefined;
      this.#clusterCode ??= clusterCode ?? undefined;
      if (this.#input !== input) return;
    }
    if (input.clustered && this.#clusterCode) this.#regroup(true);
    else this.#label(input);
    await Promise.all([this.#text?.ready, this.#clusters?.counts?.ready]);
  }

  #label(input: MapScatterDetailsInput) {
    const { ctx, viewport, labels } = input;
    if (!this.#labelCode || !labels) return;
    const placed = this.#labelCode.pointLabels(input);
    if (!this.#text) {
      if (!placed.labels.length) return;
      this.#text = new this.#labelCode.MapLabels(ctx.primitives, viewport, labels);
      ctx.add(this.#text, labels);
    }
    this.#text.object.renderOrder = ctx.index;
    this.#text.apply(placed);
  }

  /** Draw the clusters of the camera's zoom level. A frame on the same level changes nothing. */
  #regroup(changed = false) {
    const input = this.#input!;
    const code = this.#clusterCode;
    if (!input.clustered || !code) return;
    const { ctx, viewport, labels, marker, opacity } = input;
    const { calc, trace } = ctx;
    const zoom =
      (viewport.projector as MapProjector | undefined)?.zoom?.() ??
      readMapLayout(ctx.fullLayout[mapOf(trace)]).zoom;
    const level = code.clusterLevel(zoom);
    if (!changed && level === this.#clusters?.level) return;

    // The layout's font color suits the paper, not the circles.
    const automatic = getIn(trace, 'textfont.color') === getIn(ctx.fullLayout, 'font.color');
    const drawing = code.drawClusters(calc, level, {
      cluster: trace['cluster'] as Record<string, unknown>,
      opacity,
      color: (value) => toRGBA(String(value)) ?? [0, 0, 0, 1],
      latitude,
      ...(automatic && { contrast: textContrastColor }),
    });
    calc.shown = drawing?.shown;
    marker?.update({ x: calc.shown ?? calc.x, y: calc.y });
    const markers = drawing?.markers ?? { x: [], y: [] };
    if (this.#clusters) this.#clusters.markers.update(markers);
    else {
      const set = new MarkerSet(ctx.primitives, markers);
      ctx.add(set, viewport);
      this.#clusters = { level, markers: set };
    }
    const clusters = this.#clusters;
    clusters.level = level;
    // Above the lines and below the markers of the trace.
    clusters.markers.object.renderOrder = ctx.index * 3 + 1.5;
    if (labels && this.#labelCode) {
      if (!clusters.counts) {
        clusters.counts = new this.#labelCode.MapLabels(ctx.primitives, viewport, labels);
        ctx.add(clusters.counts, labels);
      }
      clusters.counts.object.renderOrder = ctx.index;
      clusters.counts.apply({
        style: this.#labelCode.labelStyle(input),
        labels: drawing?.counts ?? [],
      });
    }
    this.#label(input);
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
    this.#clusters = undefined;
    this.#symbol = undefined;
  }
}
