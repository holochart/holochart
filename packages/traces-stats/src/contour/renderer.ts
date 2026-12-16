/** Contour drawing and label placement load only when a contour trace creates a view (C9). */
import { Object3D } from 'three';
import type { Primitive } from '@mk7s/holochart-render';
import type {
  ComponentPointerEvent,
  TracePlotContext,
  TraceRenderer,
  TraceUpdatePlan,
  TraceView,
} from '@mk7s/holochart-runtime';
import type { ContourCalc, ContourRendererOptions } from './plot.ts';

type Module = typeof import('./plot.ts');
let module: Module | undefined;
let pending: Promise<Module> | undefined;
/** Shared fetch, retryable after a failure; schemas and calc stay synchronous. @internal */
export function loadContourRenderer(): Promise<Module> {
  return (pending ??= import('./plot.ts').then(
    (value) => (module = value),
    (error) => {
      pending = undefined;
      throw error;
    },
  ));
}
class PendingRenderer implements Primitive<never> {
  readonly object = new Object3D();
  readonly ready: Promise<void>;
  constructor(ready: Promise<void>) {
    this.ready = ready;
    this.object.visible = false;
  }
  update(): void {}
  setTransform(): void {}
  setViewport(): void {}
  dispose(): void {}
}
/** Same renderer contract, with readiness held by a hidden primitive during the first load. @internal */
export function createContourRenderer<C extends ContourCalc>(
  options: ContourRendererOptions<C> = {},
): TraceRenderer<C> {
  return {
    create: (ctx) =>
      module
        ? module.createContourRenderer(options).create(ctx)
        : new LazyContourView(ctx, options),
  };
}
class LazyContourView<C extends ContourCalc> implements TraceView<C> {
  #ctx: TracePlotContext<C>;
  readonly #options: ContourRendererOptions<C>;
  #view: TraceView<C> | undefined;
  #hold: PendingRenderer | undefined;
  #disposed = false;
  constructor(ctx: TracePlotContext<C>, options: ContourRendererOptions<C>) {
    this.#ctx = ctx;
    this.#options = options;
    this.#load();
  }
  update(ctx: TracePlotContext<C>, plan: TraceUpdatePlan): void {
    this.#ctx = ctx;
    if (this.#view) this.#view.update(ctx, plan);
    else if (!this.#hold) this.#load();
  }
  handlePointer(event: ComponentPointerEvent): boolean | void {
    return this.#view?.handlePointer?.(event);
  }
  dispose(): void {
    this.#disposed = true;
    this.#view?.dispose?.();
    this.#view = undefined;
    this.#hold = undefined;
  }
  #load(): void {
    const ready = loadContourRenderer()
      .then((value) => {
        if (this.#disposed || this.#hold !== hold) return;
        this.#view = value.createContourRenderer(this.#options).create(this.#ctx);
        this.#ctx.invalidate();
      })
      .catch((error) => {
        if (!this.#disposed)
          console.error('[holochart] could not load/draw contour renderer:', error);
      })
      .finally(() => {
        if (!this.#disposed && this.#hold === hold) {
          this.#hold = undefined;
          this.#ctx.remove(hold);
        }
      });
    const hold = new PendingRenderer(ready);
    this.#hold = hold;
    this.#ctx.add(hold);
  }
}
