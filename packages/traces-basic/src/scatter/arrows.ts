/**
 * Arrows along a line, as in plotly.js: markers turned towards the point they come from
 * (`marker.angleref: 'previous'`), markers moved back from their point (`marker.standoff`), and
 * lines that end before the marker they lead to (`line.backoff`).
 *
 * All of it is measured on the screen, so the results hold for one zoom level: the caller asks
 * again when the px scales change. Pure: typed arrays in, typed arrays out.
 */
import { isArrayLike, type FullTrace } from '@mk7s/holochart-core';
import { resolveSymbol } from '@mk7s/holochart-render';
import type { ScatterCalc } from './calc.ts';
import { buildLinePath, VertexStream, type LinePathOptions } from './line-path.ts';

/** Signed px per linear unit (y up). */
interface Scales {
  readonly scaleX: number;
  readonly scaleY: number;
}

/**
 * How far a line stops before each arrow symbol with `line.backoff: 'auto'`, as a share of the
 * marker size, by symbol code (plotly.js' `symbolBackOffs`). Others, open arrows too, are 0.
 */
const SYMBOL_BACKOFF: Readonly<Record<number, number>> = { 45: 1, 49: 1, 53: 0.9, 54: 0.4 };

const RAD = Math.PI / 180;

function numberAt(value: unknown, i: number): number {
  const v = isArrayLike(value) ? (value as ArrayLike<unknown>)[i] : value;
  return Number(v) || 0;
}

/**
 * Where the markers of `trace` are drawn, given the points `x`/`y` (NaN: not drawn), and at which
 * angle. With `angleref: 'previous'`, a marker without a point right before it has no direction and
 * is not drawn (Plotly). `all` are the same points with those outside the plot, which are not drawn
 * but give the next one its direction.
 */
export function placeMarkers(
  trace: FullTrace,
  points: { readonly x: Float64Array; readonly y: Float64Array },
  { scaleX, scaleY }: Scales,
  all = points,
): { x: Float64Array; y: Float64Array; angle: Float32Array } {
  const marker = trace['marker'] as Record<string, unknown>;
  const shape = String((trace['line'] as { shape?: unknown } | undefined)?.shape ?? '');
  const previous = marker['angleref'] === 'previous';
  const n = points.x.length;
  const x = points.x.slice();
  const y = points.y.slice();
  const angle = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let a = numberAt(marker['angle'], i);
    if (previous) {
      // A step line arrives along its last leg.
      const dx = shape.endsWith('v') ? 0 : (points.x[i]! - all.x[i - 1]!) * scaleX;
      const dy = shape.endsWith('h') ? 0 : (points.y[i]! - all.y[i - 1]!) * scaleY;
      a += Math.atan2(-dy, dx) / RAD + 90;
      // No previous point: its coordinates are undefined or NaN.
      if (!Number.isFinite(all.x[i - 1]! + all.y[i - 1]!)) a = NaN;
    }
    if (Number.isNaN(a)) {
      x[i] = NaN;
      continue;
    }
    angle[i] = a;
    const standoff = numberAt(marker['standoff'], i);
    if (standoff > 0) {
      x[i]! -= (standoff * Math.sin(a * RAD)) / scaleX;
      y[i]! -= (standoff * Math.cos(a * RAD)) / scaleY;
    }
  }
  return { x, y, angle };
}

/** The px the line stops before each point, or `undefined` when it reaches all of them. */
export function lineBackoff(trace: FullTrace, calc: ScatterCalc): Float32Array | undefined {
  const line = trace['line'] as { backoff?: unknown; shape?: unknown };
  const marker = trace['marker'] as Record<string, unknown>;
  // Plotly: only for markers that are not turned, and never on a spline.
  if (line.shape === 'spline' || Number(marker['angle']) % 360 !== 0) return undefined;
  const symbols = marker['symbol'] as string | ArrayLike<string>;
  const out = new Float32Array(calc.length);
  let any = false;
  for (let i = 0; i < calc.length; i++) {
    let px: number;
    if (line.backoff === 'auto') {
      const symbol = resolveSymbol(
        (typeof symbols !== 'string' && isArrayLike(symbols) ? symbols[i] : symbols) as string,
      );
      // Plotly has no value for the open and dotted variants: the line runs into them.
      if (symbol >= 100) continue;
      px = (SYMBOL_BACKOFF[symbol] ?? 0) * numberAt(calc.markerSize, i);
      px += numberAt(marker['standoff'], i);
    } else {
      px = numberAt(line.backoff, i);
    }
    out[i] = px;
    any ||= px > 0;
  }
  return any ? out : undefined;
}

/**
 * The line of a trace whose arriving ends stop `backoff[i]` px before point `i`. A straight line
 * stops before every point, a step line before the last point of each run. An end stays where it is
 * when the backoff is longer than its segment (Plotly).
 */
export function backedOffPath(
  x: Float64Array,
  y: Float64Array,
  backoff: Float32Array,
  opts: LinePathOptions,
): { x: Float64Array; y: Float64Array } {
  const out = new VertexStream(x.length * 3);
  const { scaleX, scaleY } = opts;
  /** Push `(x1, y1)`, reached from `(x0, y0)`, pulled back; returns whether it moved. */
  const arrive = (x0: number, y0: number, x1: number, y1: number, px: number): boolean => {
    const length = Math.hypot((x1 - x0) * scaleX, (y1 - y0) * scaleY);
    const moved = px > 0 && px <= length;
    const t = moved ? px / length : 0;
    out.push(x1 - (x1 - x0) * t, y1 - (y1 - y0) * t);
    return moved;
  };
  const steps = opts.shape !== 'linear';
  // The drawn points of the current run.
  let run: number[] = [];
  const flush = (): void => {
    const last = run.length - 1;
    if (last > 0) {
      if (steps) {
        const pick = (from: Float64Array): Float64Array => Float64Array.from(run, (i) => from[i]!);
        const path = buildLinePath(pick(x), pick(y), opts);
        const end = path.x.length - 1;
        for (let k = 0; k < end; k++) out.push(path.x[k]!, path.y[k]!);
        arrive(
          path.x[end - 1]!,
          path.y[end - 1]!,
          path.x[end]!,
          path.y[end]!,
          backoff[run[last]!]!,
        );
      } else {
        out.push(x[run[0]!]!, y[run[0]!]!);
        for (let k = 1; k <= last; k++) {
          const a = run[k - 1]!;
          const b = run[k]!;
          if (arrive(x[a]!, y[a]!, x[b]!, y[b]!, backoff[b]!) && k < last) {
            out.push(NaN, NaN);
            out.push(x[b]!, y[b]!);
          }
        }
      }
      out.push(NaN, NaN);
    }
    run = [];
  };
  for (let i = 0; i < x.length; i++) {
    if (Number.isFinite(x[i]!) && Number.isFinite(y[i]!)) run.push(i);
    else if (!opts.connectgaps) flush();
  }
  flush();
  // No separator after the last run.
  if (out.length > 0) out.length--;
  return out.finish();
}
