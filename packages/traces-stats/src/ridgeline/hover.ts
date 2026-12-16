/**
 * `ridgeline` hover and selection (backlog V3-C2), on the CPU from the calc. Hover finds the
 * frontmost row whose filled curve is under the pointer (else the row just below it) and reports
 * the density there; selection picks the samples inside the box or lasso, at their row baseline.
 */
import type { FullTrace } from '@mk7s/holochart-core';
import { pointInPolygon } from '@mk7s/holochart-render';
import {
  formatAxisValue,
  type HoverContext,
  type HoverPoint,
  type HoverQuery,
  type SelectionQuery,
} from '@mk7s/holochart-runtime';
import type { RidgelineCalc, RidgelineRow } from './calc.ts';

/** Curve height of `row` at linear x (0 outside the curve). */
export function heightAt(row: RidgelineRow, x: number): number {
  const t = row.t;
  const m = t.length;
  if (m === 0 || x < t[0]! || x > t[m - 1]!) return 0;
  const f = ((x - t[0]!) / (t[m - 1]! - t[0]! || 1)) * (m - 1);
  const k = Math.min(m - 2, Math.max(0, Math.floor(f)));
  if (m === 1) return row.height[0]!;
  const w = f - k;
  return row.height[k]! * (1 - w) + row.height[k + 1]! * w;
}

/** The row under linear (x, y): the frontmost curve containing it, else the row just below. */
export function rowAt(calc: RidgelineCalc, x: number, y: number): number {
  // Rows are bottom first, and bottom rows are drawn in front.
  for (let r = 0; r < calc.rows.length; r++) {
    const row = calc.rows[r]!;
    if (y >= row.y && y <= row.y + heightAt(row, x)) return r;
  }
  let best = -1;
  for (let r = 0; r < calc.rows.length; r++) {
    const row = calc.rows[r]!;
    if (row.y <= y && y - row.y < calc.spacing) best = r;
  }
  return best;
}

/** Index in `row.samples` of the sample nearest to x. */
function nearestSample(row: RidgelineRow, x: number): number {
  const s = row.samples;
  let lo = 0;
  let hi = s.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (s[mid]! < x) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && Math.abs(s[lo - 1]! - x) <= Math.abs(s[lo]! - x)) lo--;
  return lo;
}

export function ridgelineHoverPoints(
  calc: RidgelineCalc,
  trace: FullTrace,
  query: HoverQuery,
  ctx: HoverContext,
): HoverPoint[] {
  const r = rowAt(calc, query.xl, query.yl);
  if (r < 0) return [];
  const row = calc.rows[r]!;
  if (query.xl < row.t[0]! || query.xl > row.t[row.t.length - 1]!) return [];
  const t = ctx.transform;
  const top = row.y + heightAt(row, query.xl);
  const py = top * t.scaleY + t.offsetY;
  const px = query.px;
  const k = nearestSample(row, query.xl);
  const density = densityAt(row, query.xl);
  const fx = (l: number): string => (ctx.xaxis ? formatAxisValue(ctx.xaxis, l) : String(l));
  const xData = ctx.xaxis ? ctx.xaxis.scale.l2d(query.xl) : query.xl;
  return [
    {
      pointIndex: row.indices[k]!,
      distance: 0,
      px,
      py,
      x: xData,
      y: row.label,
      color: typeof trace['fillcolor'] === 'string' ? trace['fillcolor'] : undefined,
      text: `density ${density.toPrecision(3)}`,
      fields: {
        density,
        median: row.median,
        n: row.samples.length,
        bandwidth: row.bandwidth,
      },
      labels: { median: fx(row.median), n: String(row.samples.length) },
    },
  ];
}

function densityAt(row: RidgelineRow, x: number): number {
  const top = row.height.length ? Math.max(...row.height) : 0;
  return top > 0 ? (heightAt(row, x) / top) * row.peak : 0;
}

/** Samples inside the selection, placed at their row baseline. */
export function ridgelineSelectPoints(
  calc: RidgelineCalc,
  _trace: FullTrace,
  query: SelectionQuery,
): number[] {
  const [x0, x1] = [Math.min(...query.x), Math.max(...query.x)];
  const [y0, y1] = [Math.min(...query.y), Math.max(...query.y)];
  const lasso = query.kind === 'lasso' && query.polygon ? query.polygon.flat() : undefined;
  const out: number[] = [];
  for (const row of calc.rows) {
    if (row.y < y0 || row.y > y1) continue;
    for (let k = 0; k < row.samples.length; k++) {
      const x = row.samples[k]!;
      if (x < x0 || x > x1) continue;
      if (lasso && !pointInPolygon(x, row.y, lasso)) continue;
      out.push(row.indices[k]!);
    }
  }
  return out.sort((a, b) => a - b);
}
