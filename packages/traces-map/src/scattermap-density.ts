import { toRGBA } from '@mk7s/holochart-core';
import { buildColorscaleLUT, type Viewport } from '@mk7s/holochart-render';
import type { TracePlotContext, TraceRenderer } from '@mk7s/holochart-runtime';
import { resolveColorscale } from '@mk7s/holochart-traces-basic';
import { Vector4 } from 'three';
import { DENSITY_PAGE_THRESHOLD } from './density-data.ts';
import { DensityLayer } from './density-layer.ts';
import { onMapFrame } from './map-frame.ts';
import { orderedScale } from './palette.ts';
import type { MapScatterCalc } from './scattermap.ts';

const MAX_SAMPLES = 4096;
type Marker = Readonly<Record<string, unknown>>;
type Display = 'markers' | 'density';

export interface MapDensityInput {
  scatter: MapScatterCalc;
  mapViewport: Viewport;
  showMarkers(visible: boolean): void;
}

type MapDensityContext = TracePlotContext<MapDensityInput>;

/** Sample at most one point per equal-sized interval, varying the offset within each interval. */
function visibleCount({ x, y }: MapScatterCalc, viewport: Viewport, matrix: Vector4): number {
  const projection = viewport.camera.projectionMatrix;
  const count = Math.min(MAX_SAMPLES, x.length);
  const stride = x.length / count;
  let visible = 0;
  for (let i = 0; i < count; i++) {
    const fraction = (Math.imul(i, 0x9e3779b9) >>> 0) / 0x100000000;
    const row = Math.floor((i + fraction) * stride);
    const p = matrix.set(x[row]!, y[row]!, 0, 1).applyMatrix4(projection);
    if (p.w > 0 && Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) <= p.w) visible++;
  }
  return visible ? visible * stride : 0;
}

function ramp(marker: Marker, lineColor: unknown) {
  const scale = resolveColorscale(marker['colorscale']);
  if (scale) return buildColorscaleLUT(orderedScale(scale, marker['reversescale'] === true));
  const value = typeof marker['color'] === 'string' ? marker['color'] : lineColor;
  const [r, g, b, a] = (typeof value === 'string' && toRGBA(value)) || [0.12, 0.36, 0.72, 1];
  return buildColorscaleLUT([
    [0, [r, g, b, 0.25 * a]],
    [1, [r, g, b, a]],
  ]);
}

class ScatterMapDensity {
  #ctx!: MapDensityContext;
  #state?: Display;
  #layer?: DensityLayer;
  #stop?: () => void;
  readonly #clip = new Vector4();

  update(ctx: MapDensityContext): void {
    if (ctx.calc.mapViewport !== this.#ctx?.calc.mapViewport) {
      this.dispose();
      this.#state = undefined;
      this.#stop = onMapFrame(ctx.calc.mapViewport, () => this.#apply(false));
    }
    this.#ctx = ctx;
    this.#apply(true);
  }

  #apply(update: boolean): void {
    const { trace } = this.#ctx;
    const { scatter, mapViewport, showMarkers } = this.#ctx.calc;
    const marker = trace['marker'] as Marker;
    const size = scatter.x.length;
    const { width, height } = mapViewport.rect;
    const threshold = Number(marker['aggregatethreshold'] ?? 1) * width * height;
    let next: Display | undefined;
    if (marker['aggregate'] === 'density' || size > DENSITY_PAGE_THRESHOLD) next = 'density';
    else {
      const limit = this.#state === 'density' ? threshold * 0.5 : threshold;
      if (size <= limit) next = 'markers';
      else if (mapViewport.visible && mapViewport.projector) {
        next = visibleCount(scatter, mapViewport, this.#clip) > limit ? 'density' : 'markers';
      }
    }
    if (!update && this.#state === next) return;
    this.#state = next;
    if (next === 'density') {
      const data = {
        x: scatter.x,
        y: scatter.y,
        weight: undefined,
        radius: 4,
        intensity: 8,
        range: [0, 1] as const,
        opacity:
          Number(trace['opacity'] ?? 1) *
          (typeof marker['opacity'] === 'number' ? marker['opacity'] : 1),
        ramp: ramp(marker, (trace['line'] as { color?: unknown } | undefined)?.color),
      };
      if (this.#layer) this.#layer.update(data);
      else this.#ctx.add((this.#layer = new DensityLayer(data, this.#ctx.invalidate)), mapViewport);
      this.#layer.object.renderOrder = this.#ctx.index * 3 + 2;
    } else this.#dropLayer();
    showMarkers(next === 'markers');
  }

  #dropLayer() {
    if (this.#layer) this.#ctx.remove(this.#layer);
    this.#layer = undefined;
  }

  dispose(): void {
    this.#stop?.();
    this.#stop = undefined;
    this.#dropLayer();
  }
}

export const scatterMapDensityRenderer: TraceRenderer<MapDensityInput> = {
  create(ctx) {
    const density = new ScatterMapDensity();
    density.update(ctx);
    return density;
  },
};
