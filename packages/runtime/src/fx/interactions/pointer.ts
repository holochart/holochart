import type { InteractionState } from './state.ts';
import {
  local,
  component,
  capture,
  zoneAt,
  actionFor,
  request,
  setCursor,
  cursorFor,
} from './lifecycle.ts';
import { startPinch, pinchFrame, endPinch } from './wheel-pinch.ts';
import type { Drag } from './types.ts';
import type { SubplotInfo } from '../../contracts.ts';
import type { DragZone } from '../geometry.ts';
import { range, startRanges, finishDrag, drawGesture } from './drag.ts';
import { isDrawDragmode, type FxSettings } from '../settings.ts';
import { isTap, isPageScroll, isDoubleTap } from '../gestures.ts';
import {
  clearHover,
  dropProgrammaticHover,
  hoverAt,
  hovermode,
  syncHoverHighlight,
} from './hover.ts';
import type { ChartPoint } from '../../events.ts';
import { type Found } from '../hover.ts';
import { buildPoint } from '../event-point.ts';
import { emitSelection } from './selection.ts';
import { pagedSelection } from '../selection-event.ts';

export function onDown(state: InteractionState, e: PointerEvent): void {
  local(state, e);
  state.pointerInside = true;
  state.pointerType = e.pointerType;
  const pointerId = e.pointerId ?? 1;
  if (e.pointerType === 'touch') {
    state.touches.set(pointerId, { x: state.px, y: state.py });
    if (state.touches.size > 1) {
      // Fingers pinch, unless a view's drag owns the gesture (it ignores extra fingers).
      if (!state.drag?.component && !state.pinch) {
        state.multiTouch = true;
        startPinch(state, e);
      }
      return;
    }
  }
  if (state.drag || (e.button ?? 0) !== 0) return;
  const drag: Drag = {
    action: 'none',
    subplot: undefined,
    zone: undefined,
    pointerId,
    x0: state.px,
    y0: state.py,
    x: state.px,
    y: state.py,
    moved: false,
    shift: e.shiftKey,
    rx: [0, 1],
    ry: [0, 1],
    starts: new Map(),
    lasso: [],
    draw: undefined,
    last: new Map(),
    component: undefined,
  };
  const handled = component(state, 'down', e);
  if (handled) {
    drag.component = handled;
    state.drag = drag;
    // Capture here too, or a component drag released outside the chart never gets its `up`.
    capture(state, pointerId);
    return;
  }
  const s = state.settings;
  if (zoneAt(state, state.px, state.py)) {
    const sp = state.hitSubplot as SubplotInfo;
    const zone = state.hitZone as DragZone;
    drag.subplot = sp;
    drag.zone = zone;
    drag.rx = range(sp.xaxis);
    drag.ry = range(sp.yaxis);
    drag.starts = startRanges(state, sp);
    drag.action = actionFor(state, zone, sp, s);
    if (drag.action === 'lasso') drag.lasso.push(state.px, state.py);
    if (drag.action === 'draw' && isDrawDragmode(s.dragmode)) {
      drag.draw = s.dragmode;
      drag.lasso.push(state.px, state.py);
    }
  } else if (s.dragmode === 'select' || s.dragmode === 'lasso') {
    const area = state.host.selectArea?.(state.px, state.py);
    if (area) {
      drag.subplot = area;
      drag.zone = 'plot';
      drag.action = s.dragmode;
      if (s.dragmode === 'lasso') drag.lasso.push(state.px, state.py);
    }
  }
  state.drag = drag;
  capture(state, pointerId);
}

