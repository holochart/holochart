/**
 * DOM layers of traces (ADR-030): one absolutely placed element per trace view that draws real DOM
 * (`TracePlotContext.domLayer`), above the canvas and below the hover labels (`z-index: 2`) and the
 * DOM components (`z-index: 1000` and up).
 *
 * The runtime owns the element: it creates it on the view's first request, places it on the trace's
 * rect before every update, and removes it after the view is disposed. Presses on it never reach
 * the chart's own interactions (zoom, pan, select, double-click reset), so the trace's DOM keeps
 * its native behaviour: links, text selection, scrolling.
 */
import type { ViewportRect } from '@mk7s/holochart-render';

/** Events a press or a scroll on a DOM layer must not hand to the chart. */
const SHIELDED = [
  'pointerdown',
  'pointermove',
  'pointerup',
  'mousedown',
  'touchstart',
  'dblclick',
  'wheel',
] as const;

const stop = (event: Event): void => event.stopPropagation();

/** One trace view's DOM layer. */
export interface DomLayer {
  readonly element: HTMLDivElement;
  /** Where the layer was last placed. */
  readonly rect: Readonly<ViewportRect>;
  /** Move and size the layer to `rect` (container px, top-left origin). */
  place(rect: Readonly<ViewportRect>): void;
  /** Take the layer out of the document (idempotent). */
  remove(): void;
}

/** Create a DOM layer in `container`, at `rect`. */
export function createDomLayer(container: HTMLElement, rect: Readonly<ViewportRect>): DomLayer {
  const doc = container.ownerDocument;
  const element = doc.createElement('div');
  element.dataset['holochartLayer'] = 'trace';
  element.style.cssText = 'position:absolute;overflow:hidden;z-index:1;box-sizing:border-box;';
  // Placed against the container, like the hover labels (`fx/labels.ts`).
  const pos = doc.defaultView?.getComputedStyle(container).position;
  if (!pos || pos === 'static') container.style.position = 'relative';
  for (const type of SHIELDED) element.addEventListener(type, stop);
  container.appendChild(element);
  let removed = false;
  let placed: Readonly<ViewportRect> = rect;
  const layer: DomLayer = {
    element,
    get rect() {
      return placed;
    },
    place(r) {
      placed = { x: r.x, y: r.y, width: r.width, height: r.height };
      const st = element.style;
      st.left = `${r.x}px`;
      st.top = `${r.y}px`;
      st.width = `${Math.max(0, r.width)}px`;
      st.height = `${Math.max(0, r.height)}px`;
    },
    remove() {
      if (removed) return;
      removed = true;
      for (const type of SHIELDED) element.removeEventListener(type, stop);
      element.remove();
    },
  };
  layer.place(rect);
  return layer;
}
