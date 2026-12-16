import type { CalcScratch } from '@mk7s/holochart-runtime/worker';
/** Cooperative RK4 integration with the native arithmetic and stopping rules. */
import { sampleStreamGrid, type StreamGrid } from './grid.ts';
import {
  streamStepSize,
  streamTubeScale,
  type StreamSet,
  type StreamOptions,
  type StreamStop,
} from './integrate.ts';
import type { Vec3 } from '@mk7s/holochart-render';
import { CALC_CHUNK, sortedNumberSteps } from '../worker/steps.ts';
import { CalcBuffer } from '../worker/buffer.ts';
class StreamFloats {
  readonly data: CalcBuffer<Float64Array>;
  constructor(scratch?: CalcScratch) {
    this.data = new CalcBuffer(Float64Array, scratch);
  }
  length = 0;
  push3(a: number, b: number, c: number): void {
    this.push(a);
    this.push(b);
    this.push(c);
  }
  push(value: number): void {
    this.data.set(value, this.length++);
  }
  *result(): Generator<void, Float64Array, void> {
    return yield* this.data.finish(this.length);
  }
}
export function* defaultStreamStartsSteps(grid: StreamGrid): Generator<void, Float64Array, void> {
  const inner = (a: Float64Array) =>
    a.length > 2
      ? a.subarray(1, a.length - 1)
      : a.length === 2
        ? new Float64Array([(a[0]! + a[1]!) / 2])
        : a;
  const sx = inner(grid.xs),
    sz = inner(grid.zs);
  const y0 = grid.ys[0] ?? 0;
  const out = new Float64Array(sx.length * sz.length * 3);
  let m = 0;
  for (const x of sx) {
    for (const z of sz) {
      out[m++] = x;
      out[m++] = y0;
      out[m++] = z;
      if (m % (CALC_CHUNK * 3) === 0) yield;
    }
  }
  return out;
}

/**
 * The stopping box: the grid's and the starts' extent, padded by the first and last cell of each
 * axis (0.5 for a single node), as plotly.js `convert.js` (`getBoundPads`).
 */
export function* streamBoundsSteps(
  grid: StreamGrid,
  starts: Float64Array,
): Generator<void, [Vec3, Vec3], void> {
  const lo: Vec3 = [Infinity, Infinity, Infinity];
  const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  const axes = [grid.xs, grid.ys, grid.zs];
  for (let a = 0; a < 3; a++) {
    const nodes = axes[a]!;
    const n = nodes.length;
    if (n > 0) {
      lo[a] = nodes[0]!;
      hi[a] = nodes[n - 1]!;
    }
    for (let i = a; i < starts.length; i += 3) {
      if (Math.floor(i / 3 + 1) % CALC_CHUNK === 0) yield;
      const s = starts[i]!;
      if (s < lo[a]!) lo[a] = s;
      if (s > hi[a]!) hi[a] = s;
    }
    lo[a]! -= n > 1 ? nodes[1]! - nodes[0]! : 0.5;
    hi[a]! += n > 1 ? nodes[n - 1]! - nodes[n - 2]! : 0.5;
  }
  return [lo, hi];
}

export function* minStartSeparationSteps(starts: Float64Array): Generator<void, number, void> {
  const count = Math.floor(starts.length / 3);
  if (count < 2) return 1;
  let min = Infinity;
  for (let a = 0; a < 3; a++) {
    const input = new Float64Array(count);
    for (let i = 0; i < count; i++) {
      input[i] = starts[i * 3 + a]!;
      if ((i + 1) % CALC_CHUNK === 0) yield;
    }
    const values = yield* sortedNumberSteps(input);
    let size = 0;
    for (let i = 0; i < count; i++) {
      if (Math.abs(values[i]!) > size) size = Math.abs(values[i]!);
      if ((i + 1) % CALC_CHUNK === 0) yield;
    }
    const tolerance = 1e-9 * (size || 1);
    for (let i = 1; i < count; i++) {
      if ((i + 1) % CALC_CHUNK === 0) yield;
      const d = values[i]! - values[i - 1]!;
      if (d > tolerance && d < min) min = d;
    }
  }
  return Number.isFinite(min) ? min : 1;
}

/** `|Σⱼ ∂V/∂Xⱼ|` of a Jacobian `J[3·i + j]`. */
function divergenceOf(j: Float64Array): number {
  return Math.hypot(j[0]! + j[1]! + j[2]!, j[3]! + j[4]! + j[5]!, j[6]! + j[7]! + j[8]!);
}

/** Frobenius norm of a Jacobian. */
function jacobianNorm(j: Float64Array): number {
  let s = 0;
  for (let i = 0; i < 9; i++) s += j[i]! * j[i]!;
  return Math.sqrt(s);
}

/** Most RK4 substeps per step. */
const MAX_SUBSTEPS = 64;

/** One classical RK4 step of `dt` from `p` (`v` = the vector at `p`). */
function rk4(
  grid: StreamGrid,
  px: number,
  py: number,
  pz: number,
  v: Float64Array,
  dt: number,
  k2: Float64Array,
  k3: Float64Array,
  k4: Float64Array,
): [number, number, number] {
  const half = dt / 2;
  sampleStreamGrid(grid, px + half * v[0]!, py + half * v[1]!, pz + half * v[2]!, k2);
  sampleStreamGrid(grid, px + half * k2[0]!, py + half * k2[1]!, pz + half * k2[2]!, k3);
  sampleStreamGrid(grid, px + dt * k3[0]!, py + dt * k3[1]!, pz + dt * k3[2]!, k4);
  const s = dt / 6;
  return [
    px + s * (v[0]! + 2 * k2[0]! + 2 * k3[0]! + k4[0]!),
    py + s * (v[1]! + 2 * k2[1]! + 2 * k3[1]! + k4[1]!),
    pz + s * (v[2]! + 2 * k2[2]! + 2 * k3[2]! + k4[2]!),
  ];
}

