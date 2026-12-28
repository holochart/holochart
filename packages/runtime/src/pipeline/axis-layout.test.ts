// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import type { AxisExtremes, FullLayout } from '@mk7s/holochart-core';
import type { Primitive } from '@mk7s/holochart-render';
import { createChart, exportChartState } from '../chart.ts';
import { setup } from '../__testing__/fakes.ts';
import { drawnPipeline, pipeline } from '../__testing__/pipeline.ts';
import { coverRange } from './axis-constraints.ts';
import {
  autorange,
  componentExtremes,
  constrain,
  constraintGroupsOf,
  prepareAxisConstraints,
  leastTickStep,
  linked,
  mainSubplotIds,
  matchGroupsOf,
  placeSubplots,
} from './axis-layout.ts';
import { unmount } from './mount.ts';

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  document.body.replaceChildren();
});

describe('leastTickStep', () => {
  const at = (...all: ([number, number] | undefined)[]) =>
    leastTickStep(
      'linear',
      all.map((positions) => ({ min: [], max: [], positions }) as AxisExtremes),
    );

  it('takes the finest step whose ticks reach every position', () => {
    expect(at([2, 0])).toEqual([2, 0]);
    expect(at(undefined, [2, 0], [1, 1])).toEqual([1, 1]);
    expect(at([1, 0], [2, 4])).toEqual([1, 0]);
  });

  it('gives up when positions do not line up', () => {
    expect(at([2, 0], [2, 1])).toBeUndefined();
    expect(at([2, 0], [3, 0])).toBeUndefined();
    expect(at([2, 0], [NaN, NaN])).toBeUndefined();
    expect(leastTickStep('log', [{ min: [], max: [], positions: [1, 0] }])).toBeUndefined();
  });
});

