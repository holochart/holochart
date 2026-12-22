import { expect, test, type Page } from '@playwright/test';
import { TEST_CONTAINER_ID } from '../../apps/sandbox/src/test-protocol.ts';
import { openExample } from '../visual/harness.ts';
import { svgPixelDiff } from './export-images.ts';

async function exportExample(page: Page, id: string, withPdf = false) {
  const result = await openExample(page, id);
  if (result.skipped) throw new Error(`Example "${id}" skipped rendering`);
  return page.evaluate(
    async ({ containerId, withPdf }) => {
      // Use the runtime instance that registered the rendered chart.
      const url = performance
        .getEntriesByType('resource')
        .map((entry) => entry.name)
        .find((name) => /\/packages\/runtime\/src\/index\.ts(\?|$)/.test(name));
      if (!url) throw new Error('The sandbox did not load the runtime entry');
      const { getChart } = (await import(
        /* @vite-ignore */ url
      )) as typeof import('../../packages/runtime/src/index.ts');
      const root = document.getElementById(containerId)!;
      const chart = [root, ...root.querySelectorAll<HTMLElement>('*')]
        .map((el) => getChart(el))
        .find((chart) => chart !== undefined);
      if (!chart) throw new Error('The example did not mount a chart');
      const png = await chart.toImage({ format: 'png' });
      const svg = await chart.toImage({ format: 'svg' });
      const pdf = withPdf ? await chart.toImage({ format: 'pdf', imageDataOnly: true }) : '';
      return { png, svg, pdf };
    },
    { containerId: TEST_CONTAINER_ID, withPdf },
  );
}

test('area/gradient retains editable linear and radial fills in SVG and PDF', async ({ page }) => {
  const { png, svg, pdf } = await exportExample(page, 'area/gradient', true);
  const markup = Buffer.from(svg.split(',')[1]!, 'base64').toString('utf8');
  expect(markup.match(/<linearGradient /g)).toHaveLength(2);
  expect(markup.match(/<radialGradient /g)).toHaveLength(1);
  expect(markup.match(/fill="url\(#hc-gradient-/g)).toHaveLength(3);
  expect(markup).not.toContain('data-holochart-raster=');
  const document = Buffer.from(pdf, 'base64').toString('latin1');
  expect(document).toContain('/ShadingType 2');
  expect(document).toContain('/ShadingType 3');
  expect(document).not.toContain('/Subtype /Image');
  expect(await svgPixelDiff(page, svg, png)).toBeLessThan(0.02);
});

for (const id of [
  'scatter/custom-symbols',
  'scatter/colorscale',
  'scatter/style-rules-colorscale',
]) {
  test(`${id} keeps editable SVG markers`, async ({ page }) => {
    const { png, svg, pdf } = await exportExample(page, id, id === 'scatter/custom-symbols');
    const markup = Buffer.from(svg.split(',')[1]!, 'base64').toString('utf8');
    expect(markup).not.toContain('data-holochart-raster=');
    if (id === 'scatter/custom-symbols') {
      expect(markup.match(/<path id="hc-marker-/g)?.length).toBeGreaterThanOrEqual(3);
      expect(markup).toContain('<use xlink:href="#hc-marker-');
      expect(Buffer.from(pdf, 'base64').toString('latin1')).not.toContain('/Subtype /Image');
    } else {
      expect(markup).toContain('<circle ');
    }
    expect(await svgPixelDiff(page, svg, png)).toBeLessThan(0.02);
  });
}

for (const id of ['treemap/basic', 'sankey/basic', 'candlestick/basic', 'table/basic']) {
  test(`${id} exports the gallery example as SVG within the PNG pixel tolerance`, async ({
    page,
  }) => {
    const { png, svg } = await exportExample(page, id);
    const markup = Buffer.from(svg.split(',')[1]!, 'base64').toString('utf8');
    expect(markup).toContain('<text ');
    expect(markup).not.toContain('data-holochart-raster=');
    if (id === 'table/basic') {
      expect(markup).toContain('Record quarter after the new</tspan>');
      expect(markup).toContain('flagship store opened</tspan>');
    }
    expect(await svgPixelDiff(page, svg, png)).toBeLessThan(0.02);
  });
}

for (const id of [
  'accessibility/patterns',
  'area/pattern',
  'bar/pattern-fillmode',
  'bar/pattern-print',
  'bar/patterns',
  'express/bar-pattern',
  'funnelarea/patterns',
  'histogram/patterns',
  'pie/patterns',
  'polar/barpolar-patterns',
  'sunburst/patterns',
  'treemap/patterns',
]) {
  test(`${id} keeps editable SVG pattern tiles`, async ({ page, browserName }) => {
    const withPdf = id === 'bar/pattern-fillmode';
    const { png, svg, pdf } = await exportExample(page, id, withPdf);
    const markup = Buffer.from(svg.split(',')[1]!, 'base64').toString('utf8');
    expect(markup).toContain('<pattern id="hc-pattern-');
    expect(markup).toContain('fill="url(#hc-pattern-');
    expect(markup).not.toContain('data-holochart-raster=');
    // The hatches line up, but a tile whose side is no whole number of pixels (11.3 for a diagonal)
    // is resampled by the browser's SVG renderer, which softens thin lines more than WebGL does.
    // The two examples with the most hatching pass the usual 2% by a little there.
    const softened =
      (browserName === 'firefox' && id === 'bar/pattern-print') ||
      (browserName === 'webkit' && id === 'express/bar-pattern');
    const tolerance = softened ? 0.025 : 0.02;
    expect(await svgPixelDiff(page, svg, png)).toBeLessThan(tolerance);
    if (withPdf) {
      const document = Buffer.from(pdf, 'base64').toString('latin1');
      expect(document).toContain('/Subtype /Image');
      expect(document).not.toMatch(/\/PatternType\s+1\b/);
    }
  });
}
