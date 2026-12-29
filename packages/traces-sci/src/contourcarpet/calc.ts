/**
 * `contourcarpet` defaults and calc (CHART-11), following plotly.js `contourcarpet/defaults.js`,
 * `calc.js` and `plot.js`. The contours are those of a grid over `a` and `b`; every line and region
 * is then moved to its place on the carpet, once that has its grid (`../carpet/place.ts`). Pure.
 *
 * Unlike Plotly, lines are smoothed before they are placed, so they bend with the carpet.
 */
import { isArrayLike, type FullTrace, type TraceDefaultsContext } from '@mk7s/holochart-core';
import type { AxisInfo, CalcContext } from '@mk7s/holochart-runtime';
import type { ContourCalc, ContourPath, ContourRegion } from '@mk7s/holochart-traces-stats';
import { parameterScale, type CarpetCalc } from '../carpet/calc.ts';
import type { CarpetGrid } from '../carpet/grid.ts';
import { carpetOutline, type OnCarpet, type PlaceOnCarpet } from '../carpet/place.ts';
import { contourField, contourGridPoints, emptyContourField, fillGaps } from '../contour/calc.ts';
import { supplyContourDefaults } from '../contour/defaults.ts';
import { clipPolyline } from '../polar/geometry.ts';
import { calcHeatmapGrid, cleanZ, emptyHeatmapCalc, recordZExtent } from '../shared/grid/calc.ts';
import { isColumnZ, isValidZ } from '../shared/grid/defaults.ts';

type Letter = 'a' | 'b';

/**
 * Contourcarpet calcdata: the grid of values, its `x` and `y` being the values of `a` and `b`, and
 * its contours in the x and y of the plot.
 * @experimental
 * @example
 * ```ts
 * import type { ContourcarpetCalc } from '@mk7s/holochart';
 *
 * const levels = ({ levels }: ContourcarpetCalc) => levels.levels;
 * ```
 */
export interface ContourcarpetCalc extends ContourCalc, OnCarpet {}

export function supplyContourcarpetDefaults(
  traceIn: Readonly<Record<string, unknown>>,
  traceOut: FullTrace,
  ctx: TraceDefaultsContext,
): void {
  ctx.coerce('carpet');
  const z = ctx.coerce('z');
  if (!isArrayLike(z) || z.length === 0 || !(isColumnZ(z) || isValidZ(z))) {
    traceOut.visible = false;
    return;
  }
  traceOut['_length'] = null;
  for (const k of ['a', 'b'] as const) {
    ctx.coerce(k);
    if (isColumnZ(z) || ctx.coerce(`${k}type`) !== 'scaled') continue;
    ctx.coerce(`${k}0`);
    ctx.coerce(`d${k}`);
  }
  if (!isColumnZ(z)) ctx.coerce('transpose');
  supplyContourDefaults(traceIn, traceOut, ctx, { autoColorscale: false });
  ctx.coerce('zorder');
}

function extentOf(values: Iterable<unknown>): [number, number] {
  let [lo, hi] = [Infinity, -Infinity];
  for (const v of values) {
    const n = cleanZ(v);
    if (n < lo) lo = n;
    if (n > hi) hi = n;
  }
  return lo <= hi ? [lo, hi] : [NaN, NaN];
}

const nothing = () => {
  const { x, y, z } = emptyHeatmapCalc();
  return {
    ...emptyContourField(z),
    ...{ nx: 0, ny: 0, x, y, z },
    zExtent: [NaN, NaN] as const,
    outline: undefined,
  };
};

export function calcContourcarpet(trace: FullTrace, ctx: CalcContext): ContourcarpetCalc {
  // The colorbar and shared color axes read the extent before the contours are placed.
  const z = Array.from(trace['z'] as ArrayLike<unknown>);
  const extent = extentOf(isColumnZ(z) ? z : z.flatMap((row) => Array.from(row as unknown[])));
  if (Number.isFinite(extent[0])) recordZExtent(trace, extent, ctx.fullLayout);
  return { ...nothing(), place };
}

/** The scale of one parameter, in place of the axis that `contour` reads its coordinates with. */
export function parameterAxis(carpet: FullTrace, letter: Letter): AxisInfo {
  const scale = parameterScale(carpet, letter);
  return { type: scale.type, scale, full: carpet[`${letter}axis`] } as unknown as AxisInfo;
}

