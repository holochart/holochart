// @vitest-environment jsdom
import { scales } from '@mk7s/holochart-core';
import { describe, expect, it } from 'vitest';
import { createChart } from './chart.ts';
import { setup, type DotsCalc } from './__testing__/fakes.ts';

it('keeps plugin data ranges through zoom, relayout and streaming with GPU-linear calcdata', async () => {
  const stop = scales.register({
    type: 'cube-runtime-test',
    forward: (value) => value ** 3,
    inverse: Math.cbrt,
    ticks: () => [0, 2, 5, 10],
  });
  const t = setup({ width: 640, height: 400 });
  const chart = createChart(
    t.container,
    {
      data: [{ type: 'dots', x: [2, 5, 8], y: [1, 2, 3] }],
      layout: { xaxis: { type: 'cube-runtime-test', range: [0, 10] } },
    },
    t.options,
  );
  try {
    await chart.ready;
    const axis = chart.axes.get('x')!;
    expect(axis.type).toBe('cube-runtime-test');
    expect(axis.scale.range).toEqual([0, 1000]);
    expect((chart.getCalcdata(0) as DotsCalc).x).toEqual(Float64Array.of(8, 125, 512));
    expect(chart.fullLayout?.['xaxis']).toMatchObject({ range: [0, 10] });
    await chart.relayout({ 'xaxis.range': [2, 8] });
    expect(chart.axes.get('x')!.scale.range).toEqual([8, 512]);
    expect(chart.fullLayout?.['xaxis']).toMatchObject({ range: [2, 8] });
    expect(chart.axes.get('x')!.scale.p2d(0)).toBeCloseTo(2);
    await chart.relayout({ 'xaxis.rangebreaks': [{ bounds: [3, 5] }] });
    expect(chart.axes.get('x')!.scale.r2l(8)).toBe(414);
    expect(chart.axes.get('x')!.scale.d2l(4)).toBeNaN();
    expect(chart.fullLayout?.['xaxis']).toMatchObject({ range: [2, 8] });
    await chart.extendTraces({ x: [[9]], y: [[4]] }, [0]);
    expect([...(chart.getCalcdata(0) as DotsCalc).x]).toEqual([8, 27, 414, 631]);
  } finally {
    chart.destroy();
    stop();
  }
});

describe('new built-in numeric axes', () => {
  it.each(['symlog', 'sqrt', 'logit'])(
    'defaults and draws %s through the plugin boundary',
    async (type) => {
      const t = setup();
      const x = type === 'logit' ? [0.1, 0.5, 0.9] : [-4, 0, 9];
      const c = createChart(
        t.container,
        { data: [{ type: 'dots', x, y: [1, 2, 3] }], layout: { xaxis: { type } } },
        t.options,
      );
      try {
        await c.ready;
        expect(c.axes.get('x')!.type).toBe(type);
        expect([...(c.getCalcdata(0) as DotsCalc).x].every(Number.isFinite)).toBe(true);
      } finally {
        c.destroy();
      }
    },
  );
});
