import { expect, test } from '@playwright/test';
import { PNG } from 'pngjs';
import type * as Holochart from '../../packages/holochart/src/index.ts';
import { BUNDLE, ORIGIN, requireBuilt, servePage } from './iife-page.ts';

test('a keyboard legend action toggles grouped traces and shapes, and a selected box fills', async ({
  page,
}) => {
  const selectionAsset = 'holochart-selection.iife.min.js';
  requireBuilt(BUNDLE, selectionAsset);
  const { errors, requests } = await servePage(page);
  await page.goto(ORIGIN);
  expect(requests.some((url) => url.endsWith(selectionAsset))).toBe(false);
  await page.evaluate(async () => {
    const h = (window as unknown as { Holochart: typeof Holochart }).Holochart;
    const root = document.getElementById('root')!;
    await h.newPlot(root, {
      data: [
        {
          type: 'scatter',
          mode: 'markers',
          name: 'Samples',
          legendgroup: 'threshold',
          x: [1, 9],
          y: [1, 9],
        },
      ],
      layout: {
        width: 480,
        height: 320,
        margin: { l: 45, r: 35, t: 35, b: 40, autoexpand: false },
        plot_bgcolor: '#ffffff',
        xaxis: { range: [0, 10], showgrid: false },
        yaxis: { range: [0, 10], showgrid: false },
        legend: { x: 0.65, y: 0.9, yanchor: 'top', orientation: 'v', itemdoubleclick: false },
        dragmode: 'select',
        newselection: { line: { color: '#fb007d', width: 4, dash: '8px,6px' } },
        activeselection: { fillcolor: '#ff0000', opacity: 0.5 },
        shapes: [
          {
            type: 'line',
            name: 'Threshold',
            showlegend: true,
            legendgroup: 'threshold',
            xref: 'paper',
            x0: 0,
            x1: 1,
            y0: 8,
            y1: 8,
            line: { color: 'orange', dash: 'dash' },
          },
        ],
        selections: [{ type: 'rect', x0: 2, x1: 5, y0: 2, y1: 5 }],
      },
    });
  });
  const legend = page.getByRole('toolbar', { name: 'Legend' });
  expect(requests.filter((url) => url.endsWith(selectionAsset))).toHaveLength(1);
  const shape = legend.getByRole('button', { name: 'Threshold' });
  const trace = legend.getByRole('button', { name: 'Samples' });
  const state = () =>
    page.evaluate(() => {
      const h = (window as unknown as { Holochart: typeof Holochart }).Holochart;
      const chart = h.getChart(document.getElementById('root')!)!;
      const shapes = chart.layout['shapes'] as { visible?: boolean | 'legendonly' }[] | undefined;
      return [chart.data[0]?.visible, shapes?.[0]?.visible];
    });
  await expect(shape).toHaveAttribute('aria-pressed', 'true');
  await shape.press('Enter');
  await expect(shape).toHaveAttribute('aria-pressed', 'false');
  await expect(trace).toHaveAttribute('aria-pressed', 'false');
  expect(await state()).toEqual(['legendonly', 'legendonly']);
  await trace.press('Space');
  await expect(shape).toHaveAttribute('aria-pressed', 'true');
  expect(await state()).toEqual([true, true]);

  const canvas = page.locator('#root canvas').first();
  const center = { x: 185, y: 194 };
  const pixel = async () => {
    const png = PNG.sync.read(await canvas.screenshot({ scale: 'css' }));
    const i = 4 * (center.y * png.width + center.x);
    return [...png.data.subarray(i, i + 3)];
  };
  expect(await pixel()).toEqual([255, 255, 255]);
  await canvas.click({ position: center });
  await expect
    .poll(async () => {
      const [r, g, b] = await pixel();
      return r === 255 && g !== undefined && g < 200 && b !== undefined && b < 200;
    })
    .toBe(true);

  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + 280, box.y + 218);
  await page.mouse.down();
  await page.mouse.move(box.x + 345, box.y + 257, { steps: 3 });
  const preview = page.locator('.holochart-dragoverlay path');
  await expect(preview).toHaveCSS('stroke', 'rgb(251, 0, 125)');
  await expect(preview).toHaveCSS('stroke-width', '4px');
  await expect(preview).toHaveCSS('stroke-dasharray', '8px, 6px');
  await page.mouse.up();
  expect(errors).toEqual([]);
});