/** The trace as a `contour` trace with `a` as x and `b` as y; what it lacks is the carpet's. */
function asContour(trace: FullTrace, carpet: FullTrace, grid: CarpetGrid): FullTrace {
  const out: FullTrace = { ...trace, type: 'contour' };
  for (const [k, xy] of [
    ['a', 'x'],
    ['b', 'y'],
  ] as const) {
    const own = trace[k];
    out[xy] = isArrayLike(own)
      ? own
      : isColumnZ(trace['z'])
        ? carpet[k]
        : Array.from(grid[k], (v) => parameterScale(carpet, k).l2d(v));
    out[`${xy}type`] = trace[`${k}type`];
    out[`${xy}0`] = trace[`${k}0`];
    out[`d${xy}`] = trace[`d${k}`];
  }
  if (isColumnZ(trace['z'])) {
    const lengths = ['x', 'y', 'z'].map((k) => (isArrayLike(out[k]) ? out[k].length : 0));
    out['_length'] = Math.min(...lengths);
  }
  return out;
}

/** Points at most this share of a cell of the carpet apart follow its curves. */
const STEP = 1 / 8;

/** The points of a path over `a` and `b`, with more between those that are far apart. */
function follow(
  { x, y, closed }: { x: Float64Array; y: Float64Array; closed: boolean },
  grid: CarpetGrid,
): [a: number[], b: number[]] {
  const [a, b]: [number[], number[]] = [[], []];
  const n = x.length;
  for (let i = 0; i < n; i++) {
    a.push(x[i]!);
    b.push(y[i]!);
    if (i === n - 1 && !closed) break;
    const [nextA, nextB] = [x[(i + 1) % n]!, y[(i + 1) % n]!];
    const cells = Math.max(
      Math.abs(grid.column(nextA) - grid.column(x[i]!)),
      Math.abs(grid.row(nextB) - grid.row(y[i]!)),
    );
    const steps = Math.ceil(cells / STEP);
    for (let k = 1; k < steps; k++) {
      a.push(x[i]! + ((nextA - x[i]!) * k) / steps);
      b.push(y[i]! + ((nextB - y[i]!) * k) / steps);
    }
  }
  return [a, b];
}

/** Where points over `a` and `b` are in x and y. */
function placed(a: ArrayLike<number>, b: ArrayLike<number>, grid: CarpetGrid) {
  const x = new Float64Array(a.length);
  const y = new Float64Array(a.length);
  for (let i = 0; i < a.length; i++) [x[i], y[i]] = grid.point(a[i]!, b[i]!);
  return { x, y };
}

/** The parts of a line that are on the carpet, in x and y. */
function placeLine(line: ContourPath, grid: CarpetGrid): ContourPath[] {
  const [a, b] = follow(line, grid);
  if (a.every((v, i) => grid.contains(v, b[i]!))) return [{ ...line, ...placed(a, b, grid) }];
  if (line.closed) {
    a.push(a[0]!);
    b.push(b[0]!);
  }
  const clipped = clipPolyline(
    {
      convex: false,
      inside: (p, q) => grid.contains(p, q),
      crossings(a0, b0, a1, b1, out) {
        for (const [from, to, edges] of [
          [a0, a1, grid.a],
          [b0, b1, grid.b],
        ] as const) {
          for (const edge of [edges[0]!, edges.at(-1)!]) {
            const t = (edge - from) / (to - from);
            if (t > 0 && t < 1) out.push(t);
          }
        }
      },
    },
    a,
    b,
  );
  const out: ContourPath[] = [];
  for (let start = 0, i = 0; i <= clipped.x.length; i++) {
    if (i < clipped.x.length && !Number.isNaN(clipped.x[i]!)) continue;
    if (i - start > 1) {
      const part = placed(clipped.x.subarray(start, i), clipped.y.subarray(start, i), grid);
      out.push({ ...part, closed: false });
    }
    start = i + 1;
  }
  return out;
}

const area = (x: ArrayLike<number>, y: ArrayLike<number>): number => {
  let sum = 0;
  for (let i = 0, j = x.length - 1; i < x.length; j = i++) sum += x[j]! * y[i]! - x[i]! * y[j]!;
  return sum;
};

