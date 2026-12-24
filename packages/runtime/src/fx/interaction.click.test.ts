// @vitest-environment jsdom
import {
  installInteractionHarness,
  chart,
  DOTS,
  record,
  fire,
  cx,
  cy,
  t,
} from '../__testing__/interaction.ts';
import { describe, it, expect } from 'vitest';

installInteractionHarness();

describe('click and double-click', () => {
  it('emits click with the points under the pointer, and nothing on empty space', async () => {
    const c = await chart([DOTS]);
    const log = record(c, 'click');
    fire(c, 'pointerdown', cx(5), cy(50));
    fire(c, 'pointerup', cx(5) + 1, cy(50));
    expect(log).toHaveLength(1);
    expect((log[0]?.payload as { points: { pointNumber: number }[] }).points[0]?.pointNumber).toBe(
      1,
    );
    fire(c, 'pointerdown', cx(2.5), cy(25), { timeStamp: 10_000 } as PointerEventInit);
    fire(c, 'pointerup', cx(2.5), cy(25));
    expect(log).toHaveLength(1);
  });

  it('hovers the point after a click whose press came before the frame of the move', async () => {
    const c = await chart([DOTS]);
    const log = record(c, 'hover', 'click');
    fire(c, 'pointermove', cx(5), cy(50));
    fire(c, 'pointerdown', cx(5), cy(50));
    t.scheduler.step();
    expect(log).toEqual([]);
    fire(c, 'pointerup', cx(5), cy(50));
    t.scheduler.step();
    expect(log.map((l) => l.name)).toEqual(['click', 'hover']);
  });

  it('double-click resets a zoom and emits doubleclick', async () => {
    const c = await chart([DOTS]);
    await c.relayout({ 'xaxis.range': [2, 3] });
    const log = record(c, 'doubleclick', 'relayout');
    fire(c, 'pointerdown', cx(1), cy(1));
    fire(c, 'pointerup', cx(1), cy(1));
    fire(c, 'pointerdown', cx(1), cy(1));
    fire(c, 'pointerup', cx(1), cy(1));
    await c.relayout({});
    expect(log.map((l) => l.name)).toContain('doubleclick');
    expect(c.axes.get('x')?.scale.range).toEqual([0, 10]);
  });

  it('clickmode select selects the clicked point and clears on empty space', async () => {
    const c = await chart([DOTS], { clickmode: 'event+select' });
    const log = record(c, 'selected', 'deselect');
    fire(c, 'pointerdown', cx(5), cy(50));
    fire(c, 'pointerup', cx(5), cy(50));
    await c.relayout({});
    expect(log[0]?.name).toBe('selected');
    expect(t.log.updates.at(-1)).toMatchObject({ plan: { selection: true }, selected: [1] });
    fire(c, 'pointerdown', cx(3), cy(10), { timeStamp: 5_000 } as PointerEventInit);
    fire(c, 'pointerup', cx(3), cy(10));
    await c.relayout({});
    expect(log.map((l) => l.name)).toEqual(['selected', 'deselect']);
    expect(t.log.updates.at(-1)?.selected).toBeNull();
  });
});
