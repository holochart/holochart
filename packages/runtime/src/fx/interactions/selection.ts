import { framedSelection } from '../coordinate-frame.ts';
import type { InteractionState } from './state.ts';
import type { Drag } from './types.ts';
import type { SelectionQuery, SubplotInfo } from '../../contracts.ts';
import type { SelectionEventData } from '../../events.ts';
import { selectBoxAxes } from '../geometry.ts';
import { entryFor } from './hover.ts';
import { buildSelectionEvent, emitSelectionEvent } from '../selection-event.ts';
import { lassoRegion } from '../selections.ts';

const unbounded = [-Infinity, Infinity] as const;
const ordered = (a: number, b: number): readonly [number, number] => [
  Math.min(a, b),
  Math.max(a, b),
];

export function selectionQuery(state: InteractionState, drag: Drag): SelectionQuery | null {
  const sp = drag.subplot as SubplotInfo;
  const r = sp.rect;
  const right = r.x + r.width;
  const bottom = r.y + r.height;
  const sx = sp.xaxis.scale;
  const sy = sp.yaxis.scale;
  const clampX = (x: number): number => Math.min(Math.max(x, r.x), right);
  const clampY = (y: number): number => Math.min(Math.max(y, r.y), bottom);
  if (drag.action === 'lasso') {
    if (drag.lasso.length < 6) return null;
    const polygon: [number, number][] = [];
    const screen: [number, number][] | undefined = sp.coordinateFrame ? [] : undefined;
    for (let i = 0; i + 1 < drag.lasso.length; i += 2) {
      const x = clampX(drag.lasso[i]!),
        y = clampY(drag.lasso[i + 1]!);
      polygon.push([sx.p2l(x - r.x), sy.p2l(bottom - y)]);
      screen?.push([x, y]);
    }
    state.host.layer.showLasso(drag.lasso);
    const query = lassoRegion(polygon);
    return screen ? framedSelection(query, sp.coordinateFrame, lassoRegion(screen)) : query;
  }
  const axes = selectBoxAxes(state.settings.selectdirection, drag.x - drag.x0, drag.y - drag.y0);
  const px0 = axes.x ? clampX(Math.min(drag.x0, drag.x)) : r.x;
  const px1 = axes.x ? clampX(Math.max(drag.x0, drag.x)) : right;
  const py0 = axes.y ? clampY(Math.min(drag.y0, drag.y)) : r.y;
  const py1 = axes.y ? clampY(Math.max(drag.y0, drag.y)) : bottom;
  state.host.layer.showBox(px0, py0, px1, py1);
  const query: SelectionQuery = {
    kind: 'rect',
    x: axes.x ? ordered(sx.p2l(px0 - r.x), sx.p2l(px1 - r.x)) : unbounded,
    y: axes.y ? ordered(sy.p2l(bottom - py1), sy.p2l(bottom - py0)) : unbounded,
  };
  if (!sp.coordinateFrame) return query;
  return framedSelection(query, sp.coordinateFrame, {
    kind: 'rect',
    x: axes.x ? [px0, px1] : unbounded,
    y: axes.y ? [py0, py1] : unbounded,
  });
}

/** Selected indices per trace of the subplot (every trace with `selectPoints`). */
export function computeSelection(
  state: InteractionState,
  sp: SubplotInfo,
  query: SelectionQuery,
): Map<number, number[]> {
  const out = new Map<number, number[]>();
  for (const entry of state.host.entries(sp)) {
    if (!entry.module.selectPoints) continue;
    out.set(entry.index, entry.module.selectPoints(entry.calc, entry.trace, query, entry.ctx));
  }
  return out;
}

export function previewSelection(state: InteractionState, drag: Drag, query: SelectionQuery): void {
  const { events } = state.host;
  const detail = selectionShape(drag, query);
  if (events.has('selecting'))
    events.emit('selecting', {
      ...buildSelectionEvent(computeSelection(state, drag.subplot!, query), (i) =>
        entryFor(state, i),
      ),
      ...detail,
    });
  events.emit('selectionpreview', detail);
}

export function emitSelection(
  state: InteractionState,
  selection: ReadonlyMap<number, readonly number[]>,
  detail: Omit<SelectionEventData, 'points' | 'bins'>,
  query?: SelectionQuery,
): void {
  emitSelectionEvent(
    state.host.events,
    selection,
    (index) => entryFor(state, index),
    detail,
    query,
  );
}

export function selectionShape(
  drag: Drag,
  query: SelectionQuery,
): { range?: Record<string, [unknown, unknown]>; lassoPoints?: Record<string, unknown[]> } {
  const { xaxis: xa, yaxis: ya } = drag.subplot!;
  // A select area's px (polar): no axes to report (Plotly's are internal mock axes).
  if (!xa.id) return {};
  if (query.kind === 'lasso' && query.polygon) {
    return {
      lassoPoints: {
        [xa.id]: query.polygon.map((p) => xa.scale.l2r(p[0])),
        [ya.id]: query.polygon.map((p) => ya.scale.l2r(p[1])),
      },
    };
  }
  const range: Record<string, [unknown, unknown]> = {};
  for (const [axis, [lo, hi]] of [
    [xa, query.x],
    [ya, query.y],
  ] as const) {
    if (Number.isFinite(lo)) range[axis.id] = [axis.scale.l2r(lo), axis.scale.l2r(hi)];
  }
  return { range };
}
