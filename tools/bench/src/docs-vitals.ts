/** PL-M3: lab navigation vitals and a repeatable chart-interaction measurement on built docs. */
import { chromium } from '@playwright/test';
import { execFile as execute } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs, promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { startDocs } from './docs-vitals/server.ts';
import { auditKeys, summary, type DocsSample } from './docs-vitals/report.ts';

const execFile = promisify(execute);
const routes = [
  { path: 'charts/basic/line', id: 'line', stage: '.hc-example-stage' },
  { path: 'guides/dashboards', id: 'dashboards', stage: '.hc-example-stage' },
  { path: 'playground/', id: 'playground', stage: '.viewer-plot' },
] as const;
const flags = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];

const { values } = parseArgs({
  options: {
    dir: { type: 'string', default: 'apps/docs/.vitepress/dist' },
    out: { type: 'string', default: 'docs-vitals-results' },
    runs: { type: 'string', default: '3' },
    route: { type: 'string', multiple: true },
  },
});
const runs = Number(values.runs);
if (!Number.isSafeInteger(runs) || runs < 1 || runs > 9) throw new Error('Use 1–9 runs.');
const cases = values.route ? routes.filter((route) => values.route!.includes(route.id)) : routes;
if (!cases.length || values.route?.some((id) => !cases.some((route) => route.id === id)))
  throw new Error('Use route ids line, dashboards or playground.');

const out = path.resolve(values.out);
await mkdir(out, { recursive: true });
const docs = await startDocs(path.resolve(values.dir));
try {
  const browser = await chromium.launch({ args: flags });
  try {
    const samples: DocsSample[] = [];
    const cli = fileURLToPath(import.meta.resolve('lighthouse/cli/index.js'));
    for (let round = 1; round <= runs; round++) {
      for (const route of cases) {
        const url = new URL(route.path, docs.base).href;
        const raw = path.join(out, `${route.id}-${round}.lighthouse.json`);
        await execFile(
          process.execPath,
          [
            cli,
            url,
            '--quiet',
            '--preset=desktop',
            '--throttling-method=simulate',
            '--output=json',
            '--output-path=' + raw,
            '--only-audits=' + auditKeys.join(','),
            '--chrome-flags=' + ['--headless', '--no-sandbox', ...flags].join(' '),
          ],
          { env: { ...process.env, CHROME_PATH: chromium.executablePath() }, timeout: 90_000 },
        );
        const lighthouse = JSON.parse(await readFile(raw, 'utf8'));
        const numbers = auditKeys.map((key) => lighthouse.audits?.[key]?.numericValue);
        if (
          lighthouse.runtimeError ||
          numbers.some((n) => typeof n !== 'number' || !Number.isFinite(n))
        )
          throw new Error(
            `Incomplete Lighthouse response for ${route.path}: ${lighthouse.runtimeError?.message ?? 'missing metrics'}`,
          );

        const page = await browser.newPage({
          viewport: { width: 1350, height: 940 },
          deviceScaleFactor: 1,
        });
        try {
          await page.addInitScript(() => {
            const entries: { interactionId: number; duration: number }[] = [];
            Object.assign(window, { __vitalsInteractions: entries });
            new PerformanceObserver((list) => {
              for (const event of list.getEntries() as PerformanceEventTiming[])
                if (event.interactionId)
                  entries.push({ interactionId: event.interactionId, duration: event.duration });
            }).observe({
              type: 'event',
              buffered: true,
              durationThreshold: 16,
            } as PerformanceObserverInit);
          });
          const response = await page.goto(url, { waitUntil: 'domcontentloaded' });
          if (!response?.ok()) throw new Error(`Unavailable docs page: ${url}`);
          const stage = page.locator(route.stage).first();
          await stage.scrollIntoViewIfNeeded({ timeout: 30_000 });
          // Playground renders in an opaque iframe. Time its real Run figure control in
          // the top-level document, where Event Timing can observe the full click.
          const chart =
            route.id === 'playground'
              ? stage
                  .getByTitle('Interactive Holochart')
                  .contentFrame()
                  .locator('canvas:visible')
                  .first()
              : stage.locator('canvas:visible').first();
          await chart.waitFor({ state: 'visible', timeout: 30_000 });
          const box = await chart.boundingBox();
          if (!box || box.width < 40 || box.height < 40)
            throw new Error(`No live chart in ${route.path}`);
          const previous = await page.evaluate(
            () => (performance as Performance & { interactionCount: number }).interactionCount,
          );
          const start = await page.evaluate(
            () =>
              (window as unknown as { __vitalsInteractions: unknown[] }).__vitalsInteractions
                .length,
          );
          for (const fraction of [0.38, 0.5, 0.62]) {
            if (route.id === 'playground')
              await page.getByRole('button', { name: 'Run figure' }).click();
            else
              await chart.click({
                position: { x: Math.round(box.width * fraction), y: Math.round(box.height * 0.45) },
              });
            await page.evaluate(
              () =>
                new Promise<void>((resolve) =>
                  requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
                ),
            );
          }
          const { count, times } = await page.evaluate(
            ({ previous, start }) => ({
              count:
                (performance as Performance & { interactionCount: number }).interactionCount -
                previous,
              times: (
                window as unknown as {
                  __vitalsInteractions: { interactionId: number; duration: number }[];
                }
              ).__vitalsInteractions.slice(start),
            }),
            { previous, start },
          );
          if (!(count >= 3))
            throw new Error(`Chromium recorded only ${count} chart interactions for ${route.path}`);
          samples.push({
            page: route.path,
            lcp: numbers[0]!,
            tbt: numbers[1]!,
            cls: numbers[2]!,
            inp: times.length ? Math.max(...times.map((entry) => entry.duration)) : null,
            interactionCount: count,
          });
        } finally {
          await page.close();
        }
        console.log(`${route.id}: run ${round}/${runs}`);
      }
    }
    await writeFile(
      path.join(out, 'docs-vitals.json'),
      JSON.stringify(
        {
          date: new Date().toISOString(),
          browser: browser.version(),
          samples,
        },
        null,
        2,
      ) + '\n',
    );
    await writeFile(path.join(out, 'docs-vitals.md'), summary(samples, browser.version()));
  } finally {
    await browser.close();
  }
} finally {
  await docs.close();
}
