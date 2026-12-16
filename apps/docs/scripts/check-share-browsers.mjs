import assert from 'node:assert/strict';
import { argv, env } from 'node:process';
import { chromium, firefox, webkit } from '@playwright/test';
import { createShareLink, createSharePayload } from '../../../packages/core/src/serialize/share.ts';

const root = env.SHARE_CHECK_BASE || 'http://127.0.0.1:5189/holochart/';
const fixturesOnly = argv.includes('--fixtures');
const names = (argv[2] || 'chromium,firefox,webkit').split(',');
const engines = { chromium, firefox, webkit };
const options = { holochart: '0.1.0-alpha.0' };
const x = Float32Array.from({ length: 10_000 }, (_, i) => i);
const payload = (y, title) =>
  createSharePayload(
    {
      data: [{ type: 'scatter', mode: 'lines', x, y }],
      layout: { title: { text: title }, xaxis: { range: [2_000, 2_800] } },
    },
    options,
  );
const series = payload(
  x.map((i) => Math.round((10 + Math.sin(i / 30)) * 100)),
  'Zoomed 10k',
);
const detailed = payload(
  x.map((i) => Math.round(Math.sin(i / 30) * 2 ** 13)),
  'Near the browser budget',
);
const viewer = new URL('v/', root);
const links = await Promise.all(
  [series, detailed].map(async (data) => {
    const result = await createShareLink(data, viewer);
    assert.equal(result.kind, 'link');
    return result;
  }),
);
assert.ok(links[1].bytes > 48 * 1024, 'the boundary check needs a large URL');
const tooLarge = await createShareLink(
  payload(
    x.map((i) => Math.sin(i / 30)),
    'Full precision',
  ),
  viewer,
);
assert.equal(tooLarge.kind, 'too-large');

if (fixturesOnly) {
  console.log(
    JSON.stringify(
      {
        syntheticFixtures: links.map(({ url, bytes }, i) => ({
          label: i === 0 ? 'Zoomed 10k' : 'Near the browser budget',
          url,
          bytes,
          expectedXRange: [2_000, 2_800],
        })),
        fullPrecision: { bytes: tooLarge.bytes, expected: 'too-large, with no link' },
      },
      null,
      2,
    ),
  );
}

for (const name of fixturesOnly ? [] : names) {
  const engine = engines[name];
  assert.ok(engine, `Unknown browser engine ${name}`);
  const browser = await engine.launch({
    ...(name === 'chromium' && {
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    }),
  });
  try {
    for (const [i, link] of links.entries()) {
      const page = await browser.newPage();
      const requests = [];
      page.on('request', (request) => requests.push(request.url()));
      const started = Date.now();
      const chart = page.getByRole('region', { name: 'Chart description' });
      try {
        await page.goto(link.url);
        await chart.waitFor({ timeout: 30_000 });
      } catch (error) {
        // Playwright includes the entire URL in navigation errors. Never print a chart fragment.
        const detail = String(error).split('\n')[0];
        const notice = await page
          .getByRole('status')
          .allTextContents()
          .catch(() => []);
        const webgl = await page
          .evaluate(() => !!document.createElement('canvas').getContext('webgl2'))
          .catch(() => false);
        const redact = (value) => value.replace(/#hc1\.[\w-]+/g, '#hc1.[redacted]');
        // Playwright also attaches the raw URL in its structured call log. Do not retain it as
        // an error cause, even after redacting the visible message.
        // eslint-disable-next-line preserve-caught-error -- the caught error includes the private fragment
        throw new Error(
          redact(`${name}: ${link.bytes} bytes, ${detail} (WebGL2: ${webgl}) ${notice.join(' ')}`),
        );
      }
      const text = await chart.innerText();
      assert.ok(text.includes(i === 0 ? 'Zoomed 10k' : 'Near the browser budget'));
      assert.match(text, /X axis: linear axis from 2,?000 to 2,?800/);
      assert.ok(page.url() === link.url, 'The viewer did not preserve the fragment URL.');
      assert.ok(requests.includes(viewer.href));
      assert.ok(!requests.some((url) => url.includes('#hc1.') || url.includes('Zoomed%2010k')));
      console.log(`${name}: ${link.bytes} URL bytes, zoom restored in ${Date.now() - started} ms`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
if (!fixturesOnly)
  console.log(`Full-precision fixture: ${tooLarge.bytes} URL bytes, correctly refused`);
