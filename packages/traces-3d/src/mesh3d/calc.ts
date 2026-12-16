/**
 * `mesh3d` calc (plan E14.4): vertices in linear coordinates and the triangles, as plotly.js
 * `mesh3d/convert.js` builds them: explicit `i` / `j` / `k` (rounded; the whole trace is dropped
 * when their lengths differ or one is out of range), or derived from the vertices by `alphahull`
 * (`triangulate.ts`) in Plotly's scaled coordinates — each axis divided by its data span
 * (Plotly's scene `dataScale`; here the trace's own span, which is the same for a scene with one
 * trace).
 */
import { isArrayLike, type FullTrace } from '@mk7s/holochart-core';
import type { CalcContext } from '@mk7s/holochart-runtime';
import { sceneExtent, sceneScales } from '../scene/axes.ts';
import type { SceneCalc } from '../scene/layout.ts';
import { sceneOf } from '../scene/layout-defaults.ts';

/** @experimental */
export interface Mesh3dCalc extends SceneCalc {
  /** Vertices, linear coordinates. */
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly z: Float64Array;
  /** Number of vertices. */
  readonly count: number;
  /** Three vertex indices per triangle. */
  readonly triangles: Uint32Array;
  /** Plotly's `dataScale`: 1 / the data span per axis (1 for no span). */
  readonly dataScale: readonly [number, number, number];
}

/** Rounded indices (Plotly `toRoundIndex`), or null when one is out of range. */
export function roundIndices(list: ArrayLike<unknown>, count: number): Int32Array | null {
  const out = new Int32Array(list.length);
  for (let m = 0; m < list.length; m++) {
    const v = Number(list[m]);
    // Plotly's `hasValidIndices`: (-0.5, count - 0.5), so -0.49 rounds to 0.
    if (!(v > -0.5 && v < count - 0.5)) return null;
    out[m] = Math.round(v);
  }
  return out;
}

/** Triangles from `i`, `j`, `k`, or null when they are invalid (Plotly draws nothing then). */
export function explicitTriangles(
  i: ArrayLike<unknown>,
  j: ArrayLike<unknown>,
  k: ArrayLike<unknown>,
  count: number,
): Uint32Array | null {
  if (i.length !== j.length || j.length !== k.length) return null;
  const a = roundIndices(i, count);
  const b = roundIndices(j, count);
  const c = roundIndices(k, count);
  if (!a || !b || !c) return null;
  const out = new Uint32Array(a.length * 3);
  for (let m = 0; m < a.length; m++) {
    out[m * 3] = a[m]!;
    out[m * 3 + 1] = b[m]!;
    out[m * 3 + 2] = c[m]!;
  }
  return out;
}

type Derive = typeof import('./triangulate.ts').derivedTriangles;
let derive: Derive | undefined;

/** The `mesh3d` calc. */
export function calcMesh3d(trace: FullTrace, ctx: CalcContext): Mesh3dCalc | Promise<Mesh3dCalc> {
  const s = sceneScales(ctx.fullLayout, sceneOf(trace));
  const col = (k: string): ArrayLike<unknown> =>
    isArrayLike(trace[k]) ? (trace[k] as ArrayLike<unknown>) : [];
  const x = s.x.d2lArray(col('x'));
  const y = s.y.d2lArray(col('y'));
  const z = s.z.d2lArray(col('z'));
  const count = Math.min(x.length, y.length, z.length);
  const extents = [sceneExtent(x), sceneExtent(y), sceneExtent(z)] as const;
  const dataScale = extents.map((e) => (e && e[1] > e[0] ? 1 / (e[1] - e[0]) : 1)) as [
    number,
    number,
    number,
  ];
  const result = (triangles: Uint32Array | null): Mesh3dCalc => ({
    x,
    y,
    z,
    count,
    dataScale,
    triangles: triangles ?? new Uint32Array(0),
    sceneExtremes: triangles ? { x: extents[0], y: extents[1], z: extents[2] } : {},
  });
  if (isArrayLike(trace['i']) && isArrayLike(trace['j']) && isArrayLike(trace['k'])) {
    return result(explicitTriangles(col('i'), col('j'), col('k'), count));
  }
  const infer = (triangulate: Derive): Mesh3dCalc => {
    ctx.signal?.throwIfAborted();
    const scaled = [x, y, z].map((v, a) =>
      Float64Array.from(v.subarray(0, count), (u) => u * dataScale[a]!),
    ) as [Float64Array, Float64Array, Float64Array];
    const alphahull = Number(trace['alphahull']);
    return result(
      triangulate(
        Number.isFinite(alphahull) ? alphahull : -1,
        (trace['delaunayaxis'] ?? 'z') as 'x' | 'y' | 'z',
        scaled,
      ),
    );
  };
  return derive
    ? infer(derive)
    : import('./triangulate.ts').then((m) => infer((derive = m.derivedTriangles)));
}
