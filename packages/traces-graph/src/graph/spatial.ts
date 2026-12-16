import { PointIndex } from '@mk7s/holochart-render';
import type { GraphCalc } from './calc.ts';
import { frameOf, type GraphFrame } from './frame.ts';

interface Spatial {
  readonly index: PointIndex;
  readonly maxHalf: number;
  readonly stamp: number;
}
export const graphSpatialCache = new WeakMap<GraphCalc, Spatial>();
export function hasPreparedGraphSpatial(calc: GraphCalc, frame: GraphFrame): boolean {
  const hit = graphSpatialCache.get(calc);
  return hit?.stamp === frame.stamp && hit.index.built;
}
/** Native/default queries remain lazy, and animated frames invalidate by stamp. */
export function graphSpatial(calc: GraphCalc): Spatial {
  const frame = frameOf(calc);
  const hit = graphSpatialCache.get(calc);
  if (hit?.stamp === frame.stamp) return hit;
  let x = frame.x,
    y = frame.y,
    maxHalf = 0,
    copied = false;
  for (let i = 0; i < calc.length; i++) {
    if (frame.hidden[i] === 1) {
      if (!copied) {
        x = Float64Array.from(x);
        y = Float64Array.from(y);
        copied = true;
      }
      x[i] = y[i] = NaN;
      continue;
    }
    maxHalf = Math.max(maxHalf, calc.model.halfWidth[i]!, calc.model.halfHeight[i]!);
  }
  const result = { index: new PointIndex(x, y), maxHalf, stamp: frame.stamp };
  graphSpatialCache.set(calc, result);
  return result;
}
