import type { SceneClip } from '../scene/clip.ts';

type Columns = { x: ArrayLike<number>; y: ArrayLike<number>; z: ArrayLike<number> };

/** Clip isoSegments' independent pairs to the axis box, keeping a gap between every pair. */
export function clipContour(line: Columns, clip: SceneClip): Columns {
  const input = [line.x, line.y, line.z];
  const output: number[][] = [[], [], []];
  for (let i = 0; i + 1 < line.x.length; i += 3) {
    let enter = 0;
    let exit = 1;
    for (let axis = 0; axis < 3; axis++) {
      const a = input[axis]![i]!;
      const b = input[axis]![i + 1]!;
      if (!Number.isFinite(a) || !Number.isFinite(b)) {
        exit = -1;
        break;
      }
      const delta = b - a;
      if (delta === 0) {
        if (a < clip.min[axis]! || a > clip.max[axis]!) {
          exit = -1;
          break;
        }
      } else {
        const lo = (clip.min[axis]! - a) / delta;
        const hi = (clip.max[axis]! - a) / delta;
        enter = Math.max(enter, Math.min(lo, hi));
        exit = Math.min(exit, Math.max(lo, hi));
      }
    }
    if (enter > exit) continue;
    for (let axis = 0; axis < 3; axis++) {
      const a = input[axis]![i]!;
      const delta = input[axis]![i + 1]! - a;
      output[axis]!.push(a + enter * delta, a + exit * delta, NaN);
    }
  }
  return {
    x: Float64Array.from(output[0]!),
    y: Float64Array.from(output[1]!),
    z: Float64Array.from(output[2]!),
  };
}