export function onMove(state: InteractionState, e: PointerEvent): void {
  local(state, e);
  state.pointerInside = true;
  state.pointerType = e.pointerType;
  state.lastEvent = e;
  const pointerId = e.pointerId ?? 1;
  if (e.pointerType === 'touch' && state.touches.has(pointerId)) {
    const t = state.touches.get(pointerId) as { x: number; y: number };
    t.x = state.px;
    t.y = state.py;
    if (state.pinch) {
      request(state, 'drag');
      return;
    }
    if (state.multiTouch) return;
  }
  const drag = state.drag;
  if (drag) {
    if (drag.pointerId !== pointerId) return;
    drag.x = state.px;
    drag.y = state.py;
    const dx = drag.x - drag.x0;
    const dy = drag.y - drag.y0;
    if (!drag.moved && !isTap(dx, dy, e.pointerType)) {
      drag.moved = true;
      if (drag.component) {
        // A view's drag moves what the pointer was over (a map pans, GEO6): the label of the
        // point hovered there would stay where the point no longer is.
        if (state.finder.count > 0) clearHover(state, e);
      } else if (e.pointerType === 'touch' && isPageScroll(state.touchAction, dx, dy)) {
        // Under `pan-y`, a swipe that starts vertically is the page's: the browser scrolls it
        // (and cancels the pointer).
        drag.action = 'none';
      } else {
        clearHover(state, e);
      }
    }
    if (drag.component) {
      component(state, 'move', e, drag.component);
      return;
    }
    if ((drag.action === 'lasso' || drag.action === 'draw') && drag.moved) {
      const n = drag.lasso.length;
      const lx = drag.lasso[n - 2] as number;
      const ly = drag.lasso[n - 1] as number;
      if (Math.abs(lx - drag.x) + Math.abs(ly - drag.y) >= 2) drag.lasso.push(drag.x, drag.y);
    }
    if (drag.moved) request(state, 'drag');
    return;
  }
  // Plain move: components first, then hover. Fingers only hover by tapping.
  if (e.pointerType === 'touch') return;
  dropProgrammaticHover(state);
  if (component(state, 'move', e)) {
    setCursor(state, state.cev.cursor ?? '');
    if (state.finder.count > 0) clearHover(state, e);
    return;
  }
  // A view that left the move to the chart, so that the points under it hover, may still have
  // said what a press there does (a map that pans, GEO6).
  const cursor = state.cev.cursor;
  zoneAt(state, state.px, state.py);
  setCursor(state, cursor ?? cursorFor(state, state.hitZone, state.settings));
  request(state, 'hover');
}

export function onUp(state: InteractionState, e: PointerEvent): void {
  local(state, e);
  const pointerId = e.pointerId ?? 1;
  if (e.pointerType === 'touch') {
    // A frame still pending has newer finger positions than the last preview.
    if (state.pinch && state.dragPending) {
      state.dragPending = false;
      pinchFrame(state);
    }
    state.touches.delete(pointerId);
    const multi = state.multiTouch;
    if (state.touches.size === 0) state.multiTouch = false;
    if (state.pinch) {
      endPinch(state);
      return;
    }
    if (multi) return;
  }
  const drag = state.drag;
  if (!drag || drag.pointerId !== pointerId) return;
  if (drag.moved) {
    drag.x = state.px;
    drag.y = state.py;
  } else if (state.hoverPending) request(state, 'hover');
  try {
    if (state.host.target.hasPointerCapture?.(pointerId)) {
      state.host.target.releasePointerCapture(pointerId);
    }
  } catch {
    // See #capture.
  }
  if (drag.component) {
    state.drag = null;
    component(state, 'up', e, drag.component);
    if (!drag.moved) componentClick(state, e, drag);
    return;
  }
  if (!drag.moved) {
    state.drag = null;
    click(state, e, drag);
    return;
  }
  state.dragPending = false;
  try {
    finishDrag(state, drag, e);
  } finally {
    state.drag = null;
    state.host.layer.hideOverlay();
  }
  if (e.pointerType !== 'touch') request(state, 'hover');
}

export function onCancel(state: InteractionState, e: PointerEvent): void {
  state.touches.delete(e.pointerId ?? 1);
  if (state.touches.size === 0) state.multiTouch = false;
  const pinch = state.pinch;
  state.pinch = null;
  // Undo previews: back to the ranges the gesture started from.
  if (pinch && pinch.last.size > 0) state.host.preview(new Map(pinch.starts));
  const drag = state.drag;
  state.drag = null;
  if (drag) cancelDrag(state, drag, e);
}

/** End a gesture without committing it (pointer cancelled, or a pinch took over). */
export function cancelDrag(state: InteractionState, drag: Drag, e: PointerEvent): void {
  if (drag.component) {
    // The gesture's view must hear that it ended (`leave`: no `up` or click follows).
    component(state, 'leave', e, drag.component);
    return;
  }
  state.host.layer.hideOverlay();
  if (drag.action === 'draw' && drag.moved) drawGesture(state, drag, 'cancel');
  if (drag.last.size > 0 && drag.subplot) state.host.preview(new Map(drag.starts));
}

export function onLeave(state: InteractionState, e: PointerEvent): void {
  // A lifted finger leaves too: a tap's hover stays (a tap elsewhere replaces it).
  if (state.drag || e.pointerType === 'touch') return;
  state.pointerInside = false;
  state.hoverPending = false;
  component(state, 'leave', e);
  setCursor(state, '');
  // A programmatic hover (`chart.hover`) is not the pointer's: leaving keeps it (a move over
  // the plot replaces it).
  if (state.programmatic) syncHoverHighlight(state);
  else clearHover(state, e);
}

/**
 * A press and release on a component that took the press. The component gets the click first;
 * one that asks for it (`ComponentView.clickThrough`) and leaves the click lets it become a
 * click on the points under it.
 */
