/**
 * `horizon` hover (backlog V3-C2): the row under the pointer and its nearest column, reported as a
 * grid cell with the value as given (not folded).
 */
import type { FullTrace } from '@mk7s/holochart-core';
import type { HoverContext, HoverPoint, HoverQuery } from '@mk7s/holochart-runtime';
import type { HorizonCalc } from './calc.ts';

export function horizonHoverPoints(
  calc: HorizonCalc,
  trace: FullTrace,
  query: HoverQuery,
  ctx: HoverContext,
): HoverPoint[] {
  let r = -1;
  for (let i = 0; i < calc.rows.length; i++) {
    if (Math.abs(calc.rows[i]!.y - query.yl) <= calc.spacing / 2) {
      if (r < 0 || Math.abs(calc.rows[i]!.y - query.yl) < Math.abs(calc.rows[r]!.y - query.yl))
        r = i;
    }
  }
  if (r < 0) return [];
  let c = -1;
  for (let j = 0; j < calc.x.length; j++) {
    const v = calc.x[j]!;
    if (!Number.isFinite(v)) continue;
    if (c < 0 || Math.abs(v - query.xl) < Math.abs(calc.x[c]! - query.xl)) c = j;
  }
  if (c < 0) return [];
  const t = ctx.transform;
  const px = calc.x[c]! * t.scaleX + t.offsetX;
  const distance = Math.abs(px - query.px);
  if (distance > query.distance) return [];
  const row = calc.rows[r]!;
  const value = row.values[c]! + calc.origin;
  if (!Number.isFinite(value)) return [];
  const positive = row.values[c]! >= 0;
  const color = (trace[positive ? 'positive' : 'negative'] as { color?: string } | undefined)
    ?.color;
  const xs = trace['x'] as ArrayLike<unknown> | undefined;
  return [
    {
      pointIndex: r * calc.x.length + c,
      cell: [r, c],
      distance,
      px,
      py: row.y * t.scaleY + t.offsetY,
      x: xs ? xs[c] : c,
      y: row.label,
      text: String(value),
      color,
      fields: { z: value },
    },
  ];
}
