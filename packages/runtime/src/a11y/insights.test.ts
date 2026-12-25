// @vitest-environment jsdom
/** Structured insight (backlogv3 V3-AG8): `traceFacts` per kind, and `chart.insights()`. */
import { afterEach, describe, expect, it } from 'vitest';
import { createChart, type Chart } from '../chart.ts';
import type { DescribeContext, TraceModule } from '../contracts.ts';
import { drawnPipeline } from '../__testing__/pipeline.ts';
import { insights } from '../pipeline/insights.ts';
import { createDotsModule, createLog, setup, type DotsCalc } from '../__testing__/fakes.ts';
import { traceFacts } from './insights.ts';
import { preloadInteractions } from '../__testing__/interaction.ts';

preloadInteractions();

const fmt = (v: number): string => `<${v}>`;

describe('traceFacts', () => {
  it('gives a joined series its trend, extremes and mean', () => {
    const facts = traceFacts({
      kind: 'series',
      length: 4,
      x: [0, 1, 2, 3],
      y: [10, 60, NaN, 40],
      joined: true,
      formatX: fmt,
      formatY: fmt,
    });
    expect(facts).toMatchObject({
      kind: 'series',
      points: 3,
      trend: {
        direction: 'rises',
        first: { index: 0, y: 10, yText: '<10>' },
        last: { index: 3, y: 40, xText: '<3>' },
        change: 3,
      },
      max: { index: 1, y: 60 },
      min: { index: 0, y: 10 },
      mean: { value: 110 / 3 },
    });
    expect(JSON.parse(JSON.stringify(facts))).toEqual(facts);
  });

  it('gives a scatter cloud a correlation instead of a trend', () => {
    const facts = traceFacts({
      kind: 'series',
      length: 4,
      x: [3, 1, 2, 0],
      y: [3, 1, 2, 0],
      joined: false,
      formatX: fmt,
      formatY: fmt,
    });
    expect(facts.kind === 'series' && facts.trend).toBe(undefined);
    expect(facts).toMatchObject({ correlation: 1 });
  });

  it('lists the largest shares first, without shares when a part is negative', () => {
    const shares = (values: number[]) =>
      traceFacts({
        kind: 'shares',
        length: values.length,
        values,
        label: (i) => `p${i}`,
        part: 'slice',
        formatValue: fmt,
      });
    expect(shares([1, 3, 0, 4])).toMatchObject({
      count: 4,
      total: { value: 8, text: '<8>' },
      parts: [
        { label: 'p3', share: 0.5 },
        { label: 'p1', share: 0.375 },
        { label: 'p0' },
        { label: 'p2' },
      ],
    });
    const mixed = shares([2, -1]);
    expect(mixed.kind === 'shares' && mixed.parts.every((p) => p.share === undefined)).toBe(true);
  });

  it('summarizes bins, boxes, grids, prices and single values', () => {
    expect(
      traceFacts({
        kind: 'bins',
        length: 4,
        start: [0, 1, 2, 3],
        end: [1, 2, 3, 4],
        values: [1, 5, 3, 1],
        formatPosition: fmt,
        formatValue: fmt,
      }),
    ).toMatchObject({ bins: 4, total: 10, mode: { start: { value: 1 }, count: { value: 5 } } });
    expect(
      traceFacts({
        kind: 'boxes',
        length: 2,
        label: (i) => `g${i}`,
        min: [0, 1],
        q1: [1, 2],
        median: [2, NaN],
        q3: [3, 4],
        max: [4, 5],
        formatValue: fmt,
      }),
    ).toEqual({
      kind: 'boxes',
      boxes: [
        {
          label: 'g0',
          min: { value: 0, text: '<0>' },
          q1: { value: 1, text: '<1>' },
          median: { value: 2, text: '<2>' },
          q3: { value: 3, text: '<3>' },
          max: { value: 4, text: '<4>' },
        },
      ],
    });
    expect(
      traceFacts({
        kind: 'grid',
        nx: 2,
        ny: 2,
        z: [1, 9, NaN, -3],
        xText: (i) => `c${i}`,
        yText: (j) => `r${j}`,
        formatValue: fmt,
      }),
    ).toMatchObject({
      cells: 3,
      max: { column: 'c1', row: 'r0', value: 9 },
      min: { column: 'c1', row: 'r1', value: -3 },
    });
    expect(
      traceFacts({
        kind: 'prices',
        points: [0, 1],
        x: [0, 1],
        open: [10, 12],
        high: [13, 15],
        low: [9, 11],
        close: [12, 14],
        formatX: fmt,
        formatY: fmt,
      }),
    ).toMatchObject({ points: 2, change: 0.4, high: { x: '<1>', value: { value: 15 } } });
    expect(traceFacts({ kind: 'value', value: 120, reference: 100, formatValue: fmt })).toEqual({
      kind: 'value',
      value: { value: 120, text: '<120>' },
      reference: { value: 100, text: '<100>' },
      change: 0.2,
    });
  });
});

