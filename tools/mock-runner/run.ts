import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { gunzipSync } from 'node:zlib';
import { chromium, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { createServer } from 'vite';
import { PLOTLY_REFERENCE as PLOTLY, plotlyScript } from './reference.ts';
import { regressions, status, summary, type MockResult, type Status } from './report.ts';
import { scoreImages, visualSummary } from './visual.ts';
import type {} from './page.ts';

const BASELINE = new URL('./baseline.json', import.meta.url);
const HARNESS = '/tools/mock-runner/';
const CASE_TIMEOUT = 25_000;

async function openHarness(
  context: BrowserContext,
  origin: string,
  script?: string,
): Promise<Page> {
  const page = await context.newPage();
  await page.goto(`${origin}${HARNESS}`);
  await page.waitForFunction(() => typeof window.drawMock === 'function');
  if (script) await page.addScriptTag({ path: script });
  return page;
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function renderCase(
  page: Page,
  result: MockResult,
  compare: boolean,
  plotlyLook: boolean,
  capture: () => boolean,
): Promise<Buffer | undefined> {
  const abort = new AbortController();
  const errors: string[] = [];
  const key = compare ? 'referenceError' : 'error';
  const onError = (error: Error) => errors.push(error.message);
  page.on('pageerror', onError);
  try {
    const draw = async () => {
      Object.assign(
        result,
        await page.evaluate(({ id, compare }) => window.loadMock(id, compare), {
          id: result.id,
          compare,
        }),
      );
      Object.assign(
        result,
        await page.evaluate(([compare, plotlyLook]) => window.drawMock(compare, plotlyLook), [
          compare,
          plotlyLook,
        ] as const),
      );
    };
    await Promise.race([
      draw(),
      delay(CASE_TIMEOUT, undefined, { signal: abort.signal }).then(() => {
        throw new Error(`First draw exceeded ${CASE_TIMEOUT / 1000} seconds`);
      }),
    ]);
  } catch (error) {
    result[key] = errorText(error);
  } finally {
    abort.abort();
  }
  try {
    if (errors.length) result[key] ??= errors.join('\n');
    if (!capture()) return;
    const box = await page
      .locator(compare ? '#plotly' : '#holochart')
      .boundingBox({ timeout: 5000 });
    if (!box) throw new Error('Chart rectangle is missing');
    return await page.screenshot({
      clip: box,
      fullPage: true,
      animations: 'disabled',
      timeout: 15_000,
    });
  } catch (error) {
    result.comparisonError ??= errorText(error);
  } finally {
    if (errors.length) result[key] ??= errors.join('\n');
    page.off('pageerror', onError);
  }
}

async function runCases(
  browser: Browser,
  origin: string,
  ids: readonly string[],
  jobs: number,
  comparisonScript: string | null,
  out: string,
  visualize = false,
  score = false,
): Promise<MockResult[]> {
  const results: MockResult[] = [];
  let pending = 0;
  async function worker(): Promise<void> {
    let context: BrowserContext | undefined;
    try {
      while (pending < ids.length) {
        const batch = ids.slice(pending, pending + 20);
        pending += batch.length;
        let page: Page | undefined;
        let referencePage: Page | undefined;
        for (const id of batch) {
          if (!context) {
            context = await browser.newContext({
              viewport: { width: 1500, height: 875 },
              serviceWorkers: 'block',
            });
            await context.route('**/*', (route) => {
              const url = new URL(route.request().url());
              return url.origin === origin || url.protocol === 'data:' || url.protocol === 'blob:'
                ? route.continue()
                : route.abort();
            });
          }
          page ??= await openHarness(context, origin);
          const result: MockResult = { id, issues: [] };
          const eligible = () => status(result) === 'clean' || status(result) === 'diagnostics';
          const actual = await renderCase(
            page,
            result,
            false,
            comparisonScript !== null,
            () => visualize || (score && eligible()),
          );
          if (result.error !== undefined) {
            await page.close();
            page = undefined;
          }
          if (comparisonScript && (visualize || (eligible() && actual))) {
            referencePage ??= await openHarness(context, origin, comparisonScript);
            const reference = await renderCase(
              referencePage,
              result,
              true,
              false,
              () => visualize || result.referenceError === undefined,
            );
            if (reference && actual) {
              if (score && eligible() && result.referenceError === undefined) {
                try {
                  result.visual = scoreImages(actual, reference);
                } catch (error) {
                  result.comparisonError = errorText(error);
                }
              }
              if (visualize) {
                await Promise.all([
                  writeFile(resolve(out, `${id}-holochart.png`), actual),
                  writeFile(resolve(out, `${id}-plotly.png`), reference),
                ]);
              }
            }
            if (result.referenceError !== undefined) {
              await referencePage.close();
              referencePage = undefined;
            }
          }
          results.push(result);
          if (results.length % 100 === 0)
            console.log(`Rendered ${results.length}/${ids.length} mocks`);
        }
        await context?.close();
        context = undefined;
      }
    } finally {
      await context?.close();
    }
  }
  await Promise.all(Array.from({ length: Math.min(jobs, ids.length) }, () => worker()));
  return results.sort((a, b) => a.id.localeCompare(b.id, 'en'));
}

const { values } = parseArgs({
  options: {
    mock: { type: 'string', multiple: true },
    jobs: { type: 'string', default: '4' },
    out: { type: 'string', default: 'test-results/plotly-corpus' },
    compare: { type: 'boolean' },
    visual: { type: 'boolean' },
    check: { type: 'boolean' },
    'update-baseline': { type: 'boolean' },
  },
});
const jobs = Number(values.jobs);
if (!Number.isSafeInteger(jobs) || jobs < 1) throw new Error('--jobs must be a positive integer');
if (values.compare && !values.mock) throw new Error('--compare needs at least one --mock ID');
if ((values.check || values['update-baseline']) && values.mock)
  throw new Error('The baseline covers all mocks');
if (values.check && values['update-baseline'])
  throw new Error('Choose --check or --update-baseline');
const baseline = values.check
  ? (JSON.parse(await readFile(BASELINE, 'utf8')) as Record<string, Status>)
  : undefined;

const archive = await readFile(
  new URL(`./vendor/plotly-${PLOTLY.version}.json.gz`, import.meta.url),
);
const fixtures = JSON.parse(gunzipSync(archive).toString()) as Record<string, string>;
const ids = [...new Set(values.mock ?? Object.keys(fixtures))].sort((a, b) =>
  a.localeCompare(b, 'en'),
);
for (const id of ids) {
  if (!Object.hasOwn(fixtures, id)) throw new Error(`Unknown mock ${id}`);
}
if (ids.length === 0) throw new Error('The mock archive is empty');
let comparisonScript = null;
if (values.compare || values.visual) {
  comparisonScript = plotlyScript(PLOTLY);
}
const out = resolve(values.out);
await mkdir(out, { recursive: true });

const server = await createServer({
  configFile: false,
  root: resolve(import.meta.dirname, '../..'),
  cacheDir: 'node_modules/.vite/plotly-corpus',
  logLevel: 'error',
  optimizeDeps: { entries: [`${HARNESS.slice(1)}index.html`] },
  resolve: {
    conditions: ['source', 'module', 'browser', 'development|production'],
    alias: [
      {
        find: /^maplibre-gl$/,
        replacement: createRequire(
          new URL('../../packages/traces-map/package.json', import.meta.url),
        ).resolve('maplibre-gl/dist/maplibre-gl.mjs'),
      },
    ],
  },
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
  plugins: [
    {
      name: 'plotly-mocks',
      configureServer(vite) {
        vite.middlewares.use('/__mock', (req, res) => {
          const id = decodeURIComponent(req.url?.slice(1) ?? '');
          const json = Object.hasOwn(fixtures, id) ? fixtures[id] : undefined;
          res.writeHead(json === undefined ? 404 : 200, { 'Content-Type': 'application/json' });
          res.end(json);
        });
      },
    },
  ],
});
let browser: Browser | undefined;
try {
  await server.listen();
  const address = server.httpServer?.address();
  if (!address || typeof address === 'string')
    throw new Error('The mock server did not open a TCP port');
  const origin = `http://127.0.0.1:${address.port}`;
  browser = await chromium.launch({
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
    ],
  });
  let results = await runCases(
    browser,
    origin,
    ids,
    jobs,
    comparisonScript,
    out,
    values.compare,
    values.visual,
  );
  if (baseline) {
    const downgraded = results.filter(
      (result) =>
        baseline[result.id] !== 'render-error' && result.error?.includes('First draw exceeded'),
    );
    if (downgraded.length) {
      const retried = await runCases(
        browser,
        origin,
        downgraded.map(({ id }) => id),
        1,
        comparisonScript,
        out,
        values.compare,
        values.visual,
      );
      const byId = new Map(retried.map((result) => [result.id, result]));
      results = results.map((result) => byId.get(result.id) ?? result);
    }
    const failures = regressions(baseline, results);
    if (failures.length) {
      console.error(`Plotly corpus regressions:\n${failures.join('\n')}`);
      process.exitCode = 1;
    }
  }
  if (values['update-baseline']) {
    const baseline = Object.fromEntries(results.map((result) => [result.id, status(result)]));
    await writeFile(BASELINE, `${JSON.stringify(baseline, null, 2)}\n`);
  }
  const markdown =
    summary(results) + (values.visual ? '\n' + visualSummary(results, PLOTLY.version) : '');
  await writeFile(resolve(out, 'results.json'), `${JSON.stringify(results, null, 2)}\n`);
  await writeFile(resolve(out, 'summary.md'), markdown);
  if (values.compare) {
    const sections = results.map(({ id, comparisonError }) => {
      const image = encodeURIComponent(id);
      if (comparisonError)
        return `<section><h2>${image}</h2><p>Screenshot failed. See results.json.</p></section>`;
      return `<section><h2>${image}</h2><div class="comparison">
<figure><figcaption>Holochart</figcaption><img src="${image}-holochart.png" alt="${image}, Holochart"></figure>
<figure><figcaption>Plotly.js</figcaption><img src="${image}-plotly.png" alt="${image}, Plotly.js"></figure>
</div></section>`;
    });
    await writeFile(
      resolve(out, 'index.html'),
      [
        '<!doctype html><html lang="en"><meta charset="utf-8">',
        '<title>Plotly mock comparisons</title><style>.comparison{display:flex;gap:16px;overflow:auto}figure{margin:0}</style>',
        '<h1>Plotly mock comparisons</h1>',
        ...sections,
        '</html>',
      ].join('\n'),
    );
  }
  console.log(markdown);
} finally {
  try {
    await browser?.close();
  } finally {
    await server.close();
  }
}
