import { describe, expect, it, vi } from 'vitest';
import type { SpatialInput, SpatialSnapshot } from '../worker/task.ts';
import type { ScatterCalc } from './calc.ts';

// The worker client, as the page would reach it: records what it is asked to index and answers
// with the same snapshot the worker computes.
const requests: SpatialInput[] = [];
vi.mock('../worker/client.ts', async () => {
  const { spatialSteps } = await import('../worker/task.ts');
  return {
    spatialInWorker: async (input: SpatialInput): Promise<SpatialSnapshot> => {
      requests.push(input);
      const steps = spatialSteps(input);
      for (;;) {
        const step = steps.next();
        if (step.done) return step.value;
      }
    },
  };
});

const { BACKGROUND_INDEX_MIN, backgroundIndex, spatialForHover } = await import('./spatial.ts');

function grid(n: number): ScatterCalc {
  const x = Float64Array.from({ length: n }, (_, i) => i % 1000);
  const y = Float64Array.from({ length: n }, (_, i) => Math.floor(i / 1000));
  return { x, y, markerSize: 6, length: n } as unknown as ScatterCalc;
}

describe('hover index of a huge trace (ADR-031)', () => {
  it('is built by the worker client, with no config.worker involved', async () => {
    const calc = grid(BACKGROUND_INDEX_MIN);
    expect(spatialForHover(calc)).toBeUndefined();
    // A second hover while the build runs starts no second build.
    expect(spatialForHover(calc)).toBeUndefined();
    await backgroundIndex(calc);
    expect(requests).toHaveLength(1);
    expect(requests[0]!.x).toBe(calc.x);
    expect(requests[0]!.y).toBe(calc.y);
    const index = spatialForHover(calc);
    expect(index?.x).toBe(calc.x);
    expect(index?.bounds).toEqual([0, 0, 999, 999]);
  });

  it('rebuilds when the calc swaps its arrays during a build', async () => {
    const calc = grid(BACKGROUND_INDEX_MIN);
    expect(spatialForHover(calc)).toBeUndefined();
    const first = backgroundIndex(calc);
    // Stacking swaps the calc's arrays in place while the worker builds.
    const swapped = Float64Array.from(calc.x, (v) => v + 1);
    (calc as { x: Float64Array }).x = swapped;
    await first;
    // The stale index was not adopted, and hover starts a build for the new arrays.
    expect(spatialForHover(calc)).toBeUndefined();
    const second = backgroundIndex(calc);
    expect(second).not.toBe(first);
    await second;
    const index = spatialForHover(calc);
    expect(index?.x).toBe(swapped);
    expect(index?.bounds).toEqual([1, 0, 1000, 999]);
  });

  it('keeps small traces on the synchronous first-hover build', () => {
    requests.length = 0;
    const calc = grid(10_000);
    expect(spatialForHover(calc)?.x).toBe(calc.x);
    expect(requests).toHaveLength(0);
  });
});
