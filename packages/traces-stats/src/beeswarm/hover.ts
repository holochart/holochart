/**
 * `beeswarm` hover and selection (backlog V3-C2): against the placed markers (the same placement
 * the view draws), on the CPU. Hover only scans the rows near the pointer and, in each, the
 * markers within one diameter of it along x.
 */
import type { FullTrace } from '@mk7s/holochart-core';
import { pointInPolygon } from '@mk7s/holochart-render';
import type { HoverContext, HoverPoint, HoverQuery, SelectionQuery } from '@mk7s/holochart-runtime';
import type { BeeswarmCalc } from './calc.ts';
import { beeswarmPlacement } from './layout.ts';

function lowerBound(sorted: Float64Array, v: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (sorted[mid]! < v) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function beeswarmHoverPoints(
  calc: BeeswarmCalc,
  trace: FullTrace,
  query: HoverQuery,
  ctx: HoverContext,
): HoverPoint[] {
  const t = ctx.transform;
  const placement = beeswarmPlacement(calc, trace, t);
  const radius = Math.max(placement.diameter / 2, 4);
  const limit = Math.min(query.distance, radius);
  const reachX = Math.abs((limit + radius) / (t.scaleX || 1));
  let best: { r: number; k: number; d: number; px: number; py: number } | undefined;
  calc.rows.forEach((row, r) => {
    const off = placement.offsets[r]!;
    for (let k = lowerBound(row.x, query.xl - reachX); k < row.x.length; k++) {
      const x = row.x[k]!;
      if (x > query.xl + reachX) break;
      const px = x * t.scaleX + t.offsetX;
      const py = row.y * t.scaleY + t.offsetY + off[k]!;
      const d =
        query.mode === 'x'
          ? Math.abs(px - query.px)
          : query.mode === 'y'
            ? Math.abs(py - query.py)
            : Math.hypot(px - query.px, py - query.py);
      if (d <= limit && (!best || d < best.d)) best = { r, k, d, px, py };
    }
  });
  if (!best) return [];
  const row = calc.rows[best.r]!;
  const i = row.indices[best.k]!;
  const xs = trace['x'] as ArrayLike<unknown>;
  const text = trace['text'] as ArrayLike<unknown> | undefined;
  const marker = (trace['marker'] ?? {}) as { color?: string };
  return [
    {
      pointIndex: i,
      distance: best.d,
      px: best.px,
      py: best.py,
      x: xs[i],
      y: row.label,
      text: text?.[i] !== undefined ? String(text[i]) : undefined,
      color: marker.color,
    },
  ];
}

/** Markers inside the box or lasso, at their drawn positions. */
export function beeswarmSelectPoints(
  calc: BeeswarmCalc,
  trace: FullTrace,
  query: SelectionQuery,
  ctx: HoverContext,
): number[] {
  const [x0, x1] = [Math.min(...query.x), Math.max(...query.x)];
  const [y0, y1] = [Math.min(...query.y), Math.max(...query.y)];
  const t = ctx.transform;
  const placement = beeswarmPlacement(calc, trace, t);
  const lasso = query.kind === 'lasso' && query.polygon ? query.polygon.flat() : undefined;
  const out: number[] = [];
  calc.rows.forEach((row, r) => {
    const off = placement.offsets[r]!;
    for (let k = 0; k < row.x.length; k++) {
      const x = row.x[k]!;
      const y = row.y + (t.scaleY ? off[k]! / t.scaleY : 0);
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      if (lasso && !pointInPolygon(x, y, lasso)) continue;
      out.push(row.indices[k]!);
    }
  });
  return out.sort((a, b) => a - b);
}
