/** Cooperative native grid detection; sampling remains a bounded, synchronous operation. */
import type { StreamGridDetection } from './grid.ts';
import { CALC_CHUNK, sortedFiniteSteps } from '../worker/steps.ts';
import { CalcBuffer } from '../worker/buffer.ts';

export function* distinctStreamValuesSteps(
  values: ArrayLike<number>,
  n = values.length,
): Generator<void, Float64Array, void> {
  const sorted = yield* sortedFiniteSteps(values, n),
    len = sorted.length;
  if (!len) return sorted;
  const tolerance = (sorted[len - 1]! - sorted[0]! || 1) / (len - 1 || 1) / 10000;
  const out = new CalcBuffer(Float64Array);
  let count = 1;
  out.set(sorted[0]!, 0);
  for (let i = 1; i < len; i++) {
    if (sorted[i]! > out.get(count - 1) + tolerance) out.set(sorted[i]!, count++);
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  return yield* out.finish(count);
}

type Axis = 0 | 1 | 2;
const LETTERS = ['x', 'y', 'z'] as const;

/**
 * Detect the grid of flattened columns (`len` entries of each: the shortest column's length) and
 * reorder its vectors x fastest. See the module comment.
 * @internal
 */
export function* detectStreamGridSteps(
  x: ArrayLike<number>,
  y: ArrayLike<number>,
  z: ArrayLike<number>,
  u: ArrayLike<number>,
  v: ArrayLike<number>,
  w: ArrayLike<number>,
  len: number,
): Generator<void, StreamGridDetection, void> {
  let work = 0;
  const cols = [x, y, z] as const;
  // The fill order: the axes in the order they first leave their first value.
  const order: Axis[] = [];
  for (let i = 1; i < len && order.length < 3; i++) {
    if (++work % CALC_CHUNK === 0) yield;
    for (const a of [0, 1, 2] as const) {
      if (!order.includes(a) && cols[a][i] !== cols[a][0]) order.push(a);
    }
  }
  for (const a of [0, 1, 2] as const) if (!order.includes(a)) order.push(a);
  const reversed = cols.map((c) => len > 1 && c[0]! > c[len - 1]!);
  const fill = order.map((a) => (reversed[a] ? '-' : '+') + LETTERS[a]).join('');
  const none = (reason: StreamGridDetection['reason']): StreamGridDetection => ({
    grid: null,
    fill,
    reason,
  });
  if (len <= 0) return none('empty');
  for (const c of cols) {
    for (let i = 0; i < len; i++) {
      if (!Number.isFinite(c[i]!)) return none('arbitrary');
      if (++work % CALC_CHUNK === 0) yield;
    }
  }
  const nodes: [Float64Array, Float64Array, Float64Array] = [
    yield* distinctStreamValuesSteps(x, len),
    yield* distinctStreamValuesSteps(y, len),
    yield* distinctStreamValuesSteps(z, len),
  ];
  const n = nodes.map((a) => a.length) as [number, number, number];
  const total = n[0] * n[1] * n[2];
  if (len < total) return none('over-specified');
  // Strictly monotonic along each axis, in its direction (Plotly checks each cell's corner).
  const [fast, mid, slow] = order as [Axis, Axis, Axis];
  const stride = [0, 0, 0];
  stride[fast] = 1;
  stride[mid] = n[fast];
  stride[slow] = n[fast] * n[mid];
  const [sx, sy, sz] = stride as [number, number, number];
  const [nx, ny, nz] = n;
  const [cx, cy, cz] = cols;
  const [dx, dy, dz] = reversed.map((r) => (r ? -1 : 1)) as [number, number, number];
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        if (++work % CALC_CHUNK === 0) yield;
        // Index in the input of node (i, j, k), each axis counted along its direction.
        const at = i * sx + j * sy + k * sz;
        if (i + 1 < nx && !(cx[at]! * dx < cx[at + sx]! * dx)) return none('arbitrary');
        if (j + 1 < ny && !(cy[at]! * dy < cy[at + sy]! * dy)) return none('arbitrary');
        if (k + 1 < nz && !(cz[at]! * dz < cz[at + sz]! * dz)) return none('arbitrary');
      }
    }
  }
  // Reorder the vectors x fastest, ascending coordinates.
  const gu = new Float64Array(total);
  const gv = new Float64Array(total);
  const gw = new Float64Array(total);
  // Input index of ascending node (i, j, k): `base + i · ax + j · ay + k · az`.
  const [ax, ay, az] = [dx * sx, dy * sy, dz * sz];
  const base =
    (dx < 0 ? (nx - 1) * sx : 0) + (dy < 0 ? (ny - 1) * sy : 0) + (dz < 0 ? (nz - 1) * sz : 0);
  let to = 0;
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++, to++) {
        if (++work % CALC_CHUNK === 0) yield;
        const at = base + i * ax + j * ay + k * az;
        gu[to] = u[at]!;
        gv[to] = v[at]!;
        gw[to] = w[at]!;
      }
    }
  }
  return { grid: { xs: nodes[0], ys: nodes[1], zs: nodes[2], u: gu, v: gv, w: gw }, fill };
}
