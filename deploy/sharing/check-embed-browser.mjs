/** Browser checks for a synthetic chart on an isolated embed origin. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { argv } from 'node:process';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import axe from 'axe-core';
import { originArgument } from './edge-origin.ts';

export function launchEmbedBrowser() {
  return chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
}

export async function checkEmbedBrowser(browser, url, { firstDrawMs } = {}) {
  const embed = new URL(url);
  originArgument(embed.origin);
  assert.match(embed.href, /^https?:\/\/[^/]+\/holochart\/e\/[A-Za-z0-9_-]{43}$/);
  assert.ok(!embed.username && !embed.password, 'Do not include credentials in the embed URL.');
  assert.ok(firstDrawMs === undefined || (Number.isFinite(firstDrawMs) && firstDrawMs > 0));
  const widths = [280, 480, 800];
  const frame = new URL(embed);
  frame.searchParams.set('height', '460');

  const host = createServer((request, response) => {
    const query = new URL(request.url, 'http://127.0.0.1');
    const width = Number(query.searchParams.get('width'));
    if (query.pathname !== '/' || !widths.includes(width)) return response.writeHead(404).end();
    response
      .writeHead(200, { 'content-type': 'text/html' })
      .end(
        `<!doctype html><title>Third-party test</title><iframe title="Shared figure" width="${width}" src="${frame.href}"></iframe>`,
      );
  });
  await new Promise((resolve, reject) => {
    host.once('error', reject);
    host.listen(0, '127.0.0.1', resolve);
  });
  const thirdParty = `http://127.0.0.1:${host.address().port}`;

  try {
    const samples = [];
    const embedBodyBytes = [];
    const embedWidths = widths;
    for (const width of embedWidths) {
      const page = await browser.newPage();
      const delivered = [];
      page.on('requestfinished', (request) => {
        if (new URL(request.url()).origin === embed.origin) delivered.push(request);
      });
      await page.addInitScript(() => {
        if (window !== window.top) return;
        window.addEventListener('message', ({ data, origin, source }) => {
          const iframe = document.querySelector('iframe');
          if (!iframe || source !== iframe.contentWindow || origin !== new URL(iframe.src).origin)
            return;
          if (
            data?.type === 'holochart:resize' &&
            data.version === 1 &&
            Number.isInteger(data.height) &&
            data.height >= 240 &&
            data.height <= 1200
          ) {
            iframe.height = String(data.height);
            document.body.dataset.embedHeight = String(data.height);
          }
        });
      });
      const diagnostics = [];
      page.on('console', (message) => {
        if (message.type() === 'error') diagnostics.push(message.text());
      });
      page.on('pageerror', (error) => diagnostics.push(error.message));
      page.on('requestfailed', (request) =>
        diagnostics.push(`${new URL(request.url()).pathname}: ${request.failure()?.errorText}`),
      );
      page.on('response', (response) => {
        if (response.status() >= 400)
          diagnostics.push(`${new URL(response.url()).pathname}: ${response.status()}`);
      });
      await page.goto(`${thirdParty}/?width=${width}`);
      const live = page.frameLocator('iframe').locator('[data-live]');
      try {
        await live.waitFor({ timeout: 20_000 });
      } catch (error) {
        for (const frame of page.frames()) {
          diagnostics.push(
            `${new URL(frame.url()).pathname}: ${(
              await frame
                .locator('body')
                .textContent({ timeout: 500 })
                .catch(() => '')
            ).slice(0, 200)}`,
          );
        }
        throw new Error(diagnostics.join('\n') || 'The staging embed did not draw.', {
          cause: error,
        });
      }
      await page.waitForFunction(() => document.body.dataset.embedHeight === '460');
      assert.equal(await page.locator('iframe').getAttribute('height'), '460');
      const bounds = await live.evaluate((element) => ({
        width: element.getBoundingClientRect().width,
        scrollWidth: element.scrollWidth,
      }));
      assert.equal(bounds.width, width);
      assert.equal(bounds.scrollWidth, width, 'embed must not overflow at the tested width');
      const draw = await live.evaluate(
        (element) =>
          element.ownerDocument.defaultView.performance.getEntriesByName(
            'holochart:embed-first-draw',
          )[0]?.startTime,
      );
      assert.ok(
        Number.isFinite(draw) && draw > 0,
        'the embed must mark its first fully drawn frame',
      );
      samples.push(Math.round(draw));
      const sizes = await Promise.all(delivered.map((request) => request.sizes()));
      embedBodyBytes.push(sizes.reduce((sum, size) => sum + size.responseBodySize, 0));
      await page.close();
    }
    const accessible = await browser.newPage();
    await accessible.goto(embed.href);
    await accessible.locator('[data-live]').waitFor();
    await accessible.evaluate(axe.source);
    const issues = await accessible.evaluate(async () =>
      window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] },
      }),
    );
    assert.deepEqual(
      issues.violations.map((entry) => entry.id),
      [],
    );
    await accessible.close();

    const noScript = await browser.newPage({ javaScriptEnabled: false });
    await noScript.goto(embed.href);
    await noScript.locator('#preview').waitFor();
    assert.equal(await noScript.locator('#preview').evaluate((img) => img.naturalWidth), 1200);
    await noScript.close();
    const noGPU = await browser.newPage();
    await noGPU.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (name, ...args) {
        return name.startsWith('webgl') ? null : get.call(this, name, ...args);
      };
    });
    await noGPU.goto(embed.href);
    const fallback = noGPU.locator('#preview');
    await fallback.waitFor();
    await noGPU
      .frameLocator('iframe')
      .getByRole('status')
      .filter({ hasText: 'WebGL2' })
      .waitFor({ state: 'attached' });
    assert.equal(await fallback.isVisible(), true);
    await noGPU.close();

    if (firstDrawMs !== undefined) {
      assert.ok(
        Math.max(...samples) <= firstDrawMs,
        `Cold embed first draws ${samples.join(', ')} ms exceed the ${firstDrawMs} ms budget`,
      );
    }
    return {
      embedFirstDrawMs: samples,
      embedWidths,
      embedBodyBytes,
      axeViolations: 0,
      noJS: 'PNG',
      noWebGL2: 'PNG',
    };
  } finally {
    host.close();
  }
}

if (argv[1] && import.meta.url === pathToFileURL(argv[1]).href) {
  const { values } = parseArgs({
    args: argv.slice(2),
    options: { url: { type: 'string' }, 'first-draw-ms': { type: 'string' } },
  });
  assert.ok(values.url, 'Pass --url with a synthetic /holochart/e/<id> URL.');
  const firstDrawMs =
    values['first-draw-ms'] === undefined ? undefined : Number(values['first-draw-ms']);
  const browser = await launchEmbedBrowser();
  try {
    console.log(
      JSON.stringify(await checkEmbedBrowser(browser, values.url, { firstDrawMs }), null, 2),
    );
  } finally {
    await browser.close();
  }
}
