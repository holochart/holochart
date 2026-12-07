import type { InteractionState } from './state.ts';
import type { Hovermode } from '../settings.ts';
import {
  type Found,
  anchorOf,
  pointColor,
  buildPoint,
  type LabelSpec,
  labelText,
  labelStyle,
  axisLabel,
  type HoverEntry,
} from '../hover.ts';
import { type SpikePoint, selectSpikePoint, type SpikeFrame, spikeGeometry } from '../spikes.ts';
import type { AxisInfo } from '../../contracts.ts';
import type { ChartPoint } from '../../events.ts';
import { request } from './lifecycle.ts';

export function hovermode(state: InteractionState): Exclude<Hovermode, false> | undefined {
  const m = state.settings.hovermode;
  return m === false ? undefined : m;
}

export function hoverAt(state: InteractionState, x: number, y: number, force: boolean): void {
  const mode = hovermode(state);
  const host = state.host;
  if (!mode) {
    if (state.finder.count > 0) clearHover(state, state.lastEvent);
    return;
  }
  const s = state.settings;
  const changed = state.finder.find(
    host.subplots(),
    state.entriesFor,
    x,
    y,
    mode,
    s.hoverdistance,
    host.domainEntries?.(),
  );
  state.programmatic = false;
  state.programmaticTarget = undefined;
  // Spikes may follow the pointer (`spikesnap: 'cursor'`) while the hovered points stay.
  if (state.spikesOn) drawSpikes(state, mode, x, y, true);
  if (!changed && !force) return;
  afterFind(state, changed, mode, state.lastEvent, x, y);
}

/**
 * Draw the spike lines for the current hover result (Plotly's spike pass in `_hover`): the
 * hovered points first; when nothing is hovered and `search` is set, the closest point within
 * `spikedistance` on axes whose `spikesnap` is not `hovered data`.
 */
export function drawSpikes(
  state: InteractionState,
  mode: Exclude<Hovermode, false>,
  x: number,
  y: number,
  search: boolean,
): void {
  const host = state.host;
  const fullLayout = host.fullLayout();
  const maxDistance = state.settings.spikedistance;
  if (!fullLayout || maxDistance === 0) {
    host.layer.hideSpikes();
    return;
  }
  const finder = state.finder;
  let found = finder.found;
  let count = finder.count;
  let preferFirst = false;
  if (count > 0) {
    const first = found[0] as Found;
    // Plotly: in x / y modes a bar-like winner keeps the spikes.
    preferFirst = mode !== 'closest' && first.entry.module.categories.includes('bar-like');
  } else if (search) {
    const spikeFinder = state.spikeFinder;
    spikeFinder.reset();
    spikeFinder.find(
      host.subplots(),
      (sp) =>
        (sp.xaxis.full as { spikesnap?: unknown }).spikesnap === 'hovered data' &&
        (sp.yaxis.full as { spikesnap?: unknown }).spikesnap === 'hovered data'
          ? []
          : state.entriesFor(sp),
      x,
      y,
      'closest',
      maxDistance < 0 ? Infinity : maxDistance,
    );
    found = spikeFinder.found;
    count = spikeFinder.count;
  }
  const pick = (letter: 'x' | 'y'): SpikePoint | undefined => {
    const f = selectSpikePoint(found, count, letter, maxDistance, x, y, preferFirst);
    if (!f) return undefined;
    if (finder.count === 0) {
      // Found by the spike search: only axes that spike data they don't hover.
      const axis = letter === 'x' ? f.entry.subplot?.xaxis : f.entry.subplot?.yaxis;
      if ((axis?.full as { spikesnap?: unknown } | undefined)?.spikesnap === 'hovered data') {
        return undefined;
      }
    }
    const a = anchorOf(f.entry, f.point);
    return {
      entry: f.entry,
      point: f.point,
      x: a.x,
      y: a.y,
      color: pointColor(f.entry, f.point, fullLayout),
    };
  };
  const v = pick('x');
  const h = pick('y');
  if (!v && !h) {
    host.layer.hideSpikes();
    return;
  }
  const size = host.size();
  const frame: SpikeFrame = {
    fullLayout,
    axes: host.axes?.() ?? subplotAxes(state),
    subplots: host.subplots(),
    plotArea: host.plotArea?.() ?? { x: 0, y: 0, width: size.width, height: size.height },
  };
  host.layer.showSpikes(spikeGeometry(frame, { v, h }, { x, y }));
}

export function subplotAxes(state: InteractionState): Map<string, AxisInfo> {
  const out = new Map<string, AxisInfo>();
  for (const sp of state.host.subplots()) {
    out.set(sp.xaxis.id, sp.xaxis);
    out.set(sp.yaxis.id, sp.yaxis);
  }
  return out;
}