/** Integrate a streamline from every start (3 floats each). See the module comment. @internal */
export function* integrateStreamsSteps(
  grid: StreamGrid,
  starts: Float64Array,
  options: StreamOptions,
  scratch?: CalcScratch,
): Generator<void, StreamSet, void> {
  let work = 0;
  const maxLength = Math.floor(options.maxLength) > 0 ? Math.floor(options.maxLength) : 1000;
  const bounds = options.bounds ?? (yield* streamBoundsSteps(grid, starts));
  const [lo, hi] = bounds;
  const h = streamStepSize(bounds, maxLength);
  const h2 = h * h;
  const stall = h / (100 * maxLength);
  const budget = maxLength * 100;
  const inBounds = (x: number, y: number, z: number): boolean =>
    x >= lo[0] && x <= hi[0] && y >= lo[1] && y <= hi[1] && z >= lo[2] && z <= hi[2];

  const count = Math.floor(starts.length / 3);
  const offsets = new Uint32Array(count + 1);
  const position = new StreamFloats(scratch);
  const velocity = new StreamFloats(scratch);
  const divergence = new StreamFloats(scratch);
  let maxDivergence = 0;
  let steps = 0;
  const v = new Float64Array(3);
  const jac = new Float64Array(9);
  const k2 = new Float64Array(3);
  const k3 = new Float64Array(3);
  const k4 = new Float64Array(3);

  const record = (x: number, y: number, z: number): void => {
    sampleStreamGrid(grid, x, y, z, v, jac);
    position.push3(x, y, z);
    velocity.push3(v[0]!, v[1]!, v[2]!);
    const d = divergenceOf(jac);
    divergence.push(d);
    if (Number.isFinite(d) && d > maxDivergence) maxDivergence = d;
  };

  for (let t = 0; t < count; t++) {
    if (++work % 128 === 0) yield;
    let px = starts[t * 3]!;
    let py = starts[t * 3 + 1]!;
    let pz = starts[t * 3 + 2]!;
    offsets[t] = position.length / 3;
    if (!Number.isFinite(px + py + pz)) {
      options.onStop?.(t, 'bounds');
      continue;
    }
    record(px, py, pz);
    let samples = 1;
    let [lx, ly, lz] = [px, py, pz];
    let reason: StreamStop = 'budget';
    for (let j = 0; ; j++) {
      if (++work % 128 === 0) yield;
      if (j >= budget) break;
      if (samples >= maxLength) {
        reason = 'length';
        break;
      }
      if (!inBounds(px, py, pz)) {
        reason = 'bounds';
        break;
      }
      steps++;
      sampleStreamGrid(grid, px, py, pz, v, jac);
      const speed = Math.hypot(v[0]!, v[1]!, v[2]!);
      if (!(speed > 0) || !Number.isFinite(speed)) {
        reason = 'zero';
        break;
      }
      if (speed < stall) {
        reason = 'stall';
        break;
      }
      const full = speed > h;
      const dt = full ? h / speed : 1;
      // RK4 substeps keeping |J| · dt ≤ 1/4 (accurate on curved flow, stable near sinks).
      const m = Math.min(MAX_SUBSTEPS, Math.max(1, Math.ceil(4 * jacobianNorm(jac) * dt)));
      let nx = px;
      let ny = py;
      let nz = pz;
      for (let sub = 0; sub < m; sub++) {
        if (++work % 128 === 0) yield;
        if (sub > 0) sampleStreamGrid(grid, nx, ny, nz, v);
        [nx, ny, nz] = rk4(grid, nx, ny, nz, v, dt / m, k2, k3, k4);
      }
      if (!Number.isFinite(nx + ny + nz)) {
        reason = 'zero';
        break;
      }
      const d2 = (nx - lx) ** 2 + (ny - ly) ** 2 + (nz - lz) ** 2;
      // gl-streamtube3d's test: `|p − last|² − h² > −1e-4 h²`.
      if (full || d2 - h2 > -1e-4 * h2) {
        record(nx, ny, nz);
        samples++;
        [lx, ly, lz] = [nx, ny, nz];
      }
      [px, py, pz] = [nx, ny, nz];
    }
    options.onStop?.(t, reason);
  }
  offsets[count] = position.length / 3;
  return {
    offsets,
    position: yield* position.result(),
    velocity: yield* velocity.result(),
    divergence: yield* divergence.result(),
    maxDivergence,
    steps,
  };
}

export function* streamTubeRadiiSteps(
  streams: StreamSet,
  sizeref: number,
  minDistance: number,
): Generator<void, { radius: Float64Array; tubeScale: number }, void> {
  const tubeScale = streamTubeScale(sizeref, minDistance, streams.maxDivergence);
  const n = streams.divergence.length;
  const radius = new Float64Array(n);
  const flat = streams.maxDivergence > 0 ? -1 : 0.05 * minDistance;
  for (let i = 0; i < n; i++) {
    if ((i + 1) % CALC_CHUNK === 0) yield;
    const d = streams.divergence[i]!;
    radius[i] = tubeScale * (flat >= 0 ? flat : Number.isFinite(d) ? d : 0);
  }
  return { radius, tubeScale };
}
