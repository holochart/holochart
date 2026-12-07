import { PointIndex } from '@mk7s/holochart-render';
import type { GraphCalc } from './calc.ts';
import { frameOf } from './frame.ts';
import { graphSpatialCache } from './spatial.ts';
import { graphSpatialInWorker } from '../worker/client.ts';

/** Worker-only orchestration stays with the lazy client; native charts need only the guard. */
export async function prepareGraphSpatial(calc: GraphCalc, signal: AbortSignal): Promise<void> {
  while (true) {
    signal.throwIfAborted();
    const frame = frameOf(calc);
    const result = await graphSpatialInWorker(
      {
        x: frame.x,
        y: frame.y,
        hidden: frame.hidden,
        halfWidth: calc.model.halfWidth,
        halfHeight: calc.model.halfHeight,
      },
      signal,
    );
    signal.throwIfAborted();
    if (frameOf(calc).stamp !== frame.stamp) continue;
    const index = new PointIndex(frame.x, frame.y, { prepared: result.points });
    graphSpatialCache.set(calc, { index, maxHalf: result.maxHalf, stamp: frame.stamp });
    return;
  }
}