/** Emit hover / unhover for a new result and draw its labels. */
export function afterFind(
  state: InteractionState,
  changed: boolean,
  mode: Exclude<Hovermode, false>,
  event: Event | undefined,
  x: number,
  y: number,
): void {
  const finder = state.finder;
  const host = state.host;
  host.layer.projector = finder.subplot?.viewport.projector;
  if (finder.count === 0) {
    host.layer.hideLabels();
    if (changed) host.events.emit('unhover', { points: [], ...(event ? { event } : {}) });
    return;
  }
  const points: ChartPoint[] = [];
  for (let i = 0; i < finder.count; i++) {
    const f = finder.found[i] as Found;
    points.push(buildPoint(f.entry, f.point, true));
  }
  drawLabels(state, points, mode, x, y);
  if (!changed) return;
  const sp = finder.subplot;
  const r = sp?.rect;
  const xvals = sp && r ? [sp.xaxis.scale.p2d(x - r.x)] : [];
  const yvals = sp && r ? [sp.yaxis.scale.p2d(r.y + r.height - y)] : [];
  host.events.emit('hover', { points, ...(event ? { event } : {}), xvals, yvals });
}

export function drawLabels(
  state: InteractionState,
  points: readonly ChartPoint[],
  mode: Exclude<Hovermode, false>,
  x: number,
  y: number,
): void {
  const host = state.host;
  const finder = state.finder;
  const fullLayout = host.fullLayout();
  if (!fullLayout) return;
  const size = host.size();
  const custom = host.renderHover?.(points);
  const first = finder.found[0] as Found;
  if (custom) {
    const a = anchorOf(first.entry, first.point);
    host.layer.showCustom(custom, a.x, a.y, size.width);
    return;
  }
  const unified =
    (mode === 'x unified' || mode === 'y unified') && first.entry.subplot !== undefined;
  const showName = host.traceCount() > 1;
  const specs: LabelSpec[] = [];
  for (let i = 0; i < finder.count; i++) {
    const f = finder.found[i] as Found;
    const color = pointColor(f.entry, f.point, fullLayout);
    const m = f.entry.subplot ? mode : 'closest';
    const { text, extra } = labelText(f.entry, f.point, m, showName, fullLayout);
    const a = anchorOf(f.entry, f.point);
    specs.push({
      text,
      extra,
      color,
      style: labelStyle(f.entry, f.point.pointIndex, color, fullLayout, unified && m !== 'closest'),
      ax: a.x,
      ay: a.y,
      traceIndex: f.entry.index,
    });
  }
  const winner = closestFound(state);
  const sp = winner.entry.subplot;
  if (!sp) {
    // A domain trace (pie): one label at the slice, no common axis label.
    host.layer.showLabels(specs, {
      width: size.width,
      height: size.height,
      plot: winner.entry.rect,
    });
    return;
  }
  const letter = mode.startsWith('y') ? 'y' : 'x';
  const axis = letter === 'x' ? sp.xaxis : sp.yaxis;
  const value = letter === 'x' ? points[winner.k]?.x : points[winner.k]?.y;
  if (unified) {
    specs.sort((a, b) => a.traceIndex - b.traceIndex);
    host.layer.showUnified(specs, {
      width: size.width,
      height: size.height,
      plot: sp.rect,
      title: axisLabel(axis, value),
      titleStyle: labelStyle(winner.entry, winner.point.pointIndex, '#fff', fullLayout, true),
      x,
      y,
    });
    return;
  }
  const a = anchorOf(winner.entry, winner.point);
  host.layer.showLabels(specs, {
    width: size.width,
    height: size.height,
    plot: sp.rect,
    ...(mode === 'closest'
      ? {}
      : {
          common: { axis: letter, text: axisLabel(axis, value), at: letter === 'x' ? a.x : a.y },
        }),
  });
}

/** The closest of the found points (smallest distance; later traces win ties). */
export function closestFound(state: InteractionState): Found & { k: number } {
  const finder = state.finder;
  let k = 0;
  for (let i = 1; i < finder.count; i++) {
    if ((finder.found[i] as Found).point.distance <= (finder.found[k] as Found).point.distance)
      k = i;
  }
  const f = finder.found[k] as Found;
  return { entry: f.entry, point: f.point, k };
}

export function clearHover(state: InteractionState, event: Event | undefined): void {
  const had = state.finder.count > 0;
  state.finder.reset();
  state.host.layer.hideLabels();
  state.host.layer.hideSpikes();
  if (had) state.host.events.emit('unhover', { points: [], ...(event ? { event } : {}) });
}

/**
 * Programmatic hover (plan E6.1 `Fx.hover`): points by trace and index, or a position in data
 * units on a subplot (default `xy`), resolved with the current `hovermode`.
 */