type Ring = { x: Float64Array; y: Float64Array };

/**
 * A region in x and y. A ring around the `whole` grid becomes the edge of the carpet, which can be
 * larger (Plotly). `turned`: the carpet mirrors the grid, so rings change their direction.
 */
function placeRegion(
  { x, y, rings }: ContourRegion,
  grid: CarpetGrid,
  whole: (x: Float64Array, y: Float64Array) => Ring | undefined,
  turned: boolean,
): ContourRegion {
  const out: { x: number[]; y: number[] } = { x: [], y: [] };
  const starts = Array.from(rings, (from, r) => {
    const start = out.x.length;
    const ring = [x, y].map((v) => v.subarray(from, rings[r + 1])) as [Float64Array, Float64Array];
    let at = whole(...ring);
    if (!at) {
      at = placed(...follow({ x: ring[0], y: ring[1], closed: true }, grid), grid);
      if (turned) at = { x: at.x.reverse(), y: at.y.reverse() };
    }
    for (let i = 0; i < at.x.length; i++) {
      out.x.push(at.x[i]!);
      out.y.push(at.y[i]!);
    }
    return start;
  });
  return {
    x: Float64Array.from(out.x),
    y: Float64Array.from(out.y),
    rings: Uint32Array.from(starts),
  };
}

/** The contours of a trace on its carpet. */
function contoursOn(
  trace: FullTrace,
  carpet: { trace: FullTrace; calc: CarpetCalc },
): Partial<ContourcarpetCalc> | undefined {
  const { grid } = carpet.calc;
  if (!grid) return undefined;
  const values = asContour(trace, carpet.trace, grid);
  const [a, b] = [parameterAxis(carpet.trace, 'a'), parameterAxis(carpet.trace, 'b')];
  const cells = calcHeatmapGrid(values, { xaxis: a, yaxis: b } as unknown as CalcContext);
  const { nx, ny } = cells;
  if (nx < 2 || ny < 2) return undefined;
  const x = contourGridPoints(values, 'x', a, cells.x);
  const y = contourGridPoints(values, 'y', b, cells.y);
  const z = fillGaps(cells.z, nx, ny);
  const zExtent = extentOf(z);
  if (!Number.isFinite(zExtent[0])) return undefined;
  const field = contourField({ z, nx, ny, xc: x.centers, yc: y.centers, zExtent }, trace);
  const { x0, x1, y0, y1 } = field.bounds;

  const outline = carpetOutline(carpet.calc);
  // Both grids can run down along an axis, and the carpet can mirror its own.
  const direction = (x1 - x0) * (y1 - y0);
  const own = (grid.a.at(-1)! - grid.a[0]!) * (grid.b.at(-1)! - grid.b[0]!);
  const turned = area(outline.x, outline.y) * direction * own < 0;
  if (area(outline.x, outline.y) < 0) {
    outline.x.reverse();
    outline.y.reverse();
  }
  const whole = (px: Float64Array, py: Float64Array): Ring | undefined => {
    const corner = (v: number, i: number) =>
      (v === x0 || v === x1) && (py[i] === y0 || py[i] === y1);
    if (px.length !== 4 || !px.every(corner)) return undefined;
    const hole = area(px, py) * direction < 0;
    return hole ? { x: outline.x.slice().reverse(), y: outline.y.slice().reverse() } : outline;
  };
  const inside = [x0, x1].every((p) => [y0, y1].every((q) => grid.contains(p, q)));
  return {
    ...field,
    ...{ nx, ny, x, y, z, zExtent, outline },
    paths: field.paths.map((lines) => lines.flatMap((line) => placeLine(line, grid))),
    regions: field.regions?.map((r) => placeRegion(r, grid, whole, turned)),
    // Labels only keep away from the edges of the plot.
    bounds: { x0: NaN, x1: NaN, y0: NaN, y1: NaN },
    mask: inside ? undefined : { ...outline, rings: Uint32Array.of(0) },
  };
}

const place: PlaceOnCarpet<ContourcarpetCalc> = ({ trace, calc }, _entries, moved) => {
  if (moved) Object.assign(calc, nothing(), calc.carpet && contoursOn(trace, calc.carpet));
  return moved;
};
