/**
 * Subplot components whose drawing loads with the first figure that has such a subplot: a chart
 * without one doesn't fetch it. `chart.ready`, updates and exports wait for the code.
 */
import type { Primitive } from '@mk7s/holochart-render';
import type {
  ComponentDrawContext,
  ComponentPointerEvent,
  ComponentRenderer,
  ComponentUpdatePlan,
  ComponentView,
  CoordinateFrame,
  SelectArea,
} from '@mk7s/holochart-runtime';
import { Object3D } from 'three';

/** Draws nothing; the chart waits for its `ready` as it does for text and images. */
class Pending implements Primitive<never> {
  readonly object = new Object3D();
  readonly ready: Promise<void>;
  constructor(ready: Promise<void>) {
    this.ready = ready;
  }
  update(): void {}
  setTransform(): void {}
  setViewport(): void {}
  dispose(): void {}
}

type Used = (ctx: ComponentDrawContext) => boolean;
type Load = () => Promise<ComponentRenderer>;

/** Stands in for the view until its code has loaded. */
class LazyView implements ComponentView {
  #ctx: ComponentDrawContext;
  readonly #used: Used;
  readonly #load: Load;
  #view: ComponentView | undefined;
  #pending: Pending | undefined;
  #disposed = false;

  constructor(ctx: ComponentDrawContext, used: Used, load: Load) {
    this.#ctx = ctx;
    this.#used = used;
    this.#load = load;
    this.#start();
  }

  update(ctx: ComponentDrawContext, plan: ComponentUpdatePlan): void {
    this.#ctx = ctx;
    if (this.#view) this.#view.update(ctx, plan);
    else this.#start();
  }

  #start(): void {
    if (this.#pending || !this.#used(this.#ctx)) return;
    const pending = new Pending(
      this.#load()
        .then((renderer) => {
          if (!this.#disposed) this.#view = renderer.create(this.#ctx);
        })
        // The next draw tries again.
        .catch((error: unknown) => console.error('[holochart] could not draw a subplot:', error))
        .then(() => {
          this.#pending = undefined;
          if (this.#disposed) return;
          this.#ctx.remove(pending);
          this.#ctx.invalidate();
        }),
    );
    this.#pending = pending;
    this.#ctx.add(pending);
  }

  coordinateFrame(id: string): CoordinateFrame | undefined {
    return this.#view?.coordinateFrame?.(id);
  }

  selectArea(x: number, y: number): SelectArea | undefined {
    return this.#view?.selectArea?.(x, y);
  }

  handlePointer(event: ComponentPointerEvent): boolean {
    return this.#view?.handlePointer?.(event) === true;
  }

  dispose(): void {
    this.#disposed = true;
    this.#view?.dispose?.();
  }
}

/** The renderer that `fetch` loads for the first chart that has `used` it. */
export function lazyComponentRenderer(used: Used, fetch: Load): ComponentRenderer {
  let renderer: ComponentRenderer | undefined;
  let loading: ReturnType<Load> | undefined;
  const load: Load = () =>
    (loading ??= fetch().then(
      (loaded) => (renderer = loaded),
      (error: unknown) => {
        loading = undefined;
        throw error;
      },
    ));
  return {
    create: (ctx) => (renderer ? renderer.create(ctx) : new LazyView(ctx, used, load)),
  };
}
