import { framedSelection } from '../coordinate-frame.ts';
import type { InteractionState } from './state.ts';
import type { Drag } from './types.ts';
import type { SelectionQuery, SubplotInfo } from '../../contracts.ts';
import type { SelectionEventData } from '../../events.ts';
import { selectBoxAxes } from '../geometry.ts';
import { entryFor } from './hover.ts';
import { buildSelectionEvent, emitSelectionEvent } from '../selection-event.ts';
import { lassoRegion } from '../selections.ts';

export function selectionQuery(state: InteractionState, drag: Drag): SelectionQuery | null {
  const sp = drag.subplot as SubplotInfo;
  const r = sp.rect;
  const bottom = r.y + r.height;
  const sx = sp.xaxis.scale;
  const sy = sp.yaxis.scale;
  const clampX = (x: number): number => Math.min(Math.max(x, r.x), r.x + r.width);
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
  const px1 = axes.x ? clampX(Math.max(drag.x0, drag.x)) : r.x + r.width;
  const py0 = axes.y ? clampY(Math.min(drag.y0, drag.y)) : r.y;
  const py1 = axes.y ? clampY(Math.max(drag.y0, drag.y)) : bottom;
  state.host.layer.showBox(px0, py0, px1, py1);
  const xa = sx.p2l(px0 - r.x);
  const xb = sx.p2l(px1 - r.x);
  const ya = sy.p2l(bottom - py1);
  const yb = sy.p2l(bottom - py0);
  const query: SelectionQuery = {
    kind: 'rect',
    x: axes.x ? [Math.min(xa, xb), Math.max(xa, xb)] : [-Infinity, Infinity],
    y: axes.y ? [Math.min(ya, yb), Math.max(ya, yb)] : [-Infinity, Infinity],
  };
  if (!sp.coordinateFrame) return query;
  return framedSelection(query, sp.coordinateFrame, {
    kind: 'rect',
    x: axes.x ? [px0, px1] : [-Infinity, Infinity],
    y: axes.y ? [py0, py1] : [-Infinity, Infinity],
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

export function emitSelection(
  state: InteractionState,
  type: 'selected' | 'selecting',
  selection: ReadonlyMap<number, readonly number[]>,
  detail: Omit<SelectionEventData, 'points' | 'bins'>,
  query?: SelectionQuery,
): void {
  const { events } = state.host;
  const resolve = (index: number) => entryFor(state, index);
  if (type === 'selecting')
    events.emit(type, { ...buildSelectionEvent(selection, resolve), ...detail });
  else emitSelectionEvent(events, selection, resolve, detail, query);
}

export function selectionShape(
  drag: Drag,
  query: SelectionQuery,
): { range?: Record<string, [unknown, unknown]>; lassoPoints?: Record<string, unknown[]> } {
  const sp = drag.subplot as SubplotInfo;
  const xa = sp.xaxis;
  const ya = sp.yaxis;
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
  const r: Record<string, [unknown, unknown]> = {};
  if (Number.isFinite(query.x[0])) r[xa.id] = [xa.scale.l2r(query.x[0]), xa.scale.l2r(query.x[1])];
  if (Number.isFinite(query.y[0])) r[ya.id] = [ya.scale.l2r(query.y[0]), ya.scale.l2r(query.y[1])];
  return { range: r };
}
