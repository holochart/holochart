import type { InteractionState } from './state.ts';
import { local, component, zoneAt } from './lifecycle.ts';
import { type DragZone, zoomAround } from '../geometry.ts';
import { limitRange } from '../ranges.ts';
import type { SubplotInfo, AxisInfo } from '../../contracts.ts';
import { range, family, preview, startRanges } from './drag.ts';
import { clearHover } from './hover.ts';
import { cancelDrag } from './pointer.ts';
import { pinchFactor, pinchRange } from '../gestures.ts';

export function onWheel(state: InteractionState, e: WheelEvent): void {
  local(state, e);
  // Components first (e.g. a scrolling legend), whatever scrollZoom says.
  if (component(state, 'wheel', e)) return;
  const s = state.settings;
  if (!s.scrollZoom || s.dragmode === false) return;
  if (!zoneAt(state, state.px, state.py)) return;
  const hitZone = state.hitZone as DragZone;
  e.preventDefault();
  const sp = state.hitSubplot as SubplotInfo;
  const host = state.host;
  const delta = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 800 : 1);
  // Plotly's wheel step: a notch (≈100 px) zooms by e^(±0.1).
  const factor = Math.exp(Math.min(Math.max(delta, -20), 20) / 200);
  const ranges = (state.wheel ??= new Map());
  const r = sp.rect;
  const zoomAxis = (axis: AxisInfo, p: number): void => {
    if (host.isFixed(axis)) return;
    const current = ranges.get(axis.id) ?? range(axis);
    const anchor = axis.scale.p2l(p);
    const [lo, hi] = host.limits(axis);
    ranges.set(axis.id, limitRange(zoomAround(current, anchor, factor), lo, hi, false));
  };
  if (hitZone === 'plot' || hitZone.startsWith('x')) {
    for (const a of hitZone === 'plot' ? family(state, sp.xaxis) : [sp.xaxis]) {
      zoomAxis(a, state.px - r.x);
    }
  }
  if (hitZone === 'plot' || hitZone.startsWith('y')) {
    for (const a of hitZone === 'plot' ? family(state, sp.yaxis) : [sp.yaxis]) {
      zoomAxis(a, r.y + r.height - state.py);
    }
  }
  clearHover(state, e);
  preview(state, ranges);
  if (state.wheelTimer !== undefined) clearTimeout(state.wheelTimer);
  state.wheelTimer = setTimeout(() => {
    state.wheelTimer = undefined;
    const done = state.wheel;
    state.wheel = null;
    if (done && done.size > 0 && !state.destroyed) host.commit(done);
  }, WHEEL_COMMIT_MS);
}

export function startPinch(state: InteractionState, e: PointerEvent): void {
  const drag = state.drag;
  state.drag = null;
  if (drag) cancelDrag(state, drag, e);
  const [a, b] = [...state.touches.values()] as [
    { x: number; y: number },
    { x: number; y: number },
  ];
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const hit = zoneAt(state, mx, my) ? state.hitSubplot : undefined;
  const mode = state.settings.dragmode;
  // `orbit` / `turntable` are 3D modes: no dragging in 2D.
  const off = mode === false || mode === 'orbit' || mode === 'turntable';
  if (!hit || state.hitZone !== 'plot' || off) return;
  clearHover(state, e);
  state.pinch = {
    subplot: hit,
    d0: Math.hypot(a.x - b.x, a.y - b.y),
    mx0: mx,
    my0: my,
    starts: startRanges(state, hit),
    last: new Map(),
  };
}

/** Pinch zoom and two-finger pan of the pinched subplot's movable axes (and their overlays). */
export function pinchFrame(state: InteractionState): void {
  const pinch = state.pinch;
  if (!pinch || state.touches.size < 2) return;
  const [a, b] = [...state.touches.values()] as [
    { x: number; y: number },
    { x: number; y: number },
  ];
  const host = state.host;
  const r = pinch.subplot.rect;
  const bottom = r.y + r.height;
  const factor = pinchFactor(pinch.d0, Math.hypot(a.x - b.x, a.y - b.y));
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const last = pinch.last;
  last.clear();
  const move = (axis: AxisInfo, p0: number, p1: number): void => {
    const start = pinch.starts.get(axis.id) ?? range(axis);
    const [lo, hi] = host.limits(axis);
    last.set(
      axis.id,
      limitRange(pinchRange(start, axis.scale.length, p0, p1, factor), lo, hi, false),
    );
  };
  for (const x of family(state, pinch.subplot.xaxis)) move(x, pinch.mx0 - r.x, mx - r.x);
  for (const y of family(state, pinch.subplot.yaxis)) move(y, bottom - pinch.my0, bottom - my);
  preview(state, last);
}

export function endPinch(state: InteractionState): void {
  const pinch = state.pinch;
  state.pinch = null;
  if (pinch && pinch.last.size > 0) state.host.commit(new Map(pinch.last));
}

export const WHEEL_COMMIT_MS = 300;
