/**
 * The level set of a mesh's vertex field, for the hover contour (`hover-contour.ts`): the line
 * where the field, linear over every triangle, has one value.
 */

/** Vertices (linear coordinates) and three vertex indices per triangle. */
export interface TriangleMesh {
  readonly x: ArrayLike<number>;
  readonly y: ArrayLike<number>;
  readonly z: ArrayLike<number>;
  readonly triangles: ArrayLike<number>;
}

/**
 * The level set `field = level` through the mesh's triangles, as line segments (three entries per
 * segment: both ends and a NaN gap). Values within `tolerance` of the level lie on it: an edge
 * between two of them is part of the line, and a triangle of three has no line of its own
 * (extracted isosurfaces have nearly the same value at every vertex).
 */
export function isoSegments(
  mesh: TriangleMesh,
  field: ArrayLike<number>,
  level: number,
  tolerance = 0,
): { x: Float64Array; y: Float64Array; z: Float64Array } {
  const t = mesh.triangles;
  const xs: number[] = [];
  const ys: number[] = [];
  const zs: number[] = [];
  const signed = (v: number): number => {
    const d = field[v]! - level;
    return Math.abs(d) <= tolerance ? 0 : d;
  };
  const end = (a: number, b: number, s: number): void => {
    xs.push(mesh.x[a]! + s * (mesh.x[b]! - mesh.x[a]!));
    ys.push(mesh.y[a]! + s * (mesh.y[b]! - mesh.y[a]!));
    zs.push(mesh.z[a]! + s * (mesh.z[b]! - mesh.z[a]!));
  };
  for (let k = 0; k + 2 < t.length; k += 3) {
    let a = t[k]!;
    let b = t[k + 1]!;
    let c = t[k + 2]!;
    let fa = signed(a);
    let fb = signed(b);
    let fc = signed(c);
    // One side only (or a missing value): most triangles.
    if (!(Math.min(fa, fb, fc) <= 0 && Math.max(fa, fb, fc) >= 0)) continue;
    // Turn the triangle until `a` is alone on its side of the level: the line crosses its two edges
    // (at their other end, for a corner on the level).
    for (let turn = 0; turn < 3; turn++) {
      const alone = fa !== 0 && Math.sign(fb) !== Math.sign(fa) && Math.sign(fc) !== Math.sign(fa);
      if (alone) {
        end(a, b, fa / (fa - fb));
        end(a, c, fa / (fa - fc));
        xs.push(NaN);
        ys.push(NaN);
        zs.push(NaN);
        break;
      }
      [a, b, c] = [b, c, a];
      [fa, fb, fc] = [fb, fc, fa];
    }
  }
  return { x: Float64Array.from(xs), y: Float64Array.from(ys), z: Float64Array.from(zs) };
}
