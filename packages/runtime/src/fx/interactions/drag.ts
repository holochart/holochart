import type { InteractionState } from './state.ts';
import { pinchFrame } from './wheel-pinch.ts';
import { zoomBox, type DragZone, limitRange, panBy, type LinearRange } from '../geometry.ts';
import type { AxisInfo, SubplotInfo, DrawGesture } from '../../contracts.ts';
import { selectionQuery, computeSelection, selectionPoints, selectionShape } from './selection.ts';
import type { AttributeUpdate } from '../../plan.ts';
import type { Drag } from './types.ts';

export function dragFrame(state: InteractionState): void {
  if (state.pinch) {
    pinchFrame(state);
    return;
  }
  const drag = state.drag;
  if (!drag || !drag.moved || !drag.subplot) return;
  const sp = drag.subplot;
  const host = state.host;
  switch (drag.action) {
    case 'zoom': {
      const box = zoomBox(
        sp.rect,
        drag.x0,
        drag.y0,
        drag.x,
        drag.y,
        host.isFixed(sp.xaxis),
        host.isFixed(sp.yaxis),
      );
      if (box) host.layer.showBox(box.x0, box.y0, box.x1, box.y1);
      else host.layer.hideOverlay();
      return;
    }
    case 'pan':
    case 'axis-pan': {
      const ranges = drag.last;
      ranges.clear();
      const zone = drag.zone as DragZone;
      const doX = drag.action === 'pan' ? !host.isFixed(sp.xaxis) : zone.startsWith('x');
      const doY = drag.action === 'pan' ? !host.isFixed(sp.yaxis) : zone.startsWith('y');
      const panAxis = (axis: AxisInfo, dp: number): void => {
        const start = drag.starts.get(axis.id) ?? range(axis);
        const [lo, hi] = host.limits(axis);
        ranges.set(axis.id, limitRange(panBy(start, dp / pxPerUnit(axis, start)), lo, hi, true));
      };
      // A plot-area pan moves every axis drawn over the subplot (its overlays too); an axis
      // strip pans that axis.
      if (doX) {
        const dx = -(drag.x - drag.x0);
        if (drag.action === 'pan') for (const a of family(state, sp.xaxis)) panAxis(a, dx);
        else panAxis(sp.xaxis, dx);
      }
      if (doY) {
        const dy = drag.y - drag.y0;
        if (drag.action === 'pan') for (const a of family(state, sp.yaxis)) panAxis(a, dy);
        else panAxis(sp.yaxis, dy);
      }
      preview(state, ranges);
      return;
    }
    case 'axis-end': {
      const zone = drag.zone as DragZone;
      const isX = zone.startsWith('x');
      const axis = isX ? sp.xaxis : sp.yaxis;
      const r0 = isX ? drag.rx : drag.ry;
      const len = axis.scale.length;
      const r = sp.rect;
      // Pointer position along the axis, px from range[0]'s end.
      const p0 = isX ? drag.x0 - r.x : r.y + r.height - drag.y0;
      const p1 = isX ? drag.x - r.x : r.y + r.height - drag.y;
      const lStart = r0[0] + (p0 / len) * (r0[1] - r0[0]);
      let next: LinearRange;
      if (zone.endsWith('end')) {
        // Keep range[0]; the grabbed value follows the pointer.
        const p = Math.max(p1, 5);
        next = [r0[0], r0[0] + ((lStart - r0[0]) * len) / p];
      } else {
        const p = Math.max(len - p1, 5);
        next = [r0[1] - ((r0[1] - lStart) * len) / p, r0[1]];
      }
      const [lo, hi] = host.limits(axis);
      drag.last.clear();
      drag.last.set(axis.id, limitRange(next, lo, hi, false));
      preview(state, drag.last);
      return;
    }
    case 'draw':
      drawGesture(state, drag, 'move');
      return;
    case 'select':
    case 'lasso': {
      const query = selectionQuery(state, drag);
      if (!query) return;
      const selection = computeSelection(state, sp, query);
      host.events.emit('selecting', {
        points: selectionPoints(state, selection),
        ...selectionShape(state, drag, query),
      });
      return;
    }
    default:
  }
}

/**
 * `axis` and the axes of the same letter drawn over the same area through `overlaying` (a
 * secondary y axis and the axis it overlays), without fixed ones: plot-area gestures move them
 * together, like Plotly's overlaid subplots.
 */
export function family(state: InteractionState, axis: AxisInfo): AxisInfo[] {
  const base = (a: AxisInfo): string => {
    const o = (a.full as { overlaying?: unknown }).overlaying;
    return typeof o === 'string' && o !== '' && o !== 'free' ? o : a.id;
  };
  const root = base(axis);
  const out: AxisInfo[] = [];
  const seen = new Set<string>();
  const add = (a: AxisInfo): void => {
    if (seen.has(a.id)) return;
    seen.add(a.id);
    if (!state.host.isFixed(a)) out.push(a);
  };
  add(axis);
  for (const sp of state.host.subplots()) {
    const a = axis.letter === 'x' ? sp.xaxis : sp.yaxis;
    if (base(a) === root) add(a);
  }
  return out;
}

/** Current ranges of a subplot's axes and their overlays (a gesture's starting point). */
export function startRanges(state: InteractionState, sp: SubplotInfo): Map<string, LinearRange> {
  const out = new Map<string, LinearRange>();
  for (const a of [...family(state, sp.xaxis), ...family(state, sp.yaxis), sp.xaxis, sp.yaxis]) {
    if (!out.has(a.id)) out.set(a.id, range(a));
  }
  return out;
}

