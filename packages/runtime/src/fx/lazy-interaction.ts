/**
 * The pointer controller a chart holds while the code behind it is on its way.
 *
 * Hover, clicks, zoom, pan and selection don't draw anything on their own, so their code
 * (`pipeline/interaction-host.ts`) is a chunk of its own, fetched once the chart is drawn: it
 * delays neither the first frame nor `chart.ready`. A pointer event, a `chart.hover` call or
 * keyboard focus before that fetches it right away. What happened meanwhile is kept and handled
 * in order when the code arrives, so an early click isn't lost.
 *
 * Once any chart on the page has loaded the code, every later chart gets its controller at once.
 */
import type { RenderRoot } from '@mk7s/holochart-render';
import type { ChartState } from '../pipeline/state.ts';
import type { Interaction } from './interaction.ts';
import type { InteractionHost } from './interactions/types.ts';
import { isFixed } from '../pipeline/interaction.ts';
import { subplotsTouchAction, traceTouchAction } from './touch-action.ts';

type Code = typeof import('../pipeline/interaction-host.ts');
type Loaded = ReturnType<Code['createInteraction']>;

let code: Code | undefined;
let loading: Promise<Code> | undefined;

/** Fetch the interaction code (charts do so on their own). A failed load is retried. */
export function loadInteractions(): Promise<Code> {
  return (loading ??= import('../pipeline/interaction-host.ts').then(
    (m) => (code = m),
    (error: unknown) => {
      loading = undefined;
      throw error;
    },
  ));
}

/** The overlay element hover labels are drawn in, in its place among the chart's elements. */
export function createHoverLayerElement(container: HTMLElement): HTMLDivElement {
  const layer = container.ownerDocument.createElement('div');
  layer.className = 'holochart-fx';
  // Pointer feedback only: the same values are in the chart's accessible description (E17.1),
  // and labels that come and go with the mouse would be noise to a screen reader.
  layer.setAttribute('aria-hidden', 'true');
  layer.style.cssText =
    'position:absolute;left:0;top:0;width:0;height:0;overflow:visible;pointer-events:none;z-index:2;';
  // Hover labels are positioned against the container.
  const pos = container.ownerDocument.defaultView?.getComputedStyle(container).position;
  if (!pos || pos === 'static') container.style.position = 'relative';
  container.appendChild(layer);
  return layer;
}

const EVENTS = [
  'pointerdown',
  'pointermove',
  'pointerup',
  'pointercancel',
  'pointerleave',
  'wheel',
] as const;

/** See the module comment. */
export class LazyInteraction {
  readonly #runtime: ChartState;
  readonly #root: RenderRoot;
  readonly #layer: HTMLDivElement;
  #loaded: Loaded | undefined;
  /** Events and calls that wait for the code, in order. */
  #queue: (Event | ((fx: Interaction) => void))[] = [];
  #destroyed = false;

  constructor(runtime: ChartState, root: RenderRoot) {
    this.#runtime = runtime;
    this.#root = root;
    this.#layer = createHoverLayerElement(runtime.chart.element);
    if (code) this.#start(code);
    else for (const type of EVENTS) root.canvas.addEventListener(type, this.#keep, WHEEL);
  }

  /** Fetch the code now; charts call this once they are drawn. */
  load(): void {
    if (!this.#loaded) this.host().catch(warn);
  }

  /** What the controller reads from the chart, once its code is there (keyboard navigation). */
  async host(): Promise<InteractionHost> {
    const loaded = await loadInteractions();
    // Spike lines are a chunk of their own. Events keep queueing until it is there too, so that
    // none overtakes an earlier one.
    await loaded.prepareSpikes(this.#runtime.subplotList);
    // An event can't be dispatched again while its first dispatch is still going on, which this
    // code may be running in between two listeners of.
    if (this.#queue.length > 0) await new Promise((resolve) => setTimeout(resolve));
    if (this.#destroyed) return new Promise(() => {});
    return (this.#loaded ?? this.#start(loaded)).host;
  }

  prepareSpikes(): Promise<void> | undefined {
    return this.#loaded?.fx.prepareSpikes();
  }

  refresh(): void {
    if (this.#loaded) this.#loaded.fx.refresh();
    else {
      // The browser reads this when a finger lands: later, it has already taken the swipe.
      this.#root.canvas.style.touchAction = subplotsTouchAction(
        this.#runtime.chart.interaction.dragmode,
        this.#runtime.subplotList,
        (axis) => isFixed(this.#runtime, axis),
        traceTouchAction(this.#runtime),
      );
    }
  }

  hover(target: Parameters<Interaction['hover']>[0]): void {
    this.#call((fx) => fx.hover(target));
  }

  unhover(): void {
    if (this.#loaded || this.#queue.length > 0) this.#call((fx) => fx.unhover());
  }

  rehover(): void {
    this.#loaded?.fx.rehover();
  }

  hoverFound(found: Parameters<Interaction['hoverFound']>[0]): void {
    this.#call((fx) => fx.hoverFound(found));
  }

  destroy(): void {
    this.#destroyed = true;
    this.#queue = [];
    this.#unlisten();
    this.#loaded?.fx.destroy();
    this.#layer.remove();
  }

  #call(call: (fx: Interaction) => void): void {
    if (this.#loaded) call(this.#loaded.fx);
    else {
      this.#queue.push(call);
      this.load();
    }
  }

  readonly #keep = (e: Event): void => {
    const queue = this.#queue;
    const last = queue[queue.length - 1];
    // Of a pointer's run of moves only the latest position counts, as when they are handled.
    if (
      e.type === 'pointermove' &&
      last instanceof Event &&
      last.type === e.type &&
      (last as PointerEvent).pointerId === (e as PointerEvent).pointerId
    )
      queue.pop();
    queue.push(e);
    // A wheel the chart will zoom with must not scroll the page either.
    if (e.type === 'wheel' && this.#runtime.chart.interaction.scrollZoom) e.preventDefault();
    this.load();
  };

  #unlisten(): void {
    for (const type of EVENTS) this.#root.canvas.removeEventListener(type, this.#keep);
  }

  #start({ createInteraction }: Code): Loaded {
    this.#unlisten();
    const loaded = (this.#loaded = createInteraction(this.#runtime, this.#root, this.#layer));
    const queue = this.#queue;
    this.#queue = [];
    for (const item of queue) {
      // A handler of an earlier event may have destroyed the chart.
      if (this.#destroyed) break;
      if (typeof item === 'function') item(loaded.fx);
      // Dispatched, not handed over: a view that follows a gesture (a map, a 3D scene) listens
      // on the canvas or the window itself. The page sees such an event a second time.
      else this.#root.canvas.dispatchEvent(item);
    }
    return loaded;
  }
}

const WHEEL = { passive: false };

function warn(error: unknown): void {
  console.warn('holochart: loading interactions failed', error);
}
