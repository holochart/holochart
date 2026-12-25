import path from 'node:path';
import { expect, test } from '@playwright/test';
import pixelmatch from 'pixelmatch';
import pngjs from 'pngjs';

const { PNG } = pngjs;
const root = path.resolve(import.meta.dirname, '../..');

test('a third-party scale draws, hovers, zooms, masks range breaks and exports the same pixels', async ({
  page,
}) => {
  await page.route('**/registered-scale-test.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html><body></body></html>',
    }),
  );
  await page.goto('/registered-scale-test.html');
  const report = await page.evaluate(
    async (url) => {
      const hc = await import(/* @vite-ignore */ url);
      const stop = hc.scales.register({
        type: 'cube-browser-test',
        forward: (value: number) => value ** 3,
        inverse: Math.cbrt,
        ticks: () => [0, 2, 3, 5, 8, 10],
        linearize: (values: Float64Array, out: Float64Array) => {
          for (let i = 0; i < values.length; i++) out[i] = values[i]! ** 3;
        },
      });
      const host = document.createElement('div');
      host.style.cssText = 'width:640px;height:400px';
      document.body.append(host);
      const chart = hc.createChart(host, {
        data: [
          {
            type: 'scatter',
            x: [1, 2.5, 3, 4.5, 5, 8],
            y: [1, 2, 3, 4, 5, 6],
            mode: 'markers',
            marker: { size: 16, color: '#d12da3' },
            hovertemplate: 'x=%{x} y=%{y}<extra></extra>',
          },
        ],
        layout: {
          width: 640,
          height: 400,
          xaxis: {
            type: 'cube-browser-test',
            range: [0, 10],
            rangebreaks: [{ bounds: [2, 3] }, { values: [4], dvalue: 1 }],
          },
          yaxis: { range: [0, 7] },
        },
        config: { pixelRatio: 1, responsive: false, displayModeBar: false, scrollZoom: true },
      });
      try {
        await chart.ready;
        const calc = chart.getCalcdata(0);
        const positions = Array.from(calc.x, (value: number) =>
          Number.isNaN(value) ? null : value,
        );
        let hovered: unknown;
        // Hover code loads once the chart is drawn; the call waits for it.
        const shown = new Promise<void>((resolve) => {
          chart.on('hover', (event: unknown) => {
            hovered = event;
            resolve();
          });
        });
        chart.hover([{ curveNumber: 0, pointNumber: 5 }]);
        await shown;
        const label = host.querySelector('.holochart-hoverlabel')?.textContent;
        chart.unhover();
        chart.three.root.renderNow();
        const live = chart.three.root.canvas.toDataURL('image/png');
        const exported = await chart.toImage({ width: 640, height: 400, scale: 1 });
        await chart.relayout({ 'xaxis.range': [3, 8] });
        const zoomRange = [...chart.axes.get('x').scale.range];
        const reportedRange = chart.fullLayout.xaxis.range;
        const canvas = chart.three.root.canvas;
        const bounds = canvas.getBoundingClientRect();
        const viewport = chart.three.subplot('xy').rect;
        const done = new Promise((resolve) => chart.once('relayout', resolve));
        canvas.dispatchEvent(
          new WheelEvent('wheel', {
            bubbles: true,
            cancelable: true,
            deltaY: -100,
            clientX: bounds.left + viewport.x + chart.axes.get('x').scale.d2p(5),
            clientY: bounds.top + viewport.y + viewport.height - chart.axes.get('y').scale.d2p(3),
          }),
        );
        await done;
        await chart.ready;
        const wheelRange = chart.fullLayout.xaxis.range;
        return { positions, hovered, label, live, exported, zoomRange, reportedRange, wheelRange };
      } finally {
        chart.destroy();
        stop();
      }
    },
    '/@fs' + root + '/packages/holochart/src/index.ts',
  );
  expect(report.positions).toEqual([1, null, 8, null, 45, 432]);
  expect(report.label).toContain('x=8 y=6');
  expect(report.hovered).toMatchObject({ points: [{ pointNumber: 5, x: 8, y: 6 }] });
  expect(report.zoomRange).toEqual([8, 432]);
  // JavaScriptCore's Math gives 3.0000000000000004 where V8 gives 3.
  expect(report.reportedRange[0]).toBeCloseTo(3, 9);
  expect(report.reportedRange[1]).toBeCloseTo(8, 9);
  expect(report.wheelRange[0]).toBeGreaterThanOrEqual(3);
  expect(report.wheelRange[1]).toBeLessThan(8);
  expect(report.wheelRange.every(Number.isFinite)).toBe(true);
  const decode = (url: string) => PNG.sync.read(Buffer.from(url.split(',')[1]!, 'base64'));
  const live = decode(report.live);
  const exported = decode(report.exported);
  expect([exported.width, exported.height]).toEqual([640, 400]);
  const diff = pixelmatch(live.data, exported.data, undefined, 640, 400, { threshold: 0.1 });
  expect(diff / (640 * 400)).toBeLessThan(0.001);
});
