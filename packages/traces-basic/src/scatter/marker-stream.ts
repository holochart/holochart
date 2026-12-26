/**
 * Streaming edits of the drawn markers (E7.2): instances are patched at the ends of the sliding
 * window. Loaded with the rest of the streaming code, on the first append.
 */
import type { MarkerData, MarkerPatch, MarkerSet } from '@mk7s/holochart-render';
import type { ScatterCalc } from './calc.ts';
import type { WindowChange } from './line-stream.ts';

/** Whether `v` holds one value per point (as opposed to one value for all). */
function perPoint(v: unknown): v is ArrayLike<unknown> {
  return (
    typeof v === 'object' && v !== null && typeof (v as { length?: unknown }).length === 'number'
  );
}

function sliceOf<T>(v: T, a: number, b: number): T {
  if (!perPoint(v)) return v;
  if (ArrayBuffer.isView(v)) return (v as unknown as Float32Array).subarray(a, b) as T;
  return Array.prototype.slice.call(v, a, b) as T;
}

/**
 * Per-point colors are `Float32Array`s (4 per point); a single color is an RGBA tuple, which is an
 * array too but applies to every point.
 */
function sliceColor<T>(v: T, a: number, b: number): T {
  return v instanceof Float32Array ? (v.subarray(4 * a, 4 * b) as T) : v;
}

/** Marker data of points `[a, b)` for `MarkerSet.patch` (per-point fields sliced). */
function markerSlice(
  calc: ScatterCalc,
  style: Partial<MarkerData>,
  a: number,
  b: number,
): MarkerPatch {
  return {
    x: calc.x.subarray(a, b),
    y: calc.y.subarray(a, b),
    ...(style.size !== undefined ? { size: sliceOf(style.size, a, b) } : {}),
    ...(style.color !== undefined ? { color: sliceColor(style.color, a, b) } : {}),
    ...(style.colorValues ? { colorValues: sliceOf(style.colorValues, a, b) } : {}),
    ...(style.lineColor !== undefined ? { lineColor: sliceColor(style.lineColor, a, b) } : {}),
    ...(style.lineWidth !== undefined ? { lineWidth: sliceOf(style.lineWidth, a, b) } : {}),
    ...(style.symbol !== undefined ? { symbol: sliceOf(style.symbol, a, b) } : {}),
    ...(style.image != null ? { image: sliceOf(style.image, a, b) } : {}),
    ...(style.opacity !== undefined ? { opacity: sliceOf(style.opacity, a, b) } : {}),
    ...(style.angle !== undefined ? { angle: sliceOf(style.angle, a, b) } : {}),
  };
}

/** Hidden markers (NaN positions) for `n` instances. */
function hidden(n: number): MarkerPatch {
  const nan = new Float64Array(n).fill(NaN);
  return { x: nan, y: nan };
}

/**
 * `data` with `front` hidden instances before every point (room for prepends, E7.2): per-point
 * fields get neutral values there.
 */
function padFront(data: Partial<MarkerData>, front: number): Partial<MarkerData> {
  if (front === 0) return data;
  const out: Record<string, unknown> = { ...data };
  for (const [key, value] of Object.entries(data)) {
    const color = key === 'color' || key === 'lineColor';
    if (!perPoint(value) || key === 'nanColor' || key === 'colorscale' || key === 'origin')
      continue;
    // A single color (RGBA tuple) applies to every point: nothing to pad.
    if (color && !(value instanceof Float32Array)) continue;
    const stride = color ? 4 : 1;
    const src = value as ArrayLike<unknown>;
    if (ArrayBuffer.isView(src)) {
      const ctor = (src as unknown as Float64Array).constructor as Float64ArrayConstructor;
      const padded = new ctor(front * stride + src.length);
      if (key === 'x' || key === 'y' || key === 'colorValues') padded.fill(NaN, 0, front * stride);
      padded.set(src as unknown as Float64Array, front * stride);
      out[key] = padded;
    } else {
      const fill = key === 'x' || key === 'y' || key === 'colorValues' ? NaN : 0;
      out[key] = [...new Array<unknown>(front * stride).fill(fill), ...Array.from(src)];
    }
  }
  return out as Partial<MarkerData>;
}

/**
 * Bring `markers` from the previous window (`at.previous` points after `at.head` hidden instances)
 * to the points of `calc`. Returns the hidden instances now in front: they are the room prepended
 * points go to.
 */
export function appendMarkers(
  markers: MarkerSet,
  calc: ScatterCalc,
  style: Partial<MarkerData>,
  change: WindowChange,
  at: { readonly head: number; readonly previous: number },
): number {
  const n = calc.length;
  const rewrite = (front: number): number => {
    markers.update(padFront({ x: calc.x, y: calc.y, ...style }, front));
    return front;
  };
  const colorscale = style.colorValues != null && style.colorscale != null;
  let head = at.head;
  let end = head + at.previous;
  // Room for prepends is made by a full rewrite with hidden instances in front.
  if (colorscale !== markers.colorscaleMode || change.frontAdded > head)
    return rewrite(change.frontAdded > 0 ? n : 0);
  if (change.frontRemoved > 0) {
    markers.patch(head, change.frontRemoved, hidden(change.frontRemoved));
    head += change.frontRemoved;
  }
  if (change.endRemoved > 0) {
    markers.patch(end - change.endRemoved, change.endRemoved, hidden(change.endRemoved));
    end -= change.endRemoved;
  }
  if (change.frontAdded > 0) {
    head -= change.frontAdded;
    markers.patch(head, change.frontAdded, markerSlice(calc, style, 0, change.frontAdded));
  }
  if (change.endAdded > 0) {
    markers.patch(end, change.endAdded, markerSlice(calc, style, n - change.endAdded, n));
  }
  if (colorscale) {
    markers.update({
      cmin: style.cmin!,
      cmax: style.cmax!,
      cmid: null,
      reversescale: style.reversescale ?? false,
    });
  }
  // Once the hidden instances outnumber the points, rewrite compactly (amortized O(1)).
  return markers.count - n > n + 64 ? rewrite(0) : head;
}