describe('axis layout stage', () => {
  it.each([
    [2, 8],
    [8, 2],
  ])('keeps the inside range [%s, %s] clear of the anchored tick labels', async (start, end) => {
    const t = setup({
      width: 640,
      height: 400,
      components: [{ name: 'axes', insideLabelDepth: () => 24 }],
    });
    const layout = {
      xaxis: { insiderange: [start, end] },
      yaxis: { ticklabelposition: 'inside' as const },
    };
    const chart = createChart(
      t.container,
      { data: [{ type: 'dots', x: [2, 8], y: [0, 1] }], layout },
      t.options,
    );
    cleanups.push(() => chart.destroy());
    await chart.ready;
    const scale = chart.axes.get('x')!.scale;
    expect(scale.l2p(start)).toBeCloseTo(24);
    expect(scale.l2p(end)).toBeCloseTo(scale.length);
    expect(chart.layout['xaxis']).toEqual(layout.xaxis);

    await chart.relayout({ 'yaxis.side': 'right' });
    expect(scale.l2p(start)).toBeCloseTo(0);
    expect(scale.l2p(end)).toBeCloseTo(scale.length - 24);

    await chart.relayout({ 'xaxis.range': [1, 9] });
    expect(scale.range).toEqual([1, 9]);
  });

  it.each([undefined, 0, 1000])('keeps a usable range with label depth %s', async (depth) => {
    const t = setup({
      width: 640,
      height: 400,
      ...(depth === undefined
        ? {}
        : { components: [{ name: 'axes', insideLabelDepth: () => depth }] }),
    });
    const chart = createChart(
      t.container,
      {
        data: [{ type: 'dots', x: [2, 8], y: [0, 1] }],
        layout: { xaxis: { insiderange: [2, 8] }, yaxis: { ticklabelposition: 'inside' } },
      },
      t.options,
    );
    cleanups.push(() => chart.destroy());
    await chart.ready;
    expect(chart.axes.get('x')!.scale.range).toEqual([2, 8]);
  });

  it('respects an upper limit on a y inside range and preserves matching ranges', async () => {
    const t = setup({
      width: 640,
      height: 400,
      components: [{ name: 'axes', insideLabelDepth: () => 24 }],
    });
    const chart = createChart(
      t.container,
      {
        data: [{ type: 'dots', x: [0, 1], y: [2, 8] }],
        layout: {
          yaxis: { insiderange: [2, 8], maxallowed: 8.1 },
          yaxis2: {},
          xaxis: { side: 'top', ticklabelposition: 'inside' },
        },
      },
      t.options,
    );
    cleanups.push(() => chart.destroy());
    await chart.ready;
    expect(chart.axes.get('y')!.scale.range).toEqual([2, 8.1]);
    await chart.relayout({ 'yaxis.matches': 'y2' });
    const matched = [...chart.axes.get('y')!.scale.range];
    expect(chart.axes.get('y2')!.scale.range).toEqual(matched);
    const requested = new Map<string, [number, number]>([['y', [4, 6]]]);
    const preview = linked(exportChartState(chart)!, requested);
    expect(preview.get('y2')).toEqual([4, 6]);
    expect([...requested]).toEqual([['y', [4, 6]]]);
    await chart.relayout({ 'yaxis.insiderange': null });
    expect(chart.axes.get('y')!.scale.range).toEqual(matched);
  });

  it('covers linked ranges in their original direction and handles empty or nonfinite ranges', () => {
    expect(
      coverRange([
        [4, 1],
        [9, 3],
      ]),
    ).toEqual([9, 1]);
    expect(coverRange([])).toEqual([0, 1]);
    expect(coverRange([[NaN, 1]])).toEqual([NaN, 1]);
    expect(matchGroupsOf(undefined)).toEqual([]);
    expect(constraintGroupsOf(undefined)).toEqual([]);
    expect(matchGroupsOf({} as FullLayout)).toEqual([]);
    expect(constraintGroupsOf({} as FullLayout)).toEqual([]);
  });

  it('has no axis or component contributions before defaults', () => {
    const { state } = pipeline();
    expect(componentExtremes(state, [])).toEqual([]);
    expect(linked(state, new Map([['x', [0, 10]]])).get('x')).toEqual([0, 10]);
    expect(mainSubplotIds(['invalid'], state.axes)).toEqual(new Map());
  });

  it('ignores stale linked-axis groups and applies default constraint alignment on both axes', async () => {
    const { state } = drawnPipeline({ data: [{ type: 'dots', x: [0, 10], y: [0, 100] }] });
    cleanups.push(() => unmount(state));
    const full = state.full!.fullLayout;
    full['_axisMatchGroups'] = [{ missing: 1 }];
    full['_axisConstraintGroups'] = [{ x: 1, y: 1, missing: 1 }];
    await prepareAxisConstraints(full);
    delete (state.axes.get('x')!.full as Record<string, unknown>)['constraintoward'];
    delete (state.axes.get('y')!.full as Record<string, unknown>)['constraintoward'];
    const ranges = new Map<string, [number, number]>([
      ['x', [0, 10]],
      ['y', [0, 100]],
    ]);
    expect(() => constrain(state, ranges, new Set(), true)).not.toThrow();
    expect(ranges.has('missing')).toBe(false);
    autorange(state, state.full!.fullData);
    expect(state.axes.get('x')!.scale.range.every(Number.isFinite)).toBe(true);
  });

  it('drops views and component references when their subplot disappears', () => {
    const { state } = drawnPipeline({ data: [{ type: 'dots', x: [0, 1], y: [0, 1] }] });
    cleanups.push(() => unmount(state));
    const viewport = state.subplots.get('xy')!.viewport;
    const p = {} as Primitive<unknown>;
    state.components.set('reference', {
      module: { name: 'reference' },
      view: undefined,
      primitives: new Map([[p, viewport]]),
    });
    state.full!.fullLayout._subplots.cartesian = ['invalid', 'x2y2'];
    placeSubplots(state, state.full!.fullLayout, state.margins, state.size);
    expect(state.subplots.size).toBe(0);
    expect(state.traces[0]!.view).toBeUndefined();
    expect(state.components.get('reference')!.primitives.size).toBe(0);
  });
});
