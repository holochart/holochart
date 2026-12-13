/** Trace drawing on first use; schemas, defaults and calc remain synchronous (C9). */
import { Object3D } from 'three';
import type { Primitive } from '@mk7s/holochart-render';
import type {
  ComponentPointerEvent,
  HoverPoint,
  TracePlotContext,
  TraceRenderer,
  TraceUpdatePlan,
  TraceView,
} from '@mk7s/holochart-runtime';

/** Trace renderer with optional preloading before synchronous drawing. @experimental */
export interface LazyTraceRenderer<C> extends TraceRenderer<C> {
  preload(): Promise<void>;
}

class PendingView implements Primitive<never> {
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

/** Load drawing on first use, retry failures, and hold chart readiness until the view attaches. @experimental */
export function createLazyTraceRenderer<C>(
  name: string,
  fetch: () => Promise<TraceRenderer<C>>,
): LazyTraceRenderer<C> {
  let renderer: TraceRenderer<C> | undefined;
  let pending: Promise<TraceRenderer<C>> | undefined;
  const load = (): Promise<TraceRenderer<C>> =>
    (pending ??= fetch().then(
      (value) => (renderer = value),
      (error) => {
        pending = undefined;
        throw error;
      },
    ));
  return {
    preload: () => load().then(() => undefined),
    create: (ctx) => (renderer ? renderer.create(ctx) : new LazyView(name, ctx, load)),
  };
}

class LazyView<C> implements TraceView<C> {
  readonly #name: string;
  #ctx: TracePlotContext<C>;
  readonly #loadRenderer: () => Promise<TraceRenderer<C>>;
  #view: TraceView<C> | undefined;
  #hold: PendingView | undefined;
  #disposed = false;
  constructor(name: string, ctx: TracePlotContext<C>, load: () => Promise<TraceRenderer<C>>) {
    this.#name = name;
    this.#ctx = ctx;
    this.#loadRenderer = load;
    this.#load();
  }
  update(ctx: TracePlotContext<C>, plan: TraceUpdatePlan): void {
    if (this.#disposed) return;
    this.#ctx = ctx;
    if (this.#view) this.#view.update(ctx, plan);
    else if (!this.#hold) this.#load();
  }
  handlePointer(event: ComponentPointerEvent): boolean | void {
    return this.#view?.handlePointer?.(event);
  }
  get hoverPointAt(): TraceView<C>['hoverPointAt'] {
    return this.#view?.hoverPointAt?.bind(this.#view);
  }
  highlightHover(point: HoverPoint | undefined): void {
    this.#view?.highlightHover?.(point);
  }
  get paintExport(): TraceView<C>['paintExport'] {
    return this.#view?.paintExport?.bind(this.#view);
  }
  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#view?.dispose?.();
    this.#view = undefined;
    if (this.#hold) this.#ctx.remove(this.#hold);
    this.#hold = undefined;
  }
  #load(): void {
    const ready = this.#loadRenderer()
      .then((renderer) => {
        if (this.#disposed || this.#hold !== hold) return;
        this.#view = renderer.create(this.#ctx);
        this.#ctx.invalidate();
      })
      .catch((error) => {
        if (!this.#disposed)
          console.error(`[holochart] could not load/draw ${this.#name} renderer:`, error);
      })
      .finally(() => {
        if (!this.#disposed && this.#hold === hold) {
          this.#hold = undefined;
          this.#ctx.remove(hold);
        }
      });
    const hold = new PendingView(ready);
    this.#hold = hold;
    this.#ctx.add(hold);
  }
}
