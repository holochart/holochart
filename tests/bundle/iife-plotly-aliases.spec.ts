import { expect, test } from '@playwright/test';
import type * as Holochart from '../../packages/holochart/src/index.ts';
import { BUNDLE, ORIGIN, requireBuilt, servePage } from './iife-page.ts';

test.beforeAll(() => requireBuilt(BUNDLE));

test('the classic bundle draws Plotly GL aliases without editing the figure', async ({ page }) => {
  test.setTimeout(120_000); // Two 100,000-point captures on software GL can share a busy runner.
  const { errors, warnings } = await servePage(page);
  await page.goto(`${ORIGIN}/`);

  const rendered = await page.evaluate(async () => {
    const hc = (window as unknown as { Holochart: typeof Holochart }).Holochart;
    const root = document.getElementById('root')!;
    // Shape of Plotly's 100,000-point WebGL example, with deterministic sample data.
    // https://plotly.com/javascript/webgl-vs-svg/#webgl-with-100000-points
    const x = Array.from({ length: 100_000 }, (_, i) => Math.sin(i));
    const y = x.map((_, i) => Math.cos(i * 1.7));
    const figure = {
      data: [
        {
          type: 'scattergl',
          mode: 'markers',
          marker: { line: { width: 1, color: '#404040' } },
          x,
          y,
        },
        { type: 'scatterpolargl', mode: 'lines+markers', r: [1, 2, 3], theta: [10, 120, 220] },
      ],
      layout: { width: 520, height: 360, showlegend: false },
      config: { staticPlot: true },
    };
    const source = JSON.stringify(figure);
    // Parse via the published JSON reader, the same path used for imported notebook figures.
    const chart = hc.fromJSON(root, source);
    await chart.ready;
    const png = await chart.toImage({ format: 'png' });
    const fullData = chart.fullData.map(({ type, visible, _length }) => ({
      type,
      visible,
      _length,
    }));
    chart.destroy();

    // The aliases should draw exactly what the canonical type names draw.
    figure.data[0]!.type = 'scatter';
    figure.data[1]!.type = 'scatterpolar';
    const canonical = hc.fromJSON(root, JSON.stringify(figure));
    await canonical.ready;
    const sameImage = png === (await canonical.toImage({ format: 'png' }));
    canonical.destroy();
    return { fullData, sameImage };
  });

  expect(rendered.fullData).toEqual([
    { type: 'scatter', visible: true, _length: 100_000 },
    { type: 'scatterpolar', visible: true, _length: 3 },
  ]);
  expect(rendered.sameImage).toBe(true);
  expect(warnings.filter((message) => message.startsWith('[holochart]'))).toEqual([]);
  expect(errors).toEqual([]);
});
