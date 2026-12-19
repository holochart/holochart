import { describe, expect, it } from 'vitest';
import type { FullTrace } from '@mk7s/holochart-core';
import { createCalcHandler, type CalcTaskResponse } from '@mk7s/holochart-runtime/worker';
import { computeContourMaybeAsync, type ContourWorkInput } from '../shared/contour/compute.ts';
import { contourComputeSteps } from './contour-task.ts';
import { contourFieldSteps } from '../shared/contour/field-steps.ts';
import { CONSTRAINT_OPERATIONS } from '../shared/contour-constraint.ts';
import { completeSteps } from '../shared/steps.ts';

function grid(n = 9): ContourWorkInput['grid'] {
  return {
    z: Float64Array.from({ length: n * n }, (_, k) =>
      k % 13 === 0 ? NaN : Math.sin(k % n) + Math.cos(Math.floor(k / n)),
    ),
    nx: n,
    ny: n,
    xc: Float64Array.from({ length: n }, (_, i) => (i * i) / 4),
    yc: Float64Array.from({ length: n }, (_, i) => i * 1.75),
  };
}
describe('worker contour-field arithmetic', () => {
  for (const coloring of ['fill', 'heatmap', 'lines', 'none'])
    for (const holes of [false, true]) {
      it(`matches native ${coloring} fields with holes=${holes}`, () => {
        const data = grid(),
          trace = {
            contours: { coloring },
            line: { smoothing: 0.8 },
            ncontours: 7,
          } as unknown as FullTrace;
        const result = completeSteps(contourComputeSteps({ grid: data, trace, holes }));
        expect(result).toEqual(computeContourMaybeAsync(data, trace, holes));
        expect(result.field.zFilled).not.toBe(data.z);
      });
    }
  for (const operation of CONSTRAINT_OPERATIONS) {
    it(`matches native constraint ${operation}`, () => {
      const data = grid(6),
        trace = {
          contours: { type: 'constraint', operation, value: [-0.5, 0.5] },
          line: { smoothing: 0.4 },
        } as unknown as FullTrace;
      expect(completeSteps(contourComputeSteps({ grid: data, trace, holes: true }))).toEqual(
        computeContourMaybeAsync(data, trace, true),
      );
    });
  }
  it('keeps supplied density extents while reporting the filled field extent separately', () => {
    const data = { ...grid(4), zExtent: [-100, 200] as const },
      trace = { contours: { coloring: 'fill' } } as unknown as FullTrace;
    expect(completeSteps(contourComputeSteps({ grid: data, trace, holes: false }))).toEqual(
      computeContourMaybeAsync(data, trace, false),
    );
  });
  it('yields and cancels inside marching squares with no completed-field publication', async () => {
    const n = 100,
      raw = grid(n),
      z = Float64Array.from({ length: n * n }, (_, i) => Math.sin(i % n) * Math.cos(i / n));
    let entered!: () => void,
      release!: () => void,
      pauses = 0,
      cleaned = false;
    const sliced = new Promise<void>((resolve) => {
        entered = resolve;
      }),
      messages: CalcTaskResponse[] = [];
    const handler = createCalcHandler(
      {
        field: {
          *run() {
            try {
              return yield* contourFieldSteps({ ...raw, z, zExtent: [-1, 1] }, {
                ncontours: 10,
              } as unknown as FullTrace);
            } finally {
              cleaned = true;
            }
          },
        },
      },
      (message) => messages.push(message),
      {
        now: (() => {
          let t = 0;
          return () => t++;
        })(),
        pause: () =>
          ++pauses === 1
            ? Promise.resolve()
            : new Promise<void>((resolve) => {
                release = resolve;
                entered();
              }),
      },
    );
    const pending = handler.handle({ type: 'calc', id: 1, task: 'field', input: null, slice: 1 });
    await sliced;
    expect(messages).toEqual([]);
    await handler.handle({ type: 'cancel', id: 1 });
    release();
    await pending;
    expect(messages).toEqual([{ type: 'cancelled', id: 1 }]);
    expect(cleaned).toBe(true);
    expect(handler.active).toBe(0);
  });
});
