import path from 'node:path';
import { expect, test } from '@playwright/test';
import type { HoloChartEventMap } from '../../packages/holochart/src/element.ts';

const entry = `/@fs/${path.resolve(import.meta.dirname, '../../packages/holochart/src/element.ts')}`;

test('the module element dispatches cancelable chart events and recovers from a rejected update', async ({
  page,
}) => {
  await page.route('**/element-test.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><holo-chart style="display:block;width:480px;height:360px"></holo-chart>',
    }),
  );
  await page.goto('/element-test.html');
  const registration = await page.evaluate(async (url) => {
    const { defineHoloChart } = (await import(
      /* @vite-ignore */ url
    )) as typeof import('../../packages/holochart/src/element.ts');
    const importRegistered = customElements.get('holo-chart') !== undefined;
    defineHoloChart();
    const constructor = customElements.get('holo-chart');
    defineHoloChart();
    const host = document.querySelector('holo-chart')!;
    host.figure = {
      data: [
        { type: 'bar', y: [2, 4], name: 'Sales' },
        { type: 'bar', y: [1, 3], name: 'Costs' },
      ],
      layout: { showlegend: true },
      config: { strict: true },
    };
    document.body.addEventListener(
      'holochart-legendclick',
      (event) => {
        const detail = (event as HoloChartEventMap['holochart-legendclick']).detail;
        document.body.dataset['clickedTrace'] = String(detail.curveNumber);
        event.preventDefault();
      },
      { once: true },
    );
    return { importRegistered, same: constructor === customElements.get('holo-chart') };
  }, entry);
  expect(registration).toEqual({ importRegistered: false, same: true });

  const item = page.getByRole('toolbar', { name: 'Legend' }).getByRole('button', { name: 'Sales' });
  await expect(item).toHaveAttribute('aria-pressed', 'true');
  await item.press('Enter');
  await expect(page.locator('body')).toHaveAttribute('data-clicked-trace', '0');
  await expect(item).toHaveAttribute('aria-pressed', 'true');
  await item.press('Enter');
  await expect(item).toHaveAttribute('aria-pressed', 'false');

  const recovery = await page.evaluate(async () => {
    const host = document.querySelector('holo-chart')!;
    const figure = host.figure!;
    const chart = host.chart!;
    const rejected = new Promise<string>((resolve) =>
      host.addEventListener(
        'holochart-error',
        (event) => resolve(String((event as HoloChartEventMap['holochart-error']).detail)),
        { once: true },
      ),
    );
    host.figure = { ...figure, layout: { width: -2 } };
    const error = await rejected;
    const keptWidth = chart.size.width;
    const accepted = new Promise<void>((resolve) =>
      host.addEventListener('holochart-afterplot', () => resolve(), { once: true }),
    );
    host.figure = { ...figure, layout: { ...figure.layout, width: 540 } };
    await accepted;
    return { error, keptWidth, newWidth: chart.size.width, same: host.chart === chart };
  });
  expect(recovery).toEqual({
    error: expect.stringMatching(/width/i),
    keptWidth: 480,
    newWidth: 540,
    same: true,
  });
});
