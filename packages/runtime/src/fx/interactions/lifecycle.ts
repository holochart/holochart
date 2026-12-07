import type { InteractionState } from './state.ts';

import { touchActionFor } from '../gestures.ts';
import { showsSpikes } from '../spikes.ts';
import { hoverInteraction, hoverAt } from './hover.ts';
import { inRect, dragZoneAt, type DragZone } from '../geometry.ts';
import { dragFrame } from './drag.ts';
import type { ComponentPointerEvent, SubplotInfo } from '../../contracts.ts';
import { type FxSettings, isDrawDragmode } from '../settings.ts';
import type { Action } from './types.ts';

export function destroyInteraction(state: InteractionState): void {
  if (state.destroyed) return;
  state.destroyed = true;
  const t = state.host.target;
  t.removeEventListener('pointerdown', state.onDown);
  t.removeEventListener('pointermove', state.onMove);
  t.removeEventListener('pointerup', state.onUp);
  t.removeEventListener('pointercancel', state.onCancel);
  t.removeEventListener('pointerleave', state.onLeave);
  t.removeEventListener('wheel', state.onWheel);
  if (state.frame) state.host.scheduler.cancel(state.frame);
  if (state.wheelTimer !== undefined) clearTimeout(state.wheelTimer);
  t.ownerDocument.removeEventListener('pointerdown', state.onOutside, true);
}

/**
 * After a pipeline run: settings may have changed and hovered points may have moved. Labels
 * are redrawn at the latest pointer position (a finger's only if a tap hovered there: where one
 * dragged and lifted nothing is hovered); programmatic hover is dropped.
 */
export function refreshInteraction(state: InteractionState): void {
  const s = (state.settings = state.host.settings());
  const subplots = state.host.subplots();
  // Touch gestures the chart doesn't use stay with the page (E6.6, see gestures.ts).
  let x = false;
  let y = false;
  for (const sp of subplots) {
    x ||= !state.host.isFixed(sp.xaxis);
    y ||= !state.host.isFixed(sp.yaxis);
  }
  state.host.target.style.touchAction = state.touchAction = touchActionFor(
    s.dragmode,
    subplots.length > 0,
    x,
    y,
    state.host.traceTouchAction?.(),
  );
  state.spikesOn = subplots.some((sp) => showsSpikes(sp.xaxis) || showsSpikes(sp.yaxis));
  if (!state.spikesOn) state.host.layer.hideSpikes();
  if (state.programmatic) {
    const target = state.programmaticTarget;
    if (target !== undefined && !state.pointerInside && !state.drag) {
      // Still the app's hover (nothing under the pointer replaced it): redraw it for the new
      // layout. The finder keeps the previous points, so no duplicate `hover` event.
      hoverInteraction(state, target);
    } else {
      state.programmatic = false;
      state.programmaticTarget = undefined;
      state.finder.reset();
      state.host.layer.hideLabels();
      state.host.layer.hideSpikes();
    }
  }
  // Where a finger dragged and lifted there is no hover to bring back, only a tap's to redraw.
  const fingerOnly = state.pointerType === 'touch' && state.finder.count === 0;
  if (state.pointerInside && !state.drag && !fingerOnly) {
    state.hoverForce = true;
    request(state, 'hover');
  }
}

export function local(state: InteractionState, e: MouseEvent): void {
  const r = state.host.target.getBoundingClientRect();
  const x = (state.sx = e.clientX - r.left);
  const y = (state.sy = e.clientY - r.top);
  // 2.5D view: the plot plane under the pointer (of the drag's subplot, the one it is over, or
  // the first).
  const all = state.host.subplots();
  const p = (state.drag?.subplot ?? all.find((sp) => inRect(sp.rect, x, y)) ?? all[0])?.viewport
    ?.projector;
  state.host.layer.projector = p;
  [state.px, state.py] = p ? p.unproject(x, y) : [x, y];
}

export function request(state: InteractionState, kind: 'hover' | 'drag'): void {
  if (kind === 'hover') state.hoverPending = true;
  else state.dragPending = true;
  if (!state.frame) state.frame = state.host.scheduler.request(state.onFrame);
}