export function hoverInteraction(
  state: InteractionState,
  target:
    | readonly { readonly curveNumber: number; readonly pointNumber: number }[]
    | { readonly xval?: unknown; readonly yval?: unknown; readonly subplot?: string },
): void {
  const host = state.host;
  const mode = hovermode(state) ?? 'closest';
  state.programmaticTarget = target;
  if (!Array.isArray(target)) {
    const t = target as { xval?: unknown; yval?: unknown; subplot?: string };
    const all = host.subplots();
    const sp = all.find((p) => p.id === (t.subplot ?? 'xy')) ?? all[0];
    if (!sp) return;
    const r = sp.rect;
    const x = t.xval === undefined ? r.x + r.width / 2 : r.x + sp.xaxis.scale.d2p(t.xval);
    const y =
      t.yval === undefined ? r.y + r.height / 2 : r.y + r.height - sp.yaxis.scale.d2p(t.yval);
    const changed = state.finder.find(host.subplots(), state.entriesFor, x, y, mode, Infinity);
    state.programmatic = true;
    afterFind(state, changed, mode, undefined, x, y);
    if (state.spikesOn) drawSpikes(state, mode, x, y, false);
    return;
  }
  const found: Found[] = [];
  for (const { curveNumber, pointNumber } of target as readonly {
    curveNumber: number;
    pointNumber: number;
  }[]) {
    const entry = entryFor(state, curveNumber);
    if (!entry) continue;
    const point = pointOf(state, entry, pointNumber);
    // A point that no longer exists (data changed since the hover) is skipped.
    if (!Number.isFinite(point.px) || !Number.isFinite(point.py)) continue;
    found.push({ entry, point });
  }
  const changed = state.finder.set(found);
  state.programmatic = true;
  const first = found[0];
  const a = first ? anchorOf(first.entry, first.point) : { x: 0, y: 0 };
  afterFind(state, changed, mode, undefined, a.x, a.y);
  if (state.spikesOn) drawSpikes(state, mode, a.x, a.y, false);
}

/** Hide hover labels and emit `unhover` if something was hovered. */
export function unhoverInteraction(state: InteractionState): void {
  state.programmatic = false;
  state.programmaticTarget = undefined;
  clearHover(state, undefined);
}

/**
 * Hover again at the pointer's latest position on the next frame, labels redrawn (M6: a hover
 * source answered asynchronously, a 3D scene's GPU pick, or its camera moved). Nothing while
 * the pointer is away, during a gesture or while the app's hover (`hover`) is shown.
 */
export function rehoverInteraction(state: InteractionState): void {
  if (state.pointerInside && !state.drag && !state.programmatic) {
    state.hoverForce = true;
    request(state, 'hover');
  }
}

/**
 * {@link hover} for points the caller already resolved (keyboard navigation, E6.5, `keyboard.ts`),
 * so domain traces' points (pie slices) get their labels where the trace put them.
 */
export function hoverFoundInteraction(state: InteractionState, found: readonly Found[]): void {
  const mode = hovermode(state) ?? 'closest';
  state.programmaticTarget = found.map((f) => ({
    curveNumber: f.entry.index,
    pointNumber: f.point.pointIndex,
  }));
  const changed = state.finder.set(found);
  state.programmatic = true;
  const first = found[0];
  const a = first ? anchorOf(first.entry, first.point) : { x: 0, y: 0 };
  afterFind(state, changed, mode, undefined, a.x, a.y);
  if (state.spikesOn) drawSpikes(state, mode, a.x, a.y, false);
}

export function entryFor(state: InteractionState, index: number): HoverEntry | undefined {
  for (const sp of state.host.subplots()) {
    for (const e of state.host.entries(sp)) if (e.index === index) return e;
  }
  for (const e of state.host.domainEntries?.().entries ?? []) if (e.index === index) return e;
  return undefined;
}

/** The hover point of data index `i`: asked from the trace at its position, else synthesized. */
export function pointOf(state: InteractionState, entry: HoverEntry, i: number): Found['point'] {
  const x = (entry.trace['x'] as ArrayLike<unknown> | undefined)?.[i];
  const y = (entry.trace['y'] as ArrayLike<unknown> | undefined)?.[i];
  const sx = entry.ctx.xaxis?.scale;
  const sy = entry.ctx.yaxis?.scale;
  const px = sx ? sx.d2p(x) : 0;
  const py = sy ? sy.d2p(y) : 0;
  const pts = entry.module.hoverPoints?.(
    entry.calc,
    entry.trace,
    { px, py, xl: sx?.d2l(x) ?? 0, yl: sy?.d2l(y) ?? 0, mode: 'closest', distance: 1 },
    entry.ctx,
  );
  const hit = pts?.find((p) => p.pointIndex === i);
  return hit ?? { pointIndex: i, distance: 0, px, py, x, y };
}
