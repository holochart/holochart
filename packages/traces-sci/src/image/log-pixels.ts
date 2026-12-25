/**
 * Pixels on log axes (plotly.js `image/plot.js`): pixel `i` spans `start + i·step` to
 * `start + (i + 1)·step` in data units, so pixels get narrower along a log axis. The quad of the
 * raster primitive has texels of one size, so the picture is resampled: each texel, evenly spaced
 * in log10, shows the pixel at its center. The part at or below 0, and the pixel that crosses 0,
 * have no place on the axis and are not drawn. Pure.
 */
import type { RasterPixels } from '@mk7s/holochart-render';
import type { ImageCalc } from './calc.ts';

/** Most texels along a log axis (half as many when both axes are log). */
const MAX_TEXELS = 4096;
/** Texels wanted across the narrowest pixel. */
const TEXELS_PER_PIXEL = 8;

/** One direction of a drawn picture. */
interface Placement {
  /** Linear coordinates of the outer edges of the drawn part. */
  readonly edges: readonly [number, number];
  /** The source pixel of each texel; undefined when texels are pixels. */
  readonly pixelOf?: Uint32Array;
}

/** Where `count` pixels are drawn along a log axis, or undefined when none are above 0. */
function logPlacement(
  start: number,
  step: number,
  count: number,
  maxTexels: number,
): Placement | undefined {
  // The pixels with both edges above 0 are one run.
  let first = 0;
  let end = count;
  while (first < end && !(start + first * step > 0 && start + (first + 1) * step > 0)) first++;
  while (end > first && !(start + (end - 1) * step > 0 && start + end * step > 0)) end--;
  if (first >= end) return undefined;
  const at = (i: number): number => Math.log10(start + i * step);
  const l0 = at(first);
  const l1 = at(end);
  const narrowest = Math.min(Math.abs(at(first + 1) - l0), Math.abs(l1 - at(end - 1)));
  const texels = Math.min(maxTexels, Math.ceil((TEXELS_PER_PIXEL * Math.abs(l1 - l0)) / narrowest));
  const pixelOf = new Uint32Array(texels);
  for (let k = 0; k < texels; k++) {
    const value = 10 ** (l0 + ((k + 0.5) / texels) * (l1 - l0));
    pixelOf[k] = Math.min(end - 1, Math.max(first, Math.floor((value - start) / step)));
  }
  return { edges: [l0, l1], pixelOf };
}

/** The picture to draw: its pixels and the linear coordinates of its outer edges. */
export interface PlacedPixels {
  readonly pixels: RasterPixels;
  readonly xEdges: readonly [number, number];
  readonly yEdges: readonly [number, number];
}

/**
 * The picture as drawn: `pixels` as they are on linear axes, resampled on log axes. Undefined when
 * no pixel is above 0 on a log axis.
 */
export function placePixels(calc: ImageCalc, pixels: RasterPixels): PlacedPixels | undefined {
  const { w, h, xLog, yLog } = calc;
  if (!xLog && !yLog) return { pixels, xEdges: calc.xEdges, yEdges: calc.yEdges };
  const max = xLog && yLog ? MAX_TEXELS / 2 : MAX_TEXELS;
  const x: Placement | undefined = xLog
    ? logPlacement(calc.x0, calc.dx, w, max)
    : { edges: calc.xEdges };
  const y: Placement | undefined = yLog
    ? logPlacement(calc.y0, calc.dy, h, max)
    : { edges: calc.yEdges };
  if (!x || !y) return undefined;
  const width = x.pixelOf?.length ?? w;
  const height = y.pixelOf?.length ?? h;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let r = 0; r < height; r++) {
    const row = y.pixelOf?.[r] ?? r;
    for (let c = 0; c < width; c++) {
      const from = (row * pixels.width + (x.pixelOf?.[c] ?? c)) * 4;
      const to = (r * width + c) * 4;
      for (let k = 0; k < 4; k++) data[to + k] = pixels.data[from + k]!;
    }
  }
  return { pixels: { data, width, height }, xEdges: x.edges, yEdges: y.edges };
}
