import type { InteractionHost } from './interactions/types.ts';
import { InteractionState } from './interactions/state.ts';
import {
  mountInteraction,
  destroyInteraction,
  refreshInteraction,
} from './interactions/lifecycle.ts';
import {
  hoverInteraction,
  unhoverInteraction,
  rehoverInteraction,
  hoverFoundInteraction,
} from './interactions/hover.ts';
import type { Found } from './hover.ts';
import { prepareSpikes } from './interactions/spikes-loader.ts';

/**
 * Pointer interaction for 2D charts (plan E6.1–E6.4, E6.6): hover, click and double-click, box
 * zoom, pan, axis drags, scroll and pinch zoom, and box / lasso selection, all emitting the chart
 * events of plan §7.5.
 *
 * ## Dispatch order
 *
 * Every pointer event is first offered to component views (`ComponentView.handlePointer`, topmost
 * first). If one handles it — a legend item, say — the chart's own handling is skipped for that
 * event (and, for a handled `down`, for the whole gesture: a hovered point is unhovered when the
 * view's drag starts to move, and a press released without moving is the view's click, or with
 * `ComponentView.clickThrough` a click on the points under it). Otherwise:
 *
 * - **move** (no button): hover. Moves only record the position; the work runs once per animation
 *   frame at the latest position, so a slow frame never builds a backlog and the last position
 *   always resolves (E2.17). Unchanged results emit nothing and touch no DOM.
 * - **down → move → up** in a subplot: the gesture `dragmode` asks for (zoom box, pan, select,
 *   lasso, or a shape-drawing gesture offered to `ComponentView.drawShape`); on the axis strips beside a subplot, axis-end drags scale one end and axis-middle drags
 *   pan that axis. Range changes during a drag are previews (transform-only updates, `relayouting`
 *   once per frame); the gesture's end commits them with one `relayout`.
 * - **down → up** without moving: `click` (and `doubleclick` within `config.doubleClickDelay`).
 * - **wheel** with `config.scrollZoom`: zoom at the cursor, committed after the wheel rests.
 * - **two touch pointers**: pinch zoom and pan around the fingers' midpoint (a runtime drag in
 *   progress is cancelled; a view's drag keeps its gesture and extra fingers are ignored). The
 *   gesture stays two-finger until every finger lifts.
 *
 * ## Touch (E6.6)
 *
 * Mouse, pen and touch share the handlers above (Pointer Events). Touch differs where fingers do:
 * a press is a tap within `TAP_TOLERANCE` (`gestures.ts`); a tap is a hover at that point (as if
 * a mouse moved there) followed by the click, and the hover stays until a tap elsewhere — on the
 * chart or off it; lifting a finger (`pointerleave`) keeps it. Two taps within
 * `config.doubleClickDelay` and `DOUBLE_TAP_DISTANCE` are a double click. The canvas
 * `touch-action` (see `touch-action.ts`) leaves page scrolling to the browser where the chart does not
 * need the gesture; under `pan-y`, a swipe that starts vertically is the page's and the chart
 * ignores it.
 *
 * ## 2.5D view (E8.9)
 *
 * On a subplot drawn in perspective (`layout.view3d`: its viewport has a `projector`), the
 * pointer is mapped onto the plot plane (or the extruded shape under it) before the chart's own
 * handling, so hover, click, zoom, pan and selection work on the plane in data terms, exactly as in
 * the flat view; component views still get screen positions. Hover labels, spikes and drag
 * outlines are drawn projected back onto the screen (the hover layer's `projector`).
 */

export type { InteractionHost } from './interactions/types.ts';

/**
 * The interaction controller of one chart. Created by the chart when it is interactive
 * (`config.staticPlot` false) and destroyed with it.
 */
export class Interaction {
  readonly #state: InteractionState;
  constructor(host: InteractionHost) {
    this.#state = new InteractionState(host);
    mountInteraction(this.#state);
  }

  prepareSpikes(): Promise<void> | undefined {
    return prepareSpikes(this.#state.host.subplots());
  }

  destroy(): void {
    return destroyInteraction(this.#state);
  }

  /**
   * After a pipeline run: settings may have changed and hovered points may have moved. Labels
   * are redrawn at the latest pointer position (a finger's only if a tap hovered there: where one
   * dragged and lifted nothing is hovered); programmatic hover is dropped.
   */
  refresh(): void {
    return refreshInteraction(this.#state);
  }

  /**
   * Programmatic hover (plan E6.1 `Fx.hover`): points by trace and index, or a position in data
   * units on a subplot (default `xy`), resolved with the current `hovermode`.
   */
  hover(
    target:
      | readonly {
          readonly curveNumber: number;
          readonly pointNumber: number;
          readonly kind?: string;
        }[]
      | { readonly xval?: unknown; readonly yval?: unknown; readonly subplot?: string },
  ): void {
    return hoverInteraction(this.#state, target);
  }

  /** Hide hover labels and emit `unhover` if something was hovered. */
  unhover(): void {
    return unhoverInteraction(this.#state);
  }

  /**
   * Hover again at the pointer's latest position on the next frame, labels redrawn (M6: a hover
   * source answered asynchronously, a 3D scene's GPU pick, or its camera moved). Nothing while
   * the pointer is away, during a gesture or while the app's hover (`hover`) is shown.
   */
  rehover(): void {
    return rehoverInteraction(this.#state);
  }

  /**
   * {@link hover} for points the caller already resolved (keyboard navigation, E6.5, `keyboard.ts`),
   * so domain traces' points (pie slices) get their labels where the trace put them.
   */
  hoverFound(found: readonly Found[]): void {
    return hoverFoundInteraction(this.#state, found);
  }
}
