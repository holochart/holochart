import { expect, test } from '@playwright/test';
import type { Chart } from '../../packages/holochart/src/index.ts';
import { BUNDLE, ORIGIN, fontRequests, servePage } from './iife-page.ts';

declare const Holochart: typeof import('../../packages/holochart/src/index.ts');

declare global {
  interface Window {
    fontChart?: Chart;
    labelIsDrawn?: (value: string) => boolean;
  }
}

test('the core paints its embedded Latin face and fills in extended glyphs without blocking ready', async ({
  page,
}) => {
  const { errors, requests } = await servePage(page, [BUNDLE]);
  let allow!: () => void;
  let requested!: () => void;
  const held = new Promise<void>((resolve) => {
    allow = resolve;
  });
  const started = new Promise<void>((resolve) => {
    requested = resolve;
  });
  await page.route('**/fonts/texgyreheros-regular.otf', async (route) => {
    requested();
    await held;
    await route.fallback();
  });
  await page.goto(`${ORIGIN}/`);
  await page.evaluate(async () => {
    const chart = Holochart.createChart(document.getElementById('root')!, {
      data: [{ type: 'bar', y: [1, -2, 3] }],
      layout: { width: 400, height: 300, title: { text: 'Revenue' } },
    });
    window.fontChart = chart;
    window.labelIsDrawn = (value) => {
      let found = false;
      for (const viewport of chart.three.viewports) {
        viewport.scene.traverse((object) => {
          if (object.name !== 'holochart:text-batch') return;
          const { _members } = object as unknown as {
            _members: Map<{ text: string; textRenderInfo?: unknown }, unknown>;
          };
          for (const item of _members.keys())
            if (item.text === value && item.textRenderInfo) found = true;
        });
      }
      return found;
    };
    await chart.ready;
  });
  expect(await page.evaluate(() => window.labelIsDrawn!('Revenue'))).toBe(true);
  expect(fontRequests(requests)).toEqual([]);

  try {
    // The extended face begins downloading, but the update settles with the bytes held.
    const frame = page.evaluate(async () => {
      const chart = window.fontChart!;
      await chart.relayout({ 'title.text': 'Café' });
      return {
        canvas: Boolean(chart.element.querySelector('canvas')),
        pendingLabelDrawn: window.labelIsDrawn!('Café'),
      };
    });
    await started;
    expect(await frame).toEqual({ canvas: true, pendingLabelDrawn: false });
  } finally {
    allow();
  }
  await page.waitForFunction(() => window.labelIsDrawn!('Café'));
  expect(fontRequests(requests)).toEqual(['fonts/texgyreheros-regular.otf']);
  expect(errors).toEqual([]);
});