export function componentClick(state: InteractionState, e: PointerEvent, drag: Drag): void {
  const view = drag.component;
  if (e.pointerType === 'touch') tap(state, e);
  const double = isDouble(state, e);
  const handled = component(state, 'click', e, view);
  if (!handled && (view as { clickThrough?: boolean } | undefined)?.clickThrough === true) {
    emitClick(state, e, drag, state.settings);
  }
  if (double) component(state, 'dblclick', e, view);
}

/** Whether a click completes a double click (else it is recorded as the first one). */
export function isDouble(state: InteractionState, e: PointerEvent): boolean {
  const now = e.timeStamp || performance.now();
  const last = state.lastClick;
  const px = state.px;
  const py = state.py;
  if (
    isDoubleTap(
      now - last.time,
      px - last.x,
      py - last.y,
      state.settings.doubleClickDelay,
      e.pointerType,
    )
  ) {
    last.time = -Infinity;
    return true;
  }
  last.time = now;
  last.x = px;
  last.y = py;
  return false;
}

/**
 * A tap's hover (E6.6): what a mouse moving to the tap would show — component views first (their
 * highlights), else the points there. It stays until a tap elsewhere, on the chart or off it.
 */
export function tap(state: InteractionState, e: PointerEvent): void {
  state.lastEvent = e;
  if (component(state, 'move', e)) {
    if (state.finder.count > 0) clearHover(state, e);
  } else {
    hoverAt(state, state.px, state.py, true);
  }
  if (!state.outside) {
    state.outside = true;
    state.host.target.ownerDocument.addEventListener('pointerdown', state.onOutside, true);
  }
}

/** A press off the chart after a tap: hide the tap's hover, like the pointer leaving. */
export function onOutside(state: InteractionState, e: PointerEvent): void {
  if (state.drag || e.composedPath().includes(state.host.target)) return;
  state.pointerInside = false;
  component(state, 'leave', e);
  if (!state.programmatic) clearHover(state, e);
}

export function click(state: InteractionState, e: PointerEvent, drag: Drag): void {
  const host = state.host;
  const s = state.settings;
  // A tap hovers where it lands first, like a mouse moving there (E6.6).
  if (e.pointerType === 'touch') tap(state, e);
  const double = isDouble(state, e);
  const clickHandled = component(state, 'click', e);
  if (!clickHandled) emitClick(state, e, drag, s);
  if (double) {
    if (component(state, 'dblclick', e)) return;
    if (drag.zone === undefined) return;
    if ((s.dragmode === 'select' || s.dragmode === 'lasso') && host.clearSelection()) {
      host.events.emit('deselect');
    } else if (s.doubleClick !== false) {
      host.resetView(s.doubleClick);
    }
    host.events.emit('doubleclick');
  }
}

export function emitClick(
  state: InteractionState,
  e: PointerEvent,
  drag: Drag,
  s: FxSettings,
): void {
  const host = state.host;
  const mode = hovermode(state);
  if (!mode || (!s.clickEvent && !s.clickSelect)) return;
  const finder = state.clickFinder;
  finder.find(
    host.subplots(),
    state.entriesFor,
    state.px,
    state.py,
    mode,
    s.hoverdistance,
    host.domainEntries?.(),
  );
  if (s.clickEvent && finder.count) {
    const points: ChartPoint[] = [];
    for (let i = 0; i < finder.count; i++) {
      const f = finder.found[i] as Found;
      points.push(buildPoint(f.entry, f.point, true));
    }
    host.events.emit('click', { points, event: e });
  }
  if (!s.clickSelect || pagedSelection?.click(state, e, drag, mode)) return;
  if (!finder.count) {
    if (drag.zone === 'plot' && host.clearSelection()) host.events.emit('deselect');
    return;
  }
  // Click-select: the clicked points; shift toggles them in the current selection.
  const next = new Map<number, number[]>();
  const sp = finder.subplot;
  if (sp)
    for (const entry of host.entries(sp)) if (entry.module.selectPoints) next.set(entry.index, []);
  for (let i = 0; i < finder.count; i++) {
    const f = finder.found[i] as Found;
    // Traces without selection support (pie) are not click-selected.
    if (!f.entry.module.selectPoints) continue;
    const list = next.get(f.entry.index) ?? [];
    // A point that is not one of the trace's own (a graph link) names what it selects.
    if (f.point.selects) list.push(...f.point.selects);
    else list.push(f.point.pointIndex);
    next.set(f.entry.index, list);
  }
  if (next.size === 0) return;
  if (drag.shift) {
    for (const [index, list] of next) {
      const set = new Set(host.selection(index) ?? []);
      for (const p of list) {
        if (set.has(p)) set.delete(p);
        else set.add(p);
      }
      next.set(
        index,
        [...set].sort((a, b) => a - b),
      );
    }
  }
  host.select(next);
  emitSelection(state, next, { event: e });
}
