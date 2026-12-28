import type { FullTrace } from '@mk7s/holochart-core';
import type { ComponentDrawContext } from '@mk7s/holochart-runtime';
import { expect, it, vi } from 'vitest';
import { colorbarEditFields } from './edit.ts';
import type { ColorbarEntry, ColorbarScene } from './layout.ts';

const box = { left: 20, top: 60, width: 80, height: 100 };
const scene: ColorbarScene = {
  box,
  bar: { x0: 30, x1: 50, y0: 70, y1: 150 },
  rects: [],
  borders: [],
  labels: [],
  title: {
    text: 'Value',
    x: 30,
    y: 65,
    anchorX: 'left',
    anchorY: 'top',
    angle: 0,
    font: { family: 'sans-serif', size: 12 },
    color: [0, 0, 0, 1],
  },
};

function entry(attributes: Record<string, unknown>): ColorbarEntry {
  return { key: 'trace4', spec: { attributes, colorscale: [[0, '#000']], cmin: 0, cmax: 1 } };
}

function context(fullData: readonly FullTrace[]) {
  const restyle = vi.fn().mockResolvedValue(undefined);
  const relayout = vi.fn().mockResolvedValue(undefined);
  const ctx = {
    width: 400,
    height: 300,
    plotArea: { x: 50, y: 50, width: 250, height: 200 },
    fullLayout: {},
    fullData,
    chart: { restyle, relayout },
  } as unknown as ComponentDrawContext;
  return { ctx, restyle, relayout };
}

it.each(['marker', 'line', 'node'])(
  'edits the %s colorbar that supplied the drawn bar',
  async (owner) => {
    const attributes = {
      x: 0.7,
      y: 0.6,
      xref: 'paper',
      yref: 'container',
      title: { text: 'Value' },
    };
    const trace = {
      _index: 4,
      [owner]: { colorbar: attributes },
      colorbar: { ...attributes },
    } as unknown as FullTrace;
    const { ctx, restyle, relayout } = context([trace]);
    const [title, position] = colorbarEditFields(
      ctx,
      [{ entry: entry(attributes), scene }],
      true,
      true,
    );
    if (!title || !('commit' in title) || !position || !('move' in position))
      throw new Error('Missing colorbar edit fields');
    title.commit('New value');
    await position.move(25, 30);
    expect(restyle).toHaveBeenNthCalledWith(
      1,
      { [`${owner}.colorbar.title.text`]: 'New value' },
      [4],
      { gui: true },
    );
    expect(restyle).toHaveBeenNthCalledWith(
      2,
      {
        [`${owner}.colorbar.x`]: expect.closeTo(0.8),
        [`${owner}.colorbar.y`]: expect.closeTo(0.5),
      },
      [4],
      { gui: true },
    );
    expect(relayout).not.toHaveBeenCalled();
  },
);

it('edits the second colorbar of a trace', () => {
  const attributes = { title: { text: 'Value' } };
  const line = { colorbar: attributes };
  const trace = { _index: 4, marker: { colorbar: {} }, line } as unknown as FullTrace;
  const { ctx, restyle } = context([trace]);
  const second = { ...entry(attributes), key: 'trace4.1' };
  const [title] = colorbarEditFields(ctx, [{ entry: second, scene }], true, false);
  if (!title || !('commit' in title)) throw new Error('Missing colorbar edit fields');
  title.commit('New');
  expect(restyle).toHaveBeenCalledWith({ 'line.colorbar.title.text': 'New' }, [4], { gui: true });
});

it('leaves custom colorbar attributes without an input path alone', () => {
  const { ctx } = context([{ _index: 4, colorbar: {} } as unknown as FullTrace]);
  expect(colorbarEditFields(ctx, [{ entry: entry({}), scene }], true, true)).toEqual([]);
});
