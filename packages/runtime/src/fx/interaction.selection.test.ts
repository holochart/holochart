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
} from '../__testing__/interaction.ts';
import { describe, it, expect } from 'vitest';
import { attr, layoutSchema } from '@mk7s/holochart-core';

installInteractionHarness();

describe('selection', () => {
  it('stores newselection.line on a completed box', async () => {
    t.registry.core.registerComponent({
      name: 'selection-style',
      layoutSchema: {
        newselection: attr.object({ line: layoutSchema.children.selections.item.children.line }),
      },
    });
    const c = await chart([DOTS], {
      dragmode: 'select',
      newselection: { line: { color: '#fb007d', width: 4, dash: '8px,6px' } },
    });
    fire(c, 'pointerdown', cx(4), cy(60));
    fire(c, 'pointermove', cx(8), cy(40));
    frame();
    fire(c, 'pointerup', cx(8), cy(40));
    await c.relayout({});
    const [stored] = (c.layout.selections ?? []) as readonly { line?: unknown }[];
    expect(stored?.line).toEqual({
      color: 'rgb(251, 0, 125)',
      width: 4,
      dash: '8px,6px',
    });
  });

  it('box select emits selecting / selected and restyles with selectedPoints', async () => {
    const c = await chart([DOTS, { ...DOTS, y: [90, 90, 90] }], { dragmode: 'select' });
    const log = record(c, 'selecting', 'selected');
    await drag(c, [cx(4), cy(60)], [cx(11), cy(40)]);
    expect(log.map((l) => l.name)).toEqual(['selecting', 'selecting', 'selected']);
    const e = log.at(-1)?.payload as {
      points: { curveNumber: number; pointNumber: number }[];
      range: Record<string, number[]>;
    };
    expect(e.points.map((p) => [p.curveNumber, p.pointNumber])).toEqual([[0, 1]]);
    expect(e.range['x']?.[0]).toBeCloseTo(4);
    expect(e.range['y']?.[1]).toBeCloseTo(60);
    const last = new Map(t.log.updates.map((u) => [u.index, u]));
    expect(last.get(0)).toMatchObject({ plan: { selection: true }, selected: [1] });
    // Other traces on the subplot are dimmed: selected, but nothing in them.
    expect(last.get(1)?.selected).toEqual([]);
  });

  it('offers the brush geometry during the drag and selected points on release', async () => {
    const c = await chart([DOTS], { dragmode: 'select' });
    const log = record(c, 'selectionpreview', 'selected');
    await drag(c, [cx(4), cy(60)], [cx(8), cy(40)]);
    expect(log.map(({ name }) => name)).toEqual([
      'selectionpreview',
      'selectionpreview',
      'selected',
    ]);
    const preview = log[1]?.payload;
    expect(preview).not.toHaveProperty('points');
    expect(preview).toMatchObject({ range: { x: [4, 8], y: [40, 60] } });
    expect(log[2]?.payload).toMatchObject({ points: [{ pointNumber: 1 }] });
  });

  it('shift adds to the selection; double-click deselects', async () => {
    const c = await chart([DOTS], { dragmode: 'select' });
    const log = record(c, 'deselect');
    await drag(c, [cx(0), cy(10)], [cx(1), cy(0)]);
    await drag(c, [cx(9), cy(100)], [cx(10), cy(90)], { shiftKey: true });
    expect(t.log.updates.at(-1)?.selected).toEqual([0, 2]);
    fire(c, 'pointerdown', cx(3), cy(30));
    fire(c, 'pointerup', cx(3), cy(30));
    fire(c, 'pointerdown', cx(3), cy(30));
    fire(c, 'pointerup', cx(3), cy(30));
    await c.relayout({});
    expect(log).toHaveLength(1);
    expect(t.log.updates.at(-1)?.selected).toBeNull();
  });

  it('lasso selects the points inside the polygon and reports lassoPoints', async () => {
    const c = await chart([DOTS], { dragmode: 'lasso' });
    const log = record(c, 'selected');
    fire(c, 'pointerdown', cx(4), cy(40));
    for (const [x, y] of [
      [6, 40],
      [6, 60],
      [4, 60],
    ] as const) {
      fire(c, 'pointermove', cx(x), cy(y));
      frame();
    }
    fire(c, 'pointerup', cx(4), cy(60));
    await c.relayout({});
    const e = log[0]?.payload as {
      points: { pointNumber: number }[];
      lassoPoints: Record<string, unknown[]>;
    };
    expect(e.points.map((p) => p.pointNumber)).toEqual([1]);
    expect(e.lassoPoints['x']).toHaveLength(4);
  });

  it('input selectedpoints seed ctx.selectedPoints', async () => {
    const c = await chart([{ ...DOTS, selectedpoints: [2] }]);
    await c.restyle({ selectedpoints: [[0, 1]] });
    expect(t.log.updates.at(-1)).toMatchObject({ plan: { selection: true }, selected: [0, 1] });
  });
});