describe('chart.insights()', () => {
  let charts: Chart[] = [];
  afterEach(() => {
    for (const c of charts) c.destroy();
    charts = [];
  });

  function seriesModule(): TraceModule<DotsCalc> {
    const base = createDotsModule(createLog());
    return {
      ...base,
      type: 'series',
      describe(ctx: DescribeContext<DotsCalc>) {
        return {
          summary: 'A series.',
          insight: {
            kind: 'series',
            length: ctx.calc.x.length,
            x: ctx.calc.x,
            y: ctx.calc.y,
            joined: true,
            formatX: String,
            formatY: String,
          },
        };
      },
    };
  }

  it('returns each shown trace and the view, as JSON', async () => {
    const s = setup({ width: 640, height: 400 });
    s.registry.register(seriesModule());
    const c = createChart(
      s.container,
      {
        data: [
          { type: 'series', name: 'Rev', x: [0, 5, 10], y: [10, 60, 40], selectedpoints: [1] },
          { type: 'series', name: 'Cost', x: [0, 10], y: [5, 6], visible: 'legendonly' },
        ],
        layout: { xaxis: { title: { text: 'Day' }, range: [0, 10] } },
      },
      s.options,
    );
    charts.push(c);
    await c.ready;
    c.hover([{ curveNumber: 0, pointNumber: 1 }]);
    const got = await c.insights();
    expect(got?.traces).toHaveLength(1);
    expect(got?.traces[0]).toMatchObject({
      trace: 0,
      name: 'Rev',
      type: 'series',
      kind: 'series',
      trend: { direction: 'rises' },
      max: { y: 60, xText: '5' },
    });
    expect(got?.view.hiddenTraces).toEqual([{ trace: 1, name: 'Cost' }]);
    expect(got?.view.axes.find((a) => a.id === 'x')).toMatchObject({
      title: 'Day',
      range: [0, 10],
    });
    expect(got?.view.selected).toEqual([{ trace: 0, points: [1] }]);
    expect(got?.view.hovered).toEqual([{ trace: 0, point: 1, x: 5, y: 60 }]);
    expect(JSON.parse(JSON.stringify(got))).toEqual(got);
    s.container.remove();
  });

  it('is undefined before the first draw', async () => {
    const s = setup({ width: 640, height: 400 });
    const c = createChart(s.container, { data: [] }, s.options);
    charts.push(c);
    expect(c.description).toBe(undefined);
    await c.ready;
    expect((await c.insights())?.traces).toEqual([]);
    s.container.remove();
  });

  it('leaves incomplete axis ranges out of the view', async () => {
    const { container, state } = drawnPipeline({ data: [{ type: 'dots', x: [1], y: [2] }] });
    const x = state.axes.get('x')!;
    x.full = { ...x.full, range: [NaN, 2] };
    await expect(insights(state, [])).resolves.toMatchObject({ view: { axes: [{ id: 'y' }] } });
    state.root?.destroy();
    container.remove();
  });

  it('keeps indexed z-only hover values and ignores traces without calc data', async () => {
    const { container, state } = drawnPipeline({ data: [{ type: 'dots', x: [1], y: [2] }] });
    try {
      state.traces[0]!.hasCalc = false;
      const data = state.full!.fullData[0]!;
      const point = {
        data,
        fullData: data,
        curveNumber: 0,
        pointNumber: [1, 2] as const,
        pointIndex: [1, 2] as const,
        z: 17,
      };
      await expect(insights(state, [point])).resolves.toMatchObject({
        traces: [],
        view: { hovered: [{ trace: 0, point: [1, 2], z: 17 }] },
      });
    } finally {
      state.root?.destroy();
      container.remove();
    }
  });
});