export function preview(state: InteractionState, ranges: ReadonlyMap<string, LinearRange>): void {
  if (ranges.size === 0) return;
  state.host.preview(ranges);
  state.host.events.emit('relayouting', rangeUpdate(state, ranges));
}

/** `relayout`-style edits for ranges: `{ 'xaxis.range[0]': …, 'xaxis.range[1]': … }`. */
export function rangeUpdate(
  state: InteractionState,
  ranges: ReadonlyMap<string, LinearRange>,
): AttributeUpdate {
  const out: Record<string, unknown> = {};
  for (const [id, r] of ranges) {
    const axis = axisOf(state, id);
    if (!axis) continue;
    out[`${axis.name}.range[0]`] = axis.scale.l2r(r[0]);
    out[`${axis.name}.range[1]`] = axis.scale.l2r(r[1]);
  }
  return out;
}

export function axisOf(state: InteractionState, id: string): AxisInfo | undefined {
  for (const sp of state.host.subplots()) {
    if (sp.xaxis.id === id) return sp.xaxis;
    if (sp.yaxis.id === id) return sp.yaxis;
  }
  return undefined;
}

export function finishDrag(state: InteractionState, drag: Drag, e: PointerEvent): void {
  const host = state.host;
  const sp = drag.subplot;
  if (!sp) return;
  switch (drag.action) {
    case 'zoom': {
      const box = zoomBox(
        sp.rect,
        drag.x0,
        drag.y0,
        drag.x,
        drag.y,
        host.isFixed(sp.xaxis),
        host.isFixed(sp.yaxis),
      );
      if (!box) return;
      const r = sp.rect;
      const ranges = new Map<string, LinearRange>();
      const bottom = r.y + r.height;
      // Every axis drawn over the subplot zooms to the same box (overlays too, as in Plotly).
      if (box.x) {
        for (const axis of family(state, sp.xaxis)) {
          const [lo, hi] = host.limits(axis);
          const s = axis.scale;
          ranges.set(
            axis.id,
            limitRange([s.p2l(box.x0 - r.x), s.p2l(box.x1 - r.x)], lo, hi, false),
          );
        }
      }
      if (box.y) {
        for (const axis of family(state, sp.yaxis)) {
          const [lo, hi] = host.limits(axis);
          const s = axis.scale;
          ranges.set(
            axis.id,
            limitRange([s.p2l(bottom - box.y1), s.p2l(bottom - box.y0)], lo, hi, false),
          );
        }
      }
      host.commit(ranges);
      return;
    }
    case 'pan':
    case 'axis-pan':
    case 'axis-end':
      // The last frame's ranges may be older than the final pointer position (`#drag` is still
      // this gesture here).
      dragFrame(state);
      if (drag.last.size > 0) host.commit(new Map(drag.last));
      return;
    case 'draw':
      drawGesture(state, drag, 'end');
      return;
    case 'select':
    case 'lasso': {
      const query = selectionQuery(state, drag);
      if (!query) return;
      const selection = computeSelection(state, sp, query);
      if (drag.shift) {
        for (const [index, list] of selection) {
          const prev = host.selection(index);
          if (prev && prev.length > 0) {
            selection.set(
              index,
              [...new Set([...prev, ...list])].sort((a, b) => a - b),
            );
          }
        }
      }
      host.select(selection);
      const selections = host.commitSelection?.(sp, query, drag.shift);
      host.events.emit('selected', {
        points: selectionPoints(state, selection),
        ...selectionShape(state, drag, query),
        ...(selections ? { selections } : {}),
        event: e,
      });
      return;
    }
    default:
  }
}

/**
 * Offer the draw gesture (E5.5) to component views: positions clamped to the plot area; the
 * start and current position for line / circle / rect, every vertex for the freeform modes.
 */
export function drawGesture(
  state: InteractionState,
  drag: Drag,
  phase: DrawGesture['phase'],
): void {
  const sp = drag.subplot;
  const mode = drag.draw;
  if (!sp || !mode || !state.host.drawShape) return;
  const r = sp.rect;
  const cx = (x: number): number => Math.min(Math.max(x, r.x), r.x + r.width);
  const cy = (y: number): number => Math.min(Math.max(y, r.y), r.y + r.height);
  const freeform = mode === 'drawopenpath' || mode === 'drawclosedpath';
  const raw = freeform ? drag.lasso : [drag.x0, drag.y0, drag.x, drag.y];
  const points: number[] = [];
  for (let i = 0; i + 1 < raw.length; i += 2) {
    points.push(cx(raw[i] as number), cy(raw[i + 1] as number));
  }
  if (freeform && phase !== 'cancel') {
    // The released position closes the stroke.
    const n = points.length;
    const x = cx(drag.x);
    const y = cy(drag.y);
    if (points[n - 2] !== x || points[n - 1] !== y) points.push(x, y);
  }
  state.host.drawShape({ mode, subplot: sp, points, phase });
}

export function range(axis: AxisInfo): LinearRange {
  const r = axis.scale.range;
  return [r[0], r[1]];
}

/** px per linear unit along an axis for a range. */
export function pxPerUnit(axis: AxisInfo, r: readonly [number, number]): number {
  const span = r[1] - r[0];
  return span === 0 ? 1 : axis.scale.length / span;
}
