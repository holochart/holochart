import { preparePointIndexSteps, type PreparedPointIndex } from '@mk7s/holochart-render/picking';
import type { CalcTask } from '@mk7s/holochart-runtime/worker';

export interface GraphSpatialInput {
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly hidden: Uint8Array;
  readonly halfWidth: Float64Array;
  readonly halfHeight: Float64Array;
}
export interface GraphSpatialSnapshot {
  readonly points: PreparedPointIndex;
  readonly maxHalf: number;
}
/** Originals survive worker loss; only the private prepared input crosses the boundary. */
export interface GraphSpatialEnvelope {
  readonly source: GraphSpatialInput;
  readonly prepared: GraphSpatialInput;
}
export function* graphSpatialSteps(
  input: GraphSpatialInput,
): Generator<void, GraphSpatialSnapshot, void> {
  const x = new Float64Array(input.x.length),
    y = new Float64Array(input.y.length);
  let maxHalf = 0;
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const hidden = input.hidden[i] === 1;
    if (i < x.length) x[i] = hidden ? NaN : input.x[i]!;
    if (i < y.length) y[i] = hidden ? NaN : input.y[i]!;
    if (!hidden) maxHalf = Math.max(maxHalf, input.halfWidth[i]!, input.halfHeight[i]!);
    if ((i + 1) % 4096 === 0) yield;
  }
  const points = yield* preparePointIndexSteps(x, y);
  return { points, maxHalf };
}
export const graphSpatialTasks: Readonly<Record<string, CalcTask>> = {
  'graph-spatial': {
    run(value) {
      const input = value as GraphSpatialInput | GraphSpatialEnvelope;
      return graphSpatialSteps('source' in input ? input.source : input);
    },
  },
};
