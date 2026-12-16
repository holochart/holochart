import { expect, test } from '@playwright/test';
import type { Chart } from '../../packages/runtime/src/chart.ts';
import { openInteraction } from './helpers.ts';

test('inside ranges make room for measured labels and yield to an explicit range', async ({
  page,
}) => {
  await openInteraction(page, '_dev/export-image');
  const { initial, wider, opposite, explicit, input } = await page.evaluate(async () => {
    const { chart } = (window as unknown as { __interaction: { chart: Chart } }).__interaction;
    await chart.react({
      data: [{ type: 'scatter', x: [1, 4], y: [2, 8] }],
      layout: {
        width: 640,
        height: 400,
        xaxis: { insiderange: [1, 4] },
        yaxis: {
          range: [0, 10],
          tickmode: 'array',
          tickvals: [2, 8],
          ticktext: ['A', 'B'],
          ticklabelposition: 'inside',
        },
      },
    });

    const read = () => {
      const { scale } = chart.axes.get('x')!;
      return {
        left: scale.l2p(1),
        right: scale.length - scale.l2p(4),
        range: [...scale.range],
      };
    };
    const initial = read();
    await chart.relayout({ 'yaxis.ticktext': ['Operating expenses', 'Revenue'] });
    const wider = read();
    await chart.relayout({ 'yaxis.side': 'right' });
    const opposite = read();
    await chart.relayout({ 'xaxis.range': [0, 5] });
    return { initial, wider, opposite, explicit: read(), input: chart.layout['xaxis'] };
  });

  expect(initial.left).toBeGreaterThan(0);
  expect(initial.right).toBeCloseTo(0);
  expect(wider.left).toBeGreaterThan(initial.left);
  expect(opposite.left).toBeCloseTo(0);
  expect(opposite.right).toBeGreaterThan(initial.left);
  expect(explicit.range).toEqual([0, 5]);
  expect(input).toMatchObject({ range: [0, 5], insiderange: [1, 4] });
});
