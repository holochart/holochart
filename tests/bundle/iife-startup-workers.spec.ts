import { expect, test } from '@playwright/test';
import { BUNDLE, fontRequests, ORIGIN, requireBuilt, servePage } from './iife-page.ts';

interface Resources {
  blobs: number[];
  workers: { url: string; blobBytes?: number }[];
}

type InstrumentedWindow = Window & {
  resources: Resources;
  Holochart: typeof import('../../packages/holochart/src/index.ts');
};

test('starts text resources at first use and reserves the calc worker for a large figure', async ({
  page,
}) => {
  requireBuilt(BUNDLE, 'holochart-stats-calc.js', 'holochart-stats-worker.js');
  await page.addInitScript(() => {
    const resources: Resources = { blobs: [], workers: [] };
    (window as unknown as InstrumentedWindow).resources = resources;
    const sizes = new Map<string, number>();
    const create = URL.createObjectURL;
    URL.createObjectURL = (blob: Blob | MediaSource) => {
      const url = create(blob);
      if (blob instanceof Blob) {
        sizes.set(url, blob.size);
        resources.blobs.push(blob.size);
      }
      return url;
    };
    window.Worker = new Proxy(window.Worker, {
      construct(Worker, args, target) {
        const url = String(args[0]);
        const size = sizes.get(url);
        resources.workers.push({ url, ...(size === undefined ? {} : { blobBytes: size }) });
        return Reflect.construct(Worker, args, target);
      },
    });
  });
  const { errors, requests } = await servePage(page);
  await page.goto(ORIGIN);
  const read = () => page.evaluate(() => (window as unknown as InstrumentedWindow).resources);
  expect(await read()).toEqual({ blobs: [], workers: [] });
  expect(fontRequests(requests)).toEqual([]);

  const draw = (points: number) =>
    page.evaluate(async (n) => {
      const { Holochart: hc } = window as unknown as InstrumentedWindow;
      const x = Float64Array.from({ length: n }, (_, i) => i % 37);
      const y = Float64Array.from(x, (_, i) => i % 29);
      const chart = hc.createChart(document.getElementById('root')!, {
        data: [{ type: 'histogram2d', x, y, nbinsx: 12, nbinsy: 12 }],
        layout: { title: { text: `Samples: ${n}` }, width: 450, height: 320 },
        config: { worker: 'auto', staticPlot: true },
      });
      try {
        await chart.ready;
      } finally {
        chart.destroy();
      }
    }, points);

  await draw(12);
  const first = await read();
  // Troika may also create an empty probe worker. Count only its real text worker.
  const textWorkers = (resources: Resources) =>
    resources.workers.filter(({ blobBytes = 0 }) => blobBytes > 0);
  expect(textWorkers(first)).toHaveLength(1);
  // ASCII labels use the embedded Latin face without a network font (PL-B2).
  expect(fontRequests(requests)).toEqual([]);
  expect(first.workers.every(({ url }) => url.startsWith('blob:'))).toBe(true);
  expect(requests.some((url) => url.includes('holochart-stats-calc.js'))).toBe(false);

  await draw(16);
  expect(await read()).toEqual(first);

  await draw(100_000);
  const large = await read();
  expect(textWorkers(large)).toHaveLength(1);
  expect(
    large.workers.filter(({ url }) => url.endsWith('/holochart-stats-worker.js')),
  ).toHaveLength(1);
  expect(requests.some((url) => url.endsWith('/holochart-stats-calc.js'))).toBe(true);
  expect(errors).toEqual([]);
});
