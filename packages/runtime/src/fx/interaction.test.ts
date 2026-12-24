// @vitest-environment jsdom
import {
  installInteractionHarness,
  chart,
  DOTS,
  record,
  fire,
  cx,
  cy,
  frame,
  labels,
} from '../__testing__/interaction.ts';
import { describe, it, expect } from 'vitest';

installInteractionHarness();

describe('hover', () => {
  it('emits hover with Plotly-shaped points once per change, then unhover', async () => {
    const c = await chart([{ ...DOTS, customdata: ['a', 'b', 'c'] }]);
    const log = record(c, 'hover', 'unhover');
    fire(c, 'pointermove', cx(5) + 3, cy(50) - 2);
    expect(log).toHaveLength(0); // throttled to the next frame
    frame();
    expect(log).toHaveLength(1);
    const e = log[0]?.payload as { points: Record<string, unknown>[]; xvals: unknown[] };
    expect(e.points).toHaveLength(1);
    expect(e.points[0]).toMatchObject({
      curveNumber: 0,
      pointNumber: 1,
      pointIndex: 1,
      x: 5,
      y: 50,
      customdata: 'b',
      bbox: { x0: cx(5), y0: cy(50) },
    });
    expect(e.points[0]?.['data']).toBe(c.data[0]);
    expect(e.points[0]?.['fullData']).toBe(c.fullData[0]);
    expect(Number(e.xvals[0])).toBeCloseTo(5 + 3 / 58);
    expect(labels(c)).toEqual(['(5, 50)']);

    // Same point: no new event, no DOM churn.
    fire(c, 'pointermove', cx(5) + 1, cy(50));
    frame();
    expect(log).toHaveLength(1);

    // Beyond hoverdistance (20 px): unhover.
    fire(c, 'pointermove', cx(2.5), cy(50));
    frame();
    expect(log.map((l) => l.name)).toEqual(['hover', 'unhover']);
    expect((log[1]?.payload as typeof e).points).toEqual(e.points);
    expect(labels(c)).toEqual([]);

    // Leaving the chart sends them too.
    fire(c, 'pointermove', cx(10), cy(100));
    frame();
    fire(c, 'pointerleave', -5, -5);
    expect(log.at(-1)).toMatchObject({
      name: 'unhover',
      payload: { points: [{ pointNumber: 2 }] },
    });
  });

  it('only resolves the latest pointer position of a frame', async () => {
    const c = await chart([DOTS]);
    const log = record(c, 'hover');
    fire(c, 'pointermove', cx(0), cy(0));
    fire(c, 'pointermove', cx(5), cy(50));
    fire(c, 'pointermove', cx(10), cy(100));
    frame();
    expect(log).toHaveLength(1);
    expect((log[0]?.payload as { points: { pointNumber: number }[] }).points[0]?.pointNumber).toBe(
      2,
    );
  });

  it('respects hovermode false and hoverinfo skip', async () => {
    const c = await chart([DOTS], { hovermode: false });
    const log = record(c, 'hover');
    fire(c, 'pointermove', cx(5), cy(50));
    frame();
    expect(log).toHaveLength(0);
    await c.relayout({ hovermode: 'closest' });
    await c.restyle({ hoverinfo: 'skip' });
    fire(c, 'pointermove', cx(5), cy(50) + 1);
    frame();
    expect(log).toHaveLength(0);
  });

  it("'x' mode labels each trace and shows the x value on the axis", async () => {
    const c = await chart(
      [
        { ...DOTS, name: 'A' },
        { ...DOTS, y: [10, 20, 30], name: 'B' },
      ],
      { hovermode: 'x' },
    );
    const log = record(c, 'hover');
    fire(c, 'pointermove', cx(5) + 4, cy(90));
    frame();
    const points = (log[0]?.payload as { points: { curveNumber: number }[] }).points;
    expect(points.map((p) => p.curveNumber).sort()).toEqual([0, 1]);
    // Two traces: the name shows in the secondary box.
    expect(labels(c).sort()).toEqual(['20B', '50A']);
    const axisLabel = c.element.querySelector<HTMLElement>('.holochart-hoverlabel-axis');
    expect(axisLabel?.textContent).toBe('5');
  });

  it("'x unified' draws one box with a title and a row per trace", async () => {
    const c = await chart(
      [
        { ...DOTS, name: 'A' },
        { ...DOTS, y: [10, 20, 30], name: 'B' },
      ],
      { hovermode: 'x unified' },
    );
    fire(c, 'pointermove', cx(10) - 2, cy(50));
    frame();
    const box = c.element.querySelector<HTMLElement>('.holochart-hoverlabel-unified');
    expect(box?.style.display).toBe('block');
    const rows = [...(box?.querySelectorAll('.holochart-hoverlabel-row') ?? [])];
    expect(rows.map((r) => r.textContent)).toEqual(['A : 100', 'B : 30']);
    expect(box?.firstElementChild?.textContent).toBe('10');
  });

  it('formats hovertemplate with axis labels, formats, customdata and <extra>', async () => {
    const c = await chart([
      {
        ...DOTS,
        name: 'dots',
        customdata: [['p'], ['q'], ['r']],
        hovertemplate: '<b>%{customdata[0]}</b>: %{y:.1f}<extra>%{fullData.name}!</extra>',
      },
    ]);
    fire(c, 'pointermove', cx(5), cy(50));
    frame();
    const label = c.element.querySelector<HTMLElement>('.holochart-hoverlabel');
    expect(label?.querySelector('b')?.textContent).toBe('q');
    expect(labels(c)).toEqual(['q: 50.0dots!']);
  });

  it('applies hoverlabel styles from the trace over the layout', async () => {
    const c = await chart([{ ...DOTS, hoverlabel: { bgcolor: 'rgb(0, 0, 0)' } }], {
      hoverlabel: { bordercolor: 'rgb(255, 0, 0)', font: { size: 17 } },
    });
    fire(c, 'pointermove', cx(5), cy(50));
    frame();
    const body = c.element.querySelector<HTMLElement>('.holochart-hoverlabel-text');
    expect(body?.style.background).toBe('rgb(0, 0, 0)');
    expect(body?.style.borderColor).toBe('rgb(255, 0, 0)');
    expect(body?.style.color).toBe('rgb(255, 255, 255)'); // contrast with the dark background
    expect(body?.style.fontSize).toBe('17px');
  });

  it('supports programmatic hover and unhover', async () => {
    const c = await chart([DOTS]);
    const log = record(c, 'hover', 'unhover');
    c.hover([{ curveNumber: 0, pointNumber: 2 }]);
    expect(log[0]?.name).toBe('hover');
    expect((log[0]?.payload as { points: { x: unknown }[] }).points[0]?.x).toBe(10);
    expect(labels(c)).toEqual(['(10, 100)']);
    c.unhover();
    expect(log.map((l) => l.name)).toEqual(['hover', 'unhover']);
    c.hover({ xval: 5, yval: 50 });
    expect((log[2]?.payload as { points: { pointNumber: number }[] }).points[0]?.pointNumber).toBe(
      1,
    );
  });

  it('unhovers when the pointer leaves the chart', async () => {
    const c = await chart([DOTS]);
    const log = record(c, 'unhover');
    fire(c, 'pointermove', cx(5), cy(50));
    frame();
    fire(c, 'pointerleave', cx(5), cy(50));
    expect(log).toHaveLength(1);
    expect(labels(c)).toEqual([]);
  });
});
