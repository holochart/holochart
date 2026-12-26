import type { CalcScratch } from '@mk7s/holochart-runtime/worker';
/** Pure streamtube calc on the shared worker or cooperative fallback. */
import { isArrayLike, type Scale, type ScaleOptions } from '@mk7s/holochart-core/worker';
import type { Vec3 } from '@mk7s/holochart-render';
import type { StreamtubeCalc } from '../streamtube/calc.ts';
import { detectStreamGridSteps } from '../streamtube/grid-steps.ts';
import {
  defaultStreamStartsSteps,
  integrateStreamsSteps,
  minStartSeparationSteps,
  streamBoundsSteps,
  streamTubeRadiiSteps,
} from '../streamtube/integrate-steps.ts';
import type { StreamSet } from '../streamtube/integrate.ts';
import type { FieldInput } from './input.ts';
import { CALC_CHUNK } from './steps.ts';

export interface StreamResult {
  readonly calc: StreamtubeCalc;
  /** Field norms for coloraxis, even when no rectilinear grid can be drawn. */
  readonly extent: [number, number];
}

function* column(scale: Scale, raw: unknown): Generator<void, Float64Array, void> {
  const input = isArrayLike(raw) ? raw : [],
    out = new Float64Array(input.length);
  for (let i = 0; i < out.length; i += CALC_CHUNK) {
    const part = ArrayBuffer.isView(input)
      ? (input as Float64Array).subarray(i, i + CALC_CHUNK)
      : (Array.prototype.slice.call(input, i, i + CALC_CHUNK) as unknown[]);
    scale.d2lArray(part, out.subarray(i, i + CALC_CHUNK));
    yield;
  }
  return out;
}
function* numbers(raw: unknown, length: number): Generator<void, Float64Array, void> {
  const input = isArrayLike(raw) ? raw : [],
    out = new Float64Array(length);
  for (let i = 0; i < length; i++) {
    const v = input[i];
    out[i] = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? +v : NaN;
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  return out;
}
function* extent(values: ArrayLike<number>): Generator<void, [number, number] | undefined, void> {
  let lo = Infinity,
    hi = -Infinity;
  for (let i = 0; i < values.length; i++) {
    const v = values[i]!;
    if (Number.isFinite(v)) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  return lo <= hi ? [lo, hi] : undefined;
}
function* scaled(values: Float64Array, scale: number): Generator<void, Float64Array, void> {
  const out = new Float64Array(values.length);
  for (let i = 0; i < out.length; i++) {
    out[i] = values[i]! * scale;
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  return out;
}
function* normRange(
  u: Float64Array,
  v: Float64Array,
  w: Float64Array,
): Generator<void, [number, number], void> {
  let lo = Infinity,
    hi = -Infinity;
  for (let i = 0; i < u.length; i++) {
    const n = Math.hypot(u[i]!, v[i]!, w[i]!);
    if (Number.isFinite(n)) {
      if (n < lo) lo = n;
      if (n > hi) hi = n;
    }
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  return lo <= hi ? [lo, hi] : [0, 0];
}
const EMPTY: StreamSet = {
  offsets: new Uint32Array(1),
  position: new Float64Array(0),
  velocity: new Float64Array(0),
  divergence: new Float64Array(0),
  maxDivergence: 0,
  steps: 0,
};

export function* streamCalcSteps(
  input: FieldInput,
  createScale: (options: ScaleOptions) => Scale,
  scratch?: CalcScratch,
): Generator<void, StreamResult, void> {
  const trace = input.trace,
    s = {
      x: createScale(input.axes.x),
      y: createScale(input.axes.y),
      z: createScale(input.axes.z),
    };
  const length = Math.min(
    ...['x', 'y', 'z', 'u', 'v', 'w'].map((k) => (isArrayLike(trace[k]) ? trace[k].length : 0)),
  );
  const lx = (yield* column(s.x, trace['x'])).subarray(0, length),
    ly = (yield* column(s.y, trace['y'])).subarray(0, length),
    lz = (yield* column(s.z, trace['z'])).subarray(0, length);
  const du = yield* numbers(trace['u'], length),
    dv = yield* numbers(trace['v'], length),
    dw = yield* numbers(trace['w'], length);
  const extents = [yield* extent(lx), yield* extent(ly), yield* extent(lz)];
  const dataScale = extents.map((e) => (e && e[1] > e[0] ? 1 / (e[1] - e[0]) : 1)) as Vec3;
  const [kx, ky, kz] = dataScale;
  const detection = yield* detectStreamGridSteps(
    yield* scaled(lx, kx),
    yield* scaled(ly, ky),
    yield* scaled(lz, kz),
    yield* scaled(du, kx),
    yield* scaled(dv, ky),
    yield* scaled(dw, kz),
    length,
  );
  const grid = detection.grid,
    fieldExtent = yield* normRange(du, dv, dw);
  const [normMin, normMax] = grid ? fieldExtent : [0, 0];
  const starts = trace['starts'] as Record<string, unknown> | undefined;
  let startPoints: Float64Array = new Float64Array(0);
  if (grid) {
    const sx = starts && isArrayLike(starts['x']) ? yield* column(s.x, starts['x']) : null,
      sy = starts && isArrayLike(starts['y']) ? yield* column(s.y, starts['y']) : null,
      sz = starts && isArrayLike(starts['z']) ? yield* column(s.z, starts['z']) : null;
    const count = sx && sy && sz ? Math.min(sx.length, sy.length, sz.length) : 0;
    if (count) {
      startPoints = new Float64Array(count * 3);
      for (let i = 0; i < count; i++) {
        startPoints[i * 3] = sx![i]! * kx;
        startPoints[i * 3 + 1] = sy![i]! * ky;
        startPoints[i * 3 + 2] = sz![i]! * kz;
        if ((i + 1) % CALC_CHUNK === 0) yield;
      }
    } else startPoints = yield* defaultStreamStartsSteps(grid);
  }
  const streams = grid
    ? yield* integrateStreamsSteps(
        grid,
        startPoints,
        {
          maxLength: Number(trace['maxdisplayed']),
          bounds: yield* streamBoundsSteps(grid, startPoints),
        },
        scratch,
      )
    : EMPTY;
  const sizeref = Number(trace['sizeref']);
  const { radius, tubeScale } = yield* streamTubeRadiiSteps(
    streams,
    Number.isFinite(sizeref) ? sizeref : 1,
    yield* minStartSeparationSteps(startPoints),
  );
  const count = streams.divergence.length,
    tube = new Uint32Array(count);
  for (let t = 0; t + 1 < streams.offsets.length; t++) {
    for (let i = streams.offsets[t]!; i < streams.offsets[t + 1]!; i += CALC_CHUNK) {
      tube.fill(t, i, Math.min(i + CALC_CHUNK, streams.offsets[t + 1]!));
      yield;
    }
    if ((t + 1) % CALC_CHUNK === 0) yield;
  }
  function* unscale(from: Float64Array, axis: number): Generator<void, Float64Array, void> {
    const out = new Float64Array(count);
    for (let i = 0; i < count; i++) {
      out[i] = from[i * 3 + axis]! / dataScale[axis]!;
      if ((i + 1) % CALC_CHUNK === 0) yield;
    }
    return out;
  }
  const x = yield* unscale(streams.position, 0),
    y = yield* unscale(streams.position, 1),
    z = yield* unscale(streams.position, 2),
    u = yield* unscale(streams.velocity, 0),
    v = yield* unscale(streams.velocity, 1),
    w = yield* unscale(streams.velocity, 2);
  const norm = new Float64Array(count);
  let maxRadius = 0;
  for (let i = 0; i < count; i++) {
    norm[i] = Math.hypot(u[i]!, v[i]!, w[i]!);
    if (radius[i]! > maxRadius) maxRadius = radius[i]!;
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  const pad = (e: [number, number] | undefined, a: number): [number, number] | undefined =>
    e && [e[0] - maxRadius / dataScale[a]!, e[1] + maxRadius / dataScale[a]!];
  const sceneExtremes =
    count > 0
      ? { x: pad(yield* extent(x), 0), y: pad(yield* extent(y), 1), z: pad(yield* extent(z), 2) }
      : { x: extents[0], y: extents[1], z: extents[2] };
  return {
    extent: fieldExtent,
    calc: {
      grid,
      fill: detection.fill,
      dataScale,
      streams,
      count,
      tube,
      x,
      y,
      z,
      u,
      v,
      w,
      norm,
      divergence: streams.divergence,
      radius,
      tubeScale,
      normMin,
      normMax,
      sceneDataExtremes: { x: extents[0], y: extents[1], z: extents[2] },
      sceneExtremes,
    },
  };
}
