import { expect, test } from '@playwright/test';
import type { Chart } from '../../packages/runtime/src/chart.ts';
import { openInteraction } from './helpers.ts';

test('updates minor tick labels on relayout and includes them in SVG exports', async ({ page }) => {
  await openInteraction(page, '_dev/export-image');
  const { minor, major } = await page.evaluate(async () => {
    const { chart } = (window as unknown as { __interaction: { chart: Chart } }).__interaction;
    await chart.react({
      data: [{ type: 'scatter', x: [0, 12], y: [0, 1] }],
      layout: {
        width: 640,
        height: 360,
        showlegend: false,
        xaxis: { range: [0, 12], dtick: 4, tick0: 0, minor: { dtick: 1 }, ticklabelindex: -1 },
        yaxis: { showticklabels: false },
      },
    });

    const readLabels = async () => {
      const url = await chart.toImage({ format: 'svg' });
      const svg = new DOMParser().parseFromString(atob(url.split(',')[1]!), 'image/svg+xml');
      return [...svg.querySelectorAll('text')].map((node) => node.textContent);
    };

    const minor = await readLabels();
    await chart.relayout({ 'xaxis.ticklabelindex': 0 });
    return { minor, major: await readLabels() };
  });
  expect(minor).toEqual(['3', '7', '11']);
  expect(major).toEqual(['0', '4', '8', '12']);
});
