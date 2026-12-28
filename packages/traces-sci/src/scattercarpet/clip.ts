/**
 * The part of a line that is on its carpet (CHART-11), where Plotly clips lines with an SVG path.
 * Pure.
 */
import type { CarpetCalc } from '../carpet/calc.ts';
import { clipPolyline } from '../polar/geometry.ts';

interface Path {
  readonly x: Float64Array;
  readonly y: Float64Array;
}

/** The edge of a carpet, once around. */
function outline({ a, b }: CarpetCalc): [x: number[], y: number[]] {
  // Each edge is a line of the grid, with a gap at its end.
  const side = (values: Float64Array): number[] => Array.from(values.subarray(0, -1));
  return (['x', 'y'] as const).map((k) => [
    ...side(b.start[k]),
    ...side(a.end[k]),
    ...side(b.end[k]).reverse(),
    ...side(a.start[k]).reverse(),
  ]) as [number[], number[]];
}

/**
 * The parts of `path` on the carpet, or `undefined` if all of it is. Its center may be `reach` px
 * outside, so that lines along the edge stay whole. `scaleX` and `scaleY` are px per unit.
 */
export function clipToCarpet(
  path: Path,
  carpet: CarpetCalc,
  { scaleX, scaleY }: { readonly scaleX: number; readonly scaleY: number },
  reach: number,
): Path | undefined {
  const [px, py] = outline(carpet);
  const n = px.length;
  let cut = false;
  const inside = (x: number, y: number): boolean => {
    let winding = 0;
    let near = Infinity;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [ax, ay] = [(px[j]! - x) * scaleX, (py[j]! - y) * scaleY];
      const [ex, ey] = [(px[i]! - px[j]!) * scaleX, (py[i]! - py[j]!) * scaleY];
      if (ay > 0 !== ay + ey > 0 && ax - (ay * ex) / ey > 0) winding += ey > 0 ? 1 : -1;
      const share = Math.max(0, Math.min(1, -(ax * ex + ay * ey) / (ex * ex + ey * ey || 1)));
      near = Math.min(near, Math.hypot(ax + share * ex, ay + share * ey));
    }
    return winding !== 0 || near <= reach;
  };
  const clipped = clipPolyline(
    {
      convex: false,
      inside: (x, y) => {
        const on = inside(x, y);
        cut ||= !on;
        return on;
      },
      crossings(ax, ay, bx, by, out) {
        const [dx, dy] = [bx - ax, by - ay];
        for (let i = 0, j = n - 1; i < n; j = i++) {
          const [ex, ey] = [px[i]! - px[j]!, py[i]! - py[j]!];
          const [ox, oy] = [px[j]! - ax, py[j]! - ay];
          const cross = dx * ey - dy * ex;
          const t = (ox * ey - oy * ex) / cross;
          const u = (ox * dy - oy * dx) / cross;
          if (t > 0 && t < 1 && u >= 0 && u <= 1) out.push(t);
        }
      },
    },
    path.x,
    path.y,
  );
  return cut ? clipped : undefined;
}