export function onFrame(state: InteractionState): void {
  state.frame = 0;
  if (state.destroyed) return;
  if (state.dragPending) {
    state.dragPending = false;
    dragFrame(state);
  }
  if (state.hoverPending) {
    state.hoverPending = false;
    const force = state.hoverForce;
    state.hoverForce = false;
    if (state.pointerInside && !state.drag && !state.pinch)
      hoverAt(state, state.px, state.py, force);
  }
}

export function component(
  state: InteractionState,
  type: ComponentPointerEvent['type'],
  e: MouseEvent | undefined,
  only?: unknown,
): unknown {
  const ev = state.cev;
  ev.type = type;
  ev.x = state.sx;
  ev.y = state.sy;
  ev.button = e?.button ?? 0;
  ev.shiftKey = e?.shiftKey ?? false;
  ev.altKey = e?.altKey ?? false;
  ev.ctrlKey = e?.ctrlKey ?? false;
  ev.metaKey = e?.metaKey ?? false;
  ev.native = type === 'click' || type === 'dblclick' ? undefined : e;
  ev.cursor = undefined;
  return state.host.dispatch(ev, only);
}

export function setCursor(state: InteractionState, cursor: string): void {
  if (cursor === state.cursor) return;
  state.cursor = cursor;
  state.host.target.style.cursor = cursor;
}

/**
 * The subplot and drag zone under a container position (plot areas win over axis strips), into
 * `#hitSubplot` / `#hitZone` (fields, not a result object: this runs on every pointer move).
 * Returns whether anything was hit.
 */
export function zoneAt(state: InteractionState, x: number, y: number): boolean {
  state.hitSubplot = undefined;
  state.hitZone = undefined;
  const subplots = state.host.subplots();
  for (let i = 0; i < subplots.length; i++) {
    const sp = subplots[i] as SubplotInfo;
    const zone = dragZoneAt(sp.rect, x, y);
    if (zone === 'plot') {
      state.hitSubplot = sp;
      state.hitZone = zone;
      return true;
    }
    if (zone && !state.hitZone) {
      state.hitSubplot = sp;
      state.hitZone = zone;
    }
  }
  return state.hitZone !== undefined;
}

export function cursorFor(
  state: InteractionState,
  zone: DragZone | undefined,
  s: FxSettings,
): string {
  if (!zone || s.dragmode === false) return '';
  if (zone === 'plot') {
    if (s.dragmode === 'pan') return 'move';
    return s.dragmode === 'zoom' ||
      s.dragmode === 'select' ||
      s.dragmode === 'lasso' ||
      isDrawDragmode(s.dragmode)
      ? 'crosshair'
      : '';
  }
  if (zone.endsWith('middle')) return 'move';
  return zone.startsWith('x') ? 'ew-resize' : 'ns-resize';
}

export function capture(state: InteractionState, pointerId: number): void {
  try {
    state.host.target.setPointerCapture?.(pointerId);
  } catch {
    // Synthetic events (tests) have no active pointer to capture.
  }
}

export function actionFor(
  state: InteractionState,
  zone: DragZone,
  sp: SubplotInfo,
  s: FxSettings,
): Action {
  if (s.dragmode === false || s.dragmode === 'orbit' || s.dragmode === 'turntable') return 'none';
  if (zone === 'plot') {
    if (s.dragmode === 'pan') {
      return state.host.isFixed(sp.xaxis) && state.host.isFixed(sp.yaxis) ? 'none' : 'pan';
    }
    if (isDrawDragmode(s.dragmode)) return state.host.drawShape ? 'draw' : 'none';
    return s.dragmode;
  }
  const axis = zone.startsWith('x') ? sp.xaxis : sp.yaxis;
  if (state.host.isFixed(axis)) return 'none';
  return zone.endsWith('middle') ? 'axis-pan' : 'axis-end';
}

export function mountInteraction(state: InteractionState): void {
  const t = state.host.target;
  t.addEventListener('pointerdown', state.onDown);
  t.addEventListener('pointermove', state.onMove);
  t.addEventListener('pointerup', state.onUp);
  t.addEventListener('pointercancel', state.onCancel);
  t.addEventListener('pointerleave', state.onLeave);
  t.addEventListener('wheel', state.onWheel, { passive: false });
  t.style.setProperty('-webkit-tap-highlight-color', 'transparent');
  refreshInteraction(state);
}
