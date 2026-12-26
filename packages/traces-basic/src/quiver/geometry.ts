/**
 * Arrow shapes (CHART-7), following plotly.js `traces/quiver/plot.js`: a shaft and an open head of
 * two strokes. Heads are measured on the screen, so shapes hold for one zoom level. Pure.
 */
import type { FullTrace } from '@mk7s/holochart-core';
import { anchorShare, type QuiverCalc } from './calc.ts';
import type { QuiverMarker } from './colors.ts';

/** Angle between the shaft and each stroke of the head. */
const HEAD_ANGLE = Math.PI / 12;
/** Head length per px of line width. */
const HEAD_LENGTH = 5.8;
/** Without a `marker.arrowsize`, heads of thinner lines are as long as this width's. */
const MIN_HEAD_WIDTH = 1.5;
/** The longest head, as a share of its arrow. */
const HEAD_SHARE = 0.7;

/** Signed px per linear unit (y up). */
export interface Scales {
  readonly scaleX: number;
  readonly scaleY: number;
}

/** Vertices drawn per arrow: tail, tip, one stroke's end, tip, the other's end. */
export const ARROW_VERTICES = 5;

/** Arrow `i` as px from its position (y up): `[tail x, tail y, tip x, tip y]`. */
export function arrowEnds(
  calc: QuiverCalc,
  trace: FullTrace,
  { scaleX, scaleY }: Scales,
): (i: number) => [number, number, number, number] {
  let kx = scaleX * calc.factor;
  let ky = scaleY * calc.factor;
  if (trace['arrowref'] === 'paper') {
    const scale = Math.sqrt(Math.abs(kx * ky));
    kx = Math.sign(scaleX) * scale;
    ky = Math.sign(scaleY) * scale;
  }
  const behind = anchorShare(trace);
  return (i) => {
    const x = calc.u[i]! * kx;
    const y = calc.v[i]! * ky;
    return [-behind * x, -behind * y, (1 - behind) * x, (1 - behind) * y];
  };
}

/** The arrows as one polyline each, in linear coordinates. */
export interface ArrowShapes {
  readonly x: Float64Array;
  readonly y: Float64Array;
  /** Where each polyline after the first starts. */
  readonly starts: Int32Array;
  /** The point of each arrow. */
  readonly point: Int32Array;
}

export function arrowShapes(calc: QuiverCalc, trace: FullTrace, scales: Scales): ArrowShapes {
  const { x: px, y: py, length } = calc.points;
  const marker = trace['marker'] as QuiverMarker;
  const { width } = marker.line;
  const sized = (trace._input as { marker?: { arrowsize?: unknown } } | undefined)?.marker;
  const headWidth = sized?.arrowsize === undefined ? Math.max(width, MIN_HEAD_WIDTH) : width;
  const headLength = HEAD_LENGTH * marker.arrowsize * headWidth;
  const ends = arrowEnds(calc, trace, scales);
  const x = new Float64Array(length * ARROW_VERTICES);
  const y = new Float64Array(length * ARROW_VERTICES);
  const point = new Int32Array(length);
  let count = 0;
  for (let i = 0; i < length; i++) {
    const [x0, y0, x1, y1] = ends(i);
    const size = Math.hypot(x1 - x0, y1 - y0);
    // An arrow without a length has no direction either.
    if (!(size > 0) || !Number.isFinite(px[i]! + py[i]!)) continue;
    const head = Math.min(headLength, HEAD_SHARE * size);
    const angle = Math.atan2(y1 - y0, x1 - x0);
    let k = count * ARROW_VERTICES;
    const push = (dx: number, dy: number): void => {
      x[k] = px[i]! + dx / scales.scaleX;
      y[k++] = py[i]! + dy / scales.scaleY;
    };
    push(x0, y0);
    for (const side of [-HEAD_ANGLE, HEAD_ANGLE]) {
      push(x1, y1);
      push(x1 - head * Math.cos(angle + side), y1 - head * Math.sin(angle + side));
    }
    point[count++] = i;
  }
  return {
    x: x.subarray(0, count * ARROW_VERTICES),
    y: y.subarray(0, count * ARROW_VERTICES),
    starts: Int32Array.from({ length: Math.max(0, count - 1) }, (_, k) => (k + 1) * ARROW_VERTICES),
    point: point.subarray(0, count),
  };
}
