/**
 * `marker.aggregate` (backlog V3-S1) on the scatter view's side, as much as the initial chunk
 * needs: which traces aggregate, and loading `density.ts` (the GPU code, the estimate and the
 * {@link DensityController}) with a dynamic `import()` the first time a trace sets
 * `marker.aggregate`, so charts that never aggregate never download it.
 */
import { Object3D } from 'three';
import type { FullTrace } from '@mk7s/holochart-core';
import type { Primitive } from '@mk7s/holochart-render';
import type {
  HoverContext,
  HoverPoint,
  HoverQuery,
  SelectionEventData,
  TracePlotContext,
} from '@mk7s/holochart-runtime';
import type { ScatterCalc } from './calc.ts';
import type { AggregateMode, DensityController, DensityPrimitive } from './density.ts';
import { hasMarkers } from './defaults.ts';
import { markerOf } from './style.ts';

type DensityModule = typeof import('./density.ts');
let densityModule: DensityModule | undefined;
let densityLoading: Promise<DensityModule> | undefined;

/** Load the density code once (a failed load is retried by the next trace that wants it). */
export function loadDensity(): Promise<DensityModule> {
  densityLoading ??= import('./density.ts').then(
    (mod) => (densityModule = mod),
    (error: unknown) => {
      densityLoading = undefined;
      throw error;
    },
  );
  return densityLoading;
}

/** The trace's `marker.aggregate` (`false` when unset or not a known value). */
export function aggregateMode(trace: FullTrace): AggregateMode {
  const value = (markerOf(trace) as { aggregate?: unknown }).aggregate;
  return value === 'auto' || value === 'density' || value === 'hexbin' || value === 'kde'
    ? value
    : false;
}

/** Above this many packed xy pairs (128 MiB), aggregated scatter uses bounded GPU buffers. */
export const DENSITY_PAGE_THRESHOLD = 16 * 1024 * 1024;

/** The overview has no point-level index at this scale, even when configured to use a worker. */
export function usesPagedDensity(trace: FullTrace, length: number): boolean {
  return (
    length > DENSITY_PAGE_THRESHOLD && hasMarkers(trace['mode']) && aggregateMode(trace) !== false
  );
}

/** A density bin, no bin at the cursor, or undefined for ordinary point hover. */
export function hoverDensity(
  calc: ScatterCalc,
  query: HoverQuery,
  ctx: HoverContext,
): HoverPoint | null | undefined {
  return densityModule?.densityHover(calc, query, ctx);
}

export function selectDensityBins(
  calc: ScatterCalc,
  _trace: FullTrace,
  selection: Iterable<number>,
  ctx: HoverContext,
  curveNumber: number,
): SelectionEventData['bins'] {
  return densityModule?.densitySelectionBins(calc, selection, ctx, curveNumber);
}

/** A stand-in while the density code loads: draws nothing, and `chart.ready` waits for it. */
function placeholder(ready: Promise<void>): Primitive<never> & { ready: Promise<void> } {
  const object = new Object3D();
  object.visible = false;
  return {
    object,
    ready,
    update() {},
    setTransform() {},
    setViewport() {},
    dispose() {
      object.removeFromParent();
    },
  };
}

/**
 * The density side of one scatter view: until the density code has loaded, a placeholder that
 * `chart.ready` waits for (nothing is drawn meanwhile); then the module's
 * {@link DensityController}. {@link sync} says whether the markers are drawn as density (or will
 * be, once the code loads) — the view then leaves its marker set hidden or uncreated.
 */
export class MarkerDensity {
  #controller: DensityController | undefined;
  #waiting: (Primitive<never> & { ready: Promise<void> }) | undefined;
  readonly #onLoad: () => void;

  /** `onLoad` redraws the view once the code has loaded (it calls {@link sync} again). */
  constructor(onLoad: () => void) {
    this.#onLoad = onLoad;
  }

  /** Whether the trace aggregates at all (density may still be off at this zoom). */
  get active(): boolean {
    return this.#waiting !== undefined || this.#controller !== undefined;
  }

  /** Whether the markers are drawn as density now (or wait for the density code). */
  get dense(): boolean {
    return this.#waiting !== undefined || (this.#controller?.dense ?? false);
  }

  /** The density primitive, once created (for tests and inspection). */
  get primitive(): DensityPrimitive | undefined {
    return this.#controller?.primitive;
  }

  /**
   * Bring the density in step with `ctx` (markers wanted by `mode`). Returns whether the markers
   * are drawn as density, or are waiting for the density code (nothing is drawn meanwhile).
   */
  sync(ctx: TracePlotContext<ScatterCalc>): boolean {
    const mode = aggregateMode(ctx.trace);
    if (!mode || ctx.calc.length === 0) {
      this.drop(ctx);
      return false;
    }
    const mod = densityModule;
    if (!mod) {
      if (!this.#waiting) {
        const ready = loadDensity().then(
          () => this.#onLoad(),
          (error: unknown) => {
            console.error('[holochart] could not load marker density:', error);
          },
        );
        this.#waiting = placeholder(ready);
        ctx.add(this.#waiting);
      }
      return true;
    }
    if (this.#waiting) {
      ctx.remove(this.#waiting);
      this.#waiting = undefined;
    }
    this.#controller ??= new mod.DensityController();
    return this.#controller.sync(ctx, mode);
  }

  /** Re-decide `'auto'` for a new view. Returns whether density turned on or off. */
  setTransform(ctx: TracePlotContext<ScatterCalc>): boolean {
    const mode = aggregateMode(ctx.trace);
    if (!mode || this.#waiting || !this.#controller) return false;
    return this.#controller.setTransform(ctx, mode);
  }

  /** Style-only update (colours, opacity). */
  restyle(ctx: TracePlotContext<ScatterCalc>): void {
    this.#controller?.restyle(ctx);
  }

  /** Remove the density (the trace no longer aggregates, or no longer draws markers). */
  drop(ctx: TracePlotContext<ScatterCalc>): void {
    if (this.#waiting) ctx.remove(this.#waiting);
    this.#waiting = undefined;
    this.#controller?.drop(ctx);
    this.#controller = undefined;
  }
}
