import { expect, test } from '@playwright/test';
import { PNG } from 'pngjs';
import { writeFileSync } from 'node:fs';
type Hook = {
  reused: number;
  add(): Promise<void>;
  reference(): Promise<void>;
  chart: {
    getCalcdata(index: number): unknown;
    relayout(update: Record<string, boolean>): Promise<unknown>;
  };
};
for (const type of ['candlestick', 'ohlc'])
  for (const axes of ['fixed', 'auto'])
    test(`${type} (${axes} axes): repeated streaming appends match full calc and rendering`, async ({
      page,
    }, info) => {
      await page.goto(`/?example=${type}/streaming&size=meta`);
      await page.waitForFunction(() =>
        Boolean((window as unknown as { __priceStream?: Hook }).__priceStream),
      );
      await page.mouse.move(1200, 750);
      if (axes === 'auto')
        await page.evaluate(async () => {
          const h = (window as unknown as { __priceStream: Hook }).__priceStream;
          await h.chart.relayout({ 'xaxis.autorange': true, 'yaxis.autorange': true });
        });
      await page.evaluate(async () => {
        const h = (window as unknown as { __priceStream: Hook }).__priceStream;
        for (let i = 0; i < 5; i++) await h.add();
        if (h.reused < 3) throw new Error('Append calc did not reuse price buffers');
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      });
      await page.evaluate(() => {
        const c = (
          window as unknown as {
            __priceStream: { chart: { three: { root: { canvas: HTMLCanvasElement } } } };
          }
        ).__priceStream.chart.three.root.canvas;
        c.dataset['streamTest'] = 'chart';
      });
      const canvas = page.locator('canvas[data-stream-test="chart"]');
      const before = await canvas.screenshot();
      writeFileSync(info.outputPath('streamed.png'), before);
      await info.attach('streamed.png', { body: before, contentType: 'image/png' });
      const calc = await page.evaluate(() =>
        Array.from(
          (
            (window as unknown as { __priceStream: Hook }).__priceStream.chart.getCalcdata(0) as {
              close: Float64Array;
            }
          ).close,
        ),
      );
      await page.evaluate(() =>
        (window as unknown as { __priceStream: Hook }).__priceStream.reference(),
      );
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      expect(
        await page.evaluate(() =>
          Array.from(
            (
              (window as unknown as { __priceStream: Hook }).__priceStream.chart.getCalcdata(0) as {
                close: Float64Array;
              }
            ).close,
          ),
        ),
      ).toEqual(calc);
      const reference = await canvas.screenshot();
      writeFileSync(info.outputPath('reference.png'), reference);
      await info.attach('reference.png', { body: reference, contentType: 'image/png' });
      const after = PNG.sync.read(reference),
        image = PNG.sync.read(before);
      let differences = 0;
      for (let i = 0; i < image.data.length; i++)
        if (image.data[i] !== after.data[i]) differences++;
      expect(differences).toBe(0);
    });
