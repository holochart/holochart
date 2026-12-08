import { describe, expect, it } from 'vitest';
import { createCalcHandler, type CalcTaskResponse } from '@mk7s/holochart-runtime/worker';
import { calcIso, isoRange } from '../isosurface/calc.ts';
import { isoPositions } from '../isosurface/positions.ts';
import { packVolume } from '../volume/raymarch.ts';
import { isoInput } from './input.ts';
import { isoCalcSteps, isoTasks } from './iso-task.ts';
import { completeSteps } from './steps.ts';
import { fixture, field } from './__testing__/fixture.ts';

describe('cooperative iso calc', () => {
  for (const order of ['xyz', 'xzy', 'yxz', 'yzx', 'zxy', 'zyx'])
    for (const descending of [false, true]) {
      it(`matches the native mesh and bounds for ${order}/${descending ? 'descending' : 'ascending'}`, () => {
        const { trace, ctx } = fixture({
          ...field(5, order, descending),
          isomin: 4,
          isomax: 13,
          surface: { count: 3, fill: 0.45, pattern: 'ABCDE' },
          spaceframe: { show: true, fill: 0.4 },
          slices: {
            x: { show: true, locations: [1, 2.5] },
            y: { show: true },
            z: { show: true, locations: [1.5] },
          },
        });
        const actual = completeSteps(isoCalcSteps(isoInput(trace, ctx, true)));
        const expected = calcIso(trace, ctx);
        expect(actual.calc).toEqual(expected);
        expect(actual.positions).toEqual(isoPositions(expected.mesh!));
        expect(actual.extent).toEqual(isoRange({ ...trace, isomin: undefined, isomax: undefined }));
        expect(new Uint8Array(actual.calc.mesh!.x.buffer)).toEqual(
          new Uint8Array(expected.mesh!.x.buffer),
        );
        expect(new Uint8Array(actual.calc.mesh!.triangles.buffer)).toEqual(
          new Uint8Array(expected.mesh!.triangles.buffer),
        );
      });
    }

  it('matches log, date and category conversions and slice locations', () => {
    const f = field(3);
    const x = Array.from(f.x, (v) => Date.UTC(2024, 0, v + 1));
    const y = Array.from(f.y, (v) => String(10 ** v));
    const z = Array.from(f.z, (v) => ['a', 'b', 'c'][v]);
    const { trace, ctx } = fixture(
      {
        ...f,
        x,
        y,
        z,
        slices: {
          x: { show: true, locations: ['2024-01-02'] },
          y: { show: true, locations: [10] },
        },
      },
      { scene: { xaxis: { type: 'date' }, yaxis: { type: 'log' }, zaxis: { type: 'category' } } },
    );
    expect(completeSteps(isoCalcSteps(isoInput(trace, ctx, true))).calc).toEqual(
      calcIso(trace, ctx),
    );
  });

  it('keeps full-column value extents when values extend beyond the grid', () => {
    const f = field(3),
      value = new Float32Array(f.value.length + 2);
    value.set(f.value);
    value.set([-100, 300], f.value.length);
    const { trace, ctx } = fixture({ ...f, value });
    const result = completeSteps(isoCalcSteps(isoInput(trace, ctx, true)));
    expect(result.calc).toEqual(calcIso(trace, ctx));
    expect(result.extent).toEqual([-100, 300]);
  });

  it('packs ray-marched volume bytes on the calc thread, in ascending axis order', () => {
    const { trace, ctx } = fixture({
      type: 'volume',
      render: 'raymarch',
      ...field(9, 'zyx', true),
    });
    const result = completeSteps(isoCalcSteps(isoInput(trace, ctx, false)));
    expect(result.calc).toEqual(calcIso(trace, ctx, false));
    expect(result.packed).toEqual(
      packVolume(result.calc.grid, [result.calc.grid.valueMin, result.calc.grid.valueMax]),
    );
    expect(result.calc.mesh).toBeNull();
  });

  it('cancels grid validation between bounded slices', async () => {
    const { trace, ctx } = fixture(field(25));
    const messages: CalcTaskResponse[] = [];
    let release!: () => void,
      pauses = 0;
    const handler = createCalcHandler(isoTasks, (response) => messages.push(response), {
      pause: () =>
        ++pauses === 1
          ? Promise.resolve()
          : new Promise((resolve) => {
              release = resolve;
            }),
    });
    const run = handler.handle({
      type: 'calc',
      id: 1,
      task: 'iso',
      input: isoInput(trace, ctx, true),
      slice: 0.001,
    });
    await Promise.resolve();
    expect(pauses).toBe(2);
    await handler.handle({ type: 'cancel', id: 1 });
    release();
    await run;
    expect(messages.map((m) => m.type)).toEqual(['cancelled']);
    expect(handler.active).toBe(0);
  });
});
