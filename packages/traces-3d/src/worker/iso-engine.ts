import type { CalcScratch } from '@mk7s/holochart-runtime/worker';
import {
  prepareMeshGeometrySteps,
  type PreparedMeshGeometry,
} from '@mk7s/holochart-render/geometry';
import type { Vec3 } from '@mk7s/holochart-render';
import { isArrayLike, type Scale, type ScaleOptions } from '@mk7s/holochart-core/worker';
import type { IsoCalc } from '../isosurface/calc.ts';
import { emptyIsoGrid } from '../isosurface/grid.ts';
import { processIsoGridSteps } from '../isosurface/grid-steps.ts';
import { extractIsoMeshSteps } from '../isosurface/extract-steps.ts';
import { isoMeshOptions } from '../isosurface/prepare.ts';
import type { IsoInput, IsoAxis } from './input.ts';
import { packVolumeSteps } from './packing.ts';
import { isoPositionSteps } from './positions.ts';
import type { IsoPositions } from '../isosurface/positions.ts';
import { CALC_CHUNK } from './steps.ts';

export interface IsoResult {
  readonly calc: IsoCalc;
  readonly packed?: Uint8Array;
  readonly positions?: IsoPositions;
  readonly geometry?: PreparedMeshGeometry;
  readonly extent: readonly [number, number] | undefined;
}

/** Numeric typed coordinates on a linear axis keep their precision and layout. */
function* column(scale: Scale, raw: unknown): Generator<void, ArrayLike<number>, void> {
  const values = isArrayLike(raw) ? raw : [];
  if (ArrayBuffer.isView(values) && scale.type === 'linear' && !scale.breaks)
    return values as unknown as ArrayLike<number>;
  const out = new Float64Array(values.length);
  for (let i = 0; i < out.length; i += CALC_CHUNK) {
    const end = Math.min(out.length, i + CALC_CHUNK);
    const part = ArrayBuffer.isView(values)
      ? (values as Float64Array).subarray(i, end)
      : (Array.prototype.slice.call(values, i, end) as unknown[]);
    scale.d2lArray(part, out.subarray(i, end));
    yield;
  }
  return out;
}

function* values(raw: unknown): Generator<void, ArrayLike<number>, void> {
  if (ArrayBuffer.isView(raw) && !(raw instanceof DataView))
    return raw as unknown as ArrayLike<number>;
  const source = isArrayLike(raw) ? raw : [];
  const out = new Float64Array(source.length);
  for (let i = 0; i < out.length; i++) {
    const v = source[i];
    out[i] = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? +v : NaN;
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  return out;
}

export function* isoCalcSteps(
  input: IsoInput,
  createScale: (options: ScaleOptions) => Scale,
  scratch?: CalcScratch,
): Generator<void, IsoResult, void> {
  const trace = input.trace;
  const scales = {
    x: createScale(input.axes.x),
    y: createScale(input.axes.y),
    z: createScale(input.axes.z),
  };
  const x = yield* column(scales.x, trace['x']);
  const y = yield* column(scales.y, trace['y']);
  const z = yield* column(scales.z, trace['z']);
  const value = yield* values(trace['value']);
  const grid =
    x.length && y.length && z.length && value.length
      ? yield* processIsoGridSteps(x, y, z, value)
      : emptyIsoGrid();
  let lo = Infinity,
    hi = -Infinity;
  // The color range uses the full value column, including trailing values outside the grid.
  for (let i = 0; i < value.length; i++) {
    const v = value[i]!;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  const extent: [number, number] | undefined = lo <= hi ? [lo, hi] : undefined;
  const num = (v: unknown, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  const isomin = num(trace['isomin'], grid.valueMin),
    isomax = num(trace['isomax'], grid.valueMax);
  const locations: Record<string, number[]> = {};
  for (const axis of ['x', 'y', 'z'] as IsoAxis[]) {
    const slices = trace['slices'] as Record<string, { locations?: unknown }> | undefined;
    const converted = yield* column(scales[axis], slices?.[axis]?.locations);
    const list: number[] = [];
    for (let i = 0; i < converted.length; i++) {
      if (Number.isFinite(converted[i])) list.push(converted[i]!);
      if ((i + 1) % CALC_CHUNK === 0) yield;
    }
    locations[axis] = list;
  }
  const mesh =
    input.extract && grid.len > 0
      ? yield* extractIsoMeshSteps(
          grid,
          isoMeshOptions(trace, isomin, isomax, scales, locations),
          scratch,
        )
      : null;
  const span = (v: Float64Array) =>
    v.length > 1 && v[v.length - 1]! > v[0]! ? 1 / (v[v.length - 1]! - v[0]!) : 1;
  const box = (v: Float64Array): [number, number] | undefined =>
    v.length ? [v[0]!, v[v.length - 1]!] : undefined;
  const packed = !input.extract
    ? yield* packVolumeSteps(
        grid,
        grid.valueMin <= grid.valueMax ? [grid.valueMin, grid.valueMax] : [0, 1],
      )
    : undefined;
  const positions = mesh ? yield* isoPositionSteps(mesh) : undefined;
  const dataScale: Vec3 = [span(grid.xs), span(grid.ys), span(grid.zs)];
  const lighting = trace['lighting'] as Record<string, unknown> | undefined;
  const epsilon = (key: string, fallback: number) =>
    Math.min(1, Math.max(0, num(lighting?.[key], fallback)));
  const shading = trace['flatshading'] === false ? 'smooth' : 'flat';
  const geometry =
    mesh && positions
      ? yield* prepareMeshGeometrySteps({
          positions: positions.positions,
          indices: mesh.triangles,
          normalScale: dataScale,
          shading,
          expanded: shading === 'flat',
          faceEpsilon: epsilon('facenormalsepsilon', 1e-6),
          vertexEpsilon: epsilon('vertexnormalsepsilon', 1e-12),
          intensity: mesh.value,
        })
      : undefined;
  return {
    ...(geometry ? { geometry } : {}),
    ...(positions ? { positions } : {}),
    ...(packed ? { packed } : {}),
    extent,
    calc: {
      grid,
      isomin,
      isomax,
      mesh,
      dataScale,
      sceneExtremes: grid.len > 0 ? { x: box(grid.xs), y: box(grid.ys), z: box(grid.zs) } : {},
    },
  };
}
