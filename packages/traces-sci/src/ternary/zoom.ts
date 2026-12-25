/** The math of the ternary drags (CHART-3), pure: ports of plotly.js `zoomMove` and `panMove`. */
import { MINZOOM } from '../polar/drag.ts';
import { COMPONENTS, type Abc, type TernarySubplot } from './subplot.ts';

type Point = readonly [number, number];

/** The triangle a zoom selects between two points (geometric px), if it is large enough. */
export function zoomTriangle(
  sp: TernarySubplot,
  from: Point,
  to: Point,
): { readonly min: Abc; readonly x: number[]; readonly y: number[] } | undefined {
  const f0 = sp.fractions(...from);
  const f1 = sp.fractions(...to);
  const low = {} as Abc;
  for (const k of COMPONENTS) low[k] = Math.max(0, Math.min(1, f0[k], f1[k]));
  const size = 1 - low.a - low.b - low.c;
  if (size * sp.width < MINZOOM) return undefined;
  const corners = [sp.at(low.a + size, low.c), sp.at(low.a, low.c), sp.at(low.a, low.c + size)];
  const min = {} as Abc;
  for (const k of COMPONENTS) min[k] = sp.min[k] + low[k] * sp.span;
  return { min, x: corners.map((p) => p[0]), y: corners.map((p) => p[1]) };
}

/** The minimums after dragging the points by `(dx, dy)` geometric px, none below 0. */
export function panned(sp: TernarySubplot, start: Readonly<Abc>, dx: number, dy: number): Abc {
  const da = (dy / sp.height) * sp.span;
  const dc = (dx / sp.width) * sp.span - da / 2;
  const min: Abc = { a: start.a - da, b: start.b + da + dc, c: start.c - dc };
  // What the lowest is short of 0 comes off the others, so the span stays the same.
  const [low, mid, high] = [...COMPONENTS].sort((p, q) => min[p] - min[q]) as [
    keyof Abc,
    keyof Abc,
    keyof Abc,
  ];
  if (min[low] < 0) {
    if (min[mid] + min[low] / 2 < 0) {
      min[high] += min[low] + min[mid];
      min[mid] = 0;
    } else {
      min[high] += min[low] / 2;
      min[mid] += min[low] / 2;
    }
    min[low] = 0;
  }
  return min;
}
