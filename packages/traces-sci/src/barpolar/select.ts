/** Box and lasso selection of bars by the midpoint of the outer edge. */
import type { FullTrace } from '@mk7s/holochart-core';
import {
  coordinateSelectionContains,
  selectionContains,
  type SelectionQuery,
} from '@mk7s/holochart-runtime';
import type { PolarCalc } from '../polar/cross-trace.ts';
import { barPixels } from './geometry.ts';

export function barpolarSelectPoints(
  calc: PolarCalc,
  _trace: FullTrace,
  query: SelectionQuery,
): number[] {
  const sp = calc.subplot;
  const px = sp ? barPixels(calc, sp) : undefined;
  if (!sp || !px) return [];
  const out: number[] = [];
  const coordinates = { r: 0, theta: 0 };
  const output: [number, number] = [0, 0];
  for (let i = 0; i < px.rp0.length; i++) {
    if (px.visible[i] !== 1) continue;
    const mid = (px.g0[i]! + px.g1[i]!) / 2;
    const r = px.rp1[i]!;
    coordinates.r = sp.px2r(r);
    coordinates.theta = sp.g2c(mid);
    const selected =
      query.frame && query.pixels
        ? coordinateSelectionContains(query, coordinates, output)
        : selectionContains(query, sp.cx + r * Math.cos(mid), sp.cy - r * Math.sin(mid));
    if (selected) out.push(i);
  }
  return out;
}
