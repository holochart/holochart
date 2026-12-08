/**
 * Measure Track F on an existing docs server. Use local files so the browser's upload mechanism
 * accepts their paths without turning them into Node buffers.
 *
 * pnpm exec vitepress dev (from apps/docs), then from the repository root:
 * node tools/bench/src/open-data.ts --url http://127.0.0.1:5174/holochart/open/ \
 *   --expect-rows 5000000 --expect-rows 50000000 FILE.csv FILE.parquet
 *
 * BENCH_ANGLE controls the hardware backend, as in bench:compare.
 */
import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';

const { values, positionals } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://127.0.0.1:5174/holochart/open/' },
    'expect-rows': { type: 'string', multiple: true },
  },
  allowPositionals: true,
});
if (!positionals.length) throw new Error('Pass one or more local data files to benchmark.');
const url = new URL(values.url!);
const expected = values['expect-rows']?.map(Number);
if (
  expected &&
  (expected.length !== positionals.length ||
    expected.some((n) => !Number.isSafeInteger(n) || n < 1))
) {
  throw new Error(
    'Pass one positive --expect-rows count for each fixture. All fixture rows must be valid.',
  );
}
const angle =
  process.env['BENCH_ANGLE'] ??
  (process.platform === 'darwin' ? 'metal' : process.platform === 'win32' ? 'd3d11' : 'gl');
const browser = await chromium.launch({
  args: [
    `--use-angle=${angle}`,
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
  ],
});
try {
  for (const [index, name] of positionals.entries()) {
    const file = resolve(name);
    const bytes = (await stat(file)).size;
    const page = await browser.newPage({ viewport: { width: 1320, height: 960 } });
    const external = new Set<string>();
    page.on('request', (request) => {
      if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== url.origin)
        external.add(new URL(request.url()).origin);
    });
    try {
      await page.goto(url.href);
      await page.locator('#open-file').setInputFiles(file);
      const timing = page.getByTestId('open-timing');
      const selection = await Promise.race([
        timing.waitFor({ state: 'visible', timeout: 180_000 }).then(() => 'ready' as const),
        page
          .locator('.open-data [role="alert"]')
          .first()
          .waitFor({ state: 'visible', timeout: 180_000 })
          .then(() => 'error' as const),
      ]);
      if (selection === 'error')
        throw new Error(await page.locator('.open-data [role="alert"]').first().innerText());
      const readMs = Number(await timing.getAttribute('data-read-ms'));
      const firstSuggestionMs = Number(await timing.getAttribute('data-first-suggestion-ms'));
      const firstChartMs = Number(await timing.getAttribute('data-first-chart-ms'));
      const aggregateKind = await timing.getAttribute('data-aggregation-kind');
      const aggregate = page.getByTestId('open-aggregate');
      const aggregateMs = aggregateKind
        ? Number(await timing.getAttribute('data-aggregate-ms'))
        : null;
      const sourceRows = aggregateKind
        ? Number(await aggregate.getAttribute('data-source-rows'))
        : null;
      const includedRows = aggregateKind
        ? Number(await aggregate.getAttribute('data-included-rows'))
        : null;
      if (
        expected &&
        (!aggregateKind || sourceRows !== expected[index] || includedRows !== expected[index])
      ) {
        throw new Error(
          `Expected a full aggregate of ${expected[index]} rows, got ${includedRows} of ${sourceRows}.`,
        );
      }
      const gpu = await page.evaluate(() => {
        const gl = document.createElement('canvas').getContext('webgl2');
        const ext = gl?.getExtension('WEBGL_debug_renderer_info');
        return ext ? String(gl!.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'unknown';
      });
      if (/swiftshader|llvmpipe|software|unknown/i.test(gpu))
        throw new Error(`Hardware WebGL required. Got ${gpu}.`);
      const canvas = page.locator('.open-plot:not(.thumbnail) canvas').first();
      await canvas.scrollIntoViewIfNeeded();
      const box = await canvas.boundingBox();
      if (!box) throw new Error('Chart canvas was not visible.');
      await page.mouse.move(0, 0);
      const before = await canvas.screenshot();
      const duration = 1500;
      // Drive actual pointer drags, not programmatic relayouts. Capture all rAF intervals.
      const frames = page.evaluate(
        (ms) =>
          new Promise<number[]>((done) => {
            const timestamps: number[] = [];
            function frame(now: number) {
              timestamps.push(now);
              if (now - timestamps[0]! > ms) done(timestamps);
              else requestAnimationFrame(frame);
            }
            requestAnimationFrame(frame);
          }),
        duration,
      );
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      const start = performance.now();
      try {
        while (performance.now() - start < duration) {
          const t = (performance.now() - start) * 0.011;
          await page.mouse.move(x + 55 * Math.sin(t), y + 30 * Math.cos(t));
        }
      } finally {
        await page.mouse.up();
      }
      const stamps = await frames;
      const panFps = ((stamps.length - 1) * 1000) / (stamps.at(-1)! - stamps[0]!);
      await page.mouse.move(0, 0);
      const after = await canvas.screenshot();
      if (expected && before.equals(after))
        throw new Error('The chart did not change during the pan benchmark.');
      console.log(
        JSON.stringify({
          file,
          bytes,
          gpu,
          readMs,
          firstSuggestionMs,
          firstChartMs,
          aggregateKind,
          aggregateMs,
          sourceRows,
          includedRows,
          panFps,
          externalOrigins: [...external],
        }),
      );
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
