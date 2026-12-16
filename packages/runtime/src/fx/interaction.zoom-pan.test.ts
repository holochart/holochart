// @vitest-environment jsdom
import {
  installInteractionHarness,
  chart,
  DOTS,
  record,
  drag,
  cx,
  cy,
  t,
  fire,
  frame,
  canvas,
} from '../__testing__/interaction.ts';
import { describe, it, expect, vi } from 'vitest';

installInteractionHarness();

describe('zoom and pan', () => {
  it('box zoom commits both ranges with one relayout (Plotly range[i] keys)', async () => {
    const c = await chart([DOTS]);
    const log = record(c, 'relayout', 'relayouting');
    await drag(c, [cx(2), cy(80)], [cx(4), cy(20)]);
    const relayout = log.filter((l) => l.name === 'relayout');
    expect(relayout).toHaveLength(1);
    const e = relayout[0]?.payload as Record<string, number>;
    expect(e['xaxis.range[0]']).toBeCloseTo(2);
    expect(e['xaxis.range[1]']).toBeCloseTo(4);
    expect(e['yaxis.range[0]']).toBeCloseTo(20);
    expect(e['yaxis.range[1]']).toBeCloseTo(80);
    expect(log.some((l) => l.name === 'relayouting')).toBe(false);
    expect(c.layout['xaxis']).toMatchObject({ autorange: false });
    // The zoom box is gone.
    const overlay = c.element.querySelector<SVGElement>('.holochart-dragoverlay');
    expect(overlay?.style.display).toBe('none');
  });

  it('a thin drag zooms one axis only', async () => {
    const c = await chart([DOTS]);
    await drag(c, [cx(2), cy(50)], [cx(6), cy(50) + 3]);
    const [x0, x1] = c.axes.get('x')?.scale.range ?? [];
    expect(x0).toBeCloseTo(2);
    expect(x1).toBeCloseTo(6);
    expect(c.axes.get('y')?.scale.range).toEqual([0, 100]);
  });

  it('pan previews transform-only updates with relayouting, then relayouts once', async () => {
    const c = await chart([DOTS], { dragmode: 'pan' });
    const log = record(c, 'relayout', 'relayouting');
    const calcs = t.log.calc.length;
    fire(c, 'pointerdown', cx(5), cy(50));
    fire(c, 'pointermove', cx(5) + 58, cy(50));
    frame();
    const preview = t.log.updates.at(-1)?.plan;
    expect(preview).toEqual({ calc: false, plot: false, style: false, transform: true });
    expect(log.map((l) => l.name)).toEqual(['relayouting']);
    const during = log[0]?.payload as Record<string, number>;
    expect(during['xaxis.range[0]']).toBeCloseTo(-1);
    fire(c, 'pointerup', cx(5) + 58, cy(50) - 32);
    await c.relayout({});
    expect(log.map((l) => l.name)).toEqual(['relayouting', 'relayouting', 'relayout']);
    const [x0, x1] = c.axes.get('x')?.scale.range ?? [];
    const [y0] = c.axes.get('y')?.scale.range ?? [];
    expect(x0).toBeCloseTo(-1);
    expect(x1).toBeCloseTo(9);
    expect(y0).toBeCloseTo(-10);
    expect(t.log.calc.length).toBe(calcs); // never recalculated
  });

  it('honors fixedrange and minallowed / maxallowed', async () => {
    const c = await chart([DOTS], {
      dragmode: 'pan',
      xaxis: { range: [0, 10], fixedrange: true },
      yaxis: { range: [0, 100], minallowed: -5 },
    });
    // Dragging up by half the height would show y in [-50, 50]; minallowed stops at -5.
    await drag(c, [cx(5), cy(50)], [cx(7), cy(100)]);
    expect(c.axes.get('x')?.scale.range).toEqual([0, 10]);
    const [y0, y1] = c.axes.get('y')?.scale.range ?? [];
    expect(y0).toBeCloseTo(-5);
    expect(y1).toBeCloseTo(95);
  });

  it('axis-end drags scale one end; axis-middle drags pan that axis', async () => {
    const c = await chart([DOTS]);
    // x axis strip, right end: drag the value 9 to where 10 was.
    await drag(c, [cx(9), 360], [cx(10), 360]);
    const [x0, x1] = c.axes.get('x')?.scale.range ?? [];
    expect(x0).toBeCloseTo(0);
    expect(x1).toBeCloseTo(9);
    // y axis strip, middle: pan y.
    await drag(c, [30, cy(50)], [30, cy(60)]);
    const [y0] = c.axes.get('y')?.scale.range ?? [];
    expect(y0).toBeCloseTo(-10);
  });

  it('scroll zoom (config.scrollZoom) zooms at the cursor and commits after the wheel rests', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const c = await chart([DOTS], {}, { scrollZoom: true });
    const log = record(c, 'relayout', 'relayouting');
    const wheel = new WheelEvent('wheel', {
      clientX: cx(5),
      clientY: cy(50),
      deltaY: -20,
      bubbles: true,
      cancelable: true,
    });
    canvas(c).dispatchEvent(wheel);
    expect(wheel.defaultPrevented).toBe(true);
    const [x0, x1] = c.axes.get('x')?.scale.range ?? [];
    const factor = Math.exp(-0.1);
    expect(x0).toBeCloseTo(5 - 5 * factor);
    expect(x1).toBeCloseTo(5 + 5 * factor);
    expect(log.map((l) => l.name)).toEqual(['relayouting']);
    vi.advanceTimersByTime(400);
    await c.relayout({});
    expect(log.map((l) => l.name)).toEqual(['relayouting', 'relayout']);
  });

  it('ignores the wheel without scrollZoom', async () => {
    const c = await chart([DOTS]);
    const wheel = new WheelEvent('wheel', { clientX: cx(5), clientY: cy(50), deltaY: -20 });
    canvas(c).dispatchEvent(wheel);
    expect(wheel.defaultPrevented).toBe(false);
    expect(c.axes.get('x')?.scale.range).toEqual([0, 10]);
  });

  it('exposes zoom / autoscale / resetAxes / setDragmode for the modebar', async () => {
    const c = await chart([DOTS]);
    await c.zoom(0.5);
    expect(c.axes.get('x')?.scale.range).toEqual([2.5, 7.5]);
    await c.resetAxes();
    expect(c.axes.get('x')?.scale.range).toEqual([0, 10]);
    await c.setDragmode('pan');
    expect(c.interaction.dragmode).toBe('pan');
    await c.autoscale();
    expect(c.layout['xaxis']).toMatchObject({ autorange: true });
  });
});
