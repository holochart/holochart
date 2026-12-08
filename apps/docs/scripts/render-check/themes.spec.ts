import { expect, test, type Page } from '@playwright/test';
import {
  createSharePayload,
  decodeShareFragment,
  encodeShareFragment,
} from '../../../../packages/core/src/serialize/share.ts';
import { THEME_NAMES } from '../../../../packages/themes/src/index.ts';
import { useLocalViewerAssets } from './preview-edge.ts';

test.beforeEach(async ({ context, baseURL }) => {
  if (baseURL) await useLocalViewerAssets(context, new URL(baseURL));
});

async function sampleCount(page: Page) {
  const plots = page.locator('.theme-sample');
  await expect(plots).toHaveCount(12);
  for (const plot of await plots.all()) {
    await plot.scrollIntoViewIfNeeded();
    await expect(plot.locator('canvas').first()).toBeAttached();
  }
}

test('compare every registered theme on six charts per variant', async ({ page }) => {
  await page.goto('themes/');
  await expect(page.getByRole('heading', { name: 'Theme gallery' })).toBeVisible();
  await sampleCount(page);
  await page.getByRole('button', { name: 'Terminal', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'terminal-dark', exact: true })).toBeVisible();
  await page.getByLabel('Left theme').selectOption('seaborn');
  await expect(page.getByRole('heading', { name: 'seaborn' })).toBeVisible();
  await expect(page.getByLabel('Right theme').locator('option')).toHaveText(THEME_NAMES);
});

test('build, export and open a theme with no figure in the payload', async ({ page }) => {
  await page.goto('themes/builder/');
  await page.getByLabel('Font family').fill('Georgia');
  await page.getByLabel('Export variant').selectOption('dark');
  await expect(page.getByLabel('Theme code')).toHaveValue(/defineTheme\('brand-dark'/);
  await page.getByRole('combobox', { name: /Format/ }).selectOption('py');
  await expect(page.getByLabel('Theme code')).toHaveValue(/^template = /);
  await page.getByRole('combobox', { name: /Format/ }).selectOption('css');
  await expect(page.getByLabel('Theme code')).toHaveValue(/--chart-diverging/);
  await sampleCount(page);
  await page.getByRole('button', { name: 'Create private theme link' }).click();
  const link = page.getByRole('link', { name: 'Open shared theme' });
  const url = new URL((await link.getAttribute('href'))!);
  const payload = await decodeShareFragment(url.hash);
  expect(payload.figure).toBeUndefined();
  expect(payload.theme).toMatchObject({ mode: 'fixed' });
  await link.click();
  await expect(page.getByRole('heading', { name: 'Shared theme' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Chart description' })).toContainText(
    'Completed projects',
  );
});

test('an auto embed follows live embedding-page color-scheme and defaults keep fixed authorship', async ({
  page,
  baseURL,
}) => {
  const { fragment } = await encodeShareFragment(
    createSharePayload(
      { data: [{ y: [3, 1, 4] }], layout: { title: { text: 'Theme proof' } } },
      {
        holochart: '0.1.0-alpha.0',
        theme: { mode: 'fixed', template: { layout: { paper_bgcolor: '#441766' } } },
      },
    ),
  );
  const host = new URL('theme-host-test', baseURL).href;
  const fixed = new URL(`v/?embed=1#${fragment}`, baseURL).href;
  const auto = new URL(`v/?embed=1&theme=auto#${fragment}`, baseURL).href;
  await page.route(host, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html style="color-scheme:light"><body><iframe name="fixed" src="${fixed}"></iframe><iframe name="auto" src="${auto}"></iframe></body></html>`,
    }),
  );
  await page.goto(host);
  const read = (name: string) => async () => {
    const plot = page
      .frameLocator(`iframe[name="${name}"]`)
      .frameLocator('iframe[title="Interactive Holochart"]')
      .locator('#plot');
    return plot.evaluate(
      (element) => {
        const view = element.ownerDocument.defaultView as unknown as {
          Holochart?: {
            getChart(el: Element): { fullLayout: Record<string, unknown> } | undefined;
          };
        };
        return view.Holochart?.getChart(element)?.fullLayout['paper_bgcolor'];
      },
      null,
      { timeout: 8_000 },
    );
  };
  await expect.poll(read('fixed')).toMatch(/441766|68,\s*23,\s*102/);
  await expect.poll(read('auto')).toMatch(/fff|255,\s*255,\s*255/);
  await page.evaluate(() => {
    document.documentElement.style.colorScheme = 'dark';
  });
  await expect.poll(read('auto')).toMatch(/0a0a0f|10,\s*10,\s*15/);
  await expect.poll(read('fixed')).toMatch(/441766|68,\s*23,\s*102/);
});

test('the public embed forwards a cross-origin host hint without changing a saved theme', async ({
  page,
  baseURL,
}) => {
  const { embedDocument } = await import('../../../../deploy/sharing/embed.ts');
  const site = new URL(baseURL!);
  const id = 'a'.repeat(43);
  const address = new URL(`e/${id}?theme=auto`, site).href;
  const payload = createSharePayload(
    { data: [{ y: [2, 7] }] },
    {
      holochart: '0.1.0-alpha.0',
      theme: { mode: 'fixed', template: 'plotly_white' },
    },
  );
  await page.route(address, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: embedDocument(
        site.pathname,
        site.origin,
        id,
        { kind: 'live', payload, deleteDigest: '', createdAt: 0 },
        new URLSearchParams('theme=auto'),
        { route: 'e', embedOrigin: site.origin },
      ),
    }),
  );
  await page.route(new URL(`api/shares/${id}`, site).href, (route) =>
    route.fulfill({ json: { payload } }),
  );
  const outer = 'http://theme-embedder.test/';
  await page.route(outer, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><iframe id="chart" src="${address}"></iframe>`,
    }),
  );
  await page.goto(outer);
  const stage = page
    .frameLocator('#chart')
    .frameLocator('#chart iframe')
    .frameLocator('iframe[title="Interactive Holochart"]')
    .locator('#plot');
  const paper = () =>
    stage.evaluate((element) => {
      const view = element.ownerDocument.defaultView as unknown as {
        Holochart?: {
          getChart(el: Element): { fullLayout?: Record<string, unknown> } | undefined;
        };
      };
      return view.Holochart?.getChart(element)?.fullLayout?.['paper_bgcolor'];
    });
  await expect.poll(paper).toMatch(/fff|255,\s*255,\s*255/);
  await page.locator('#chart').evaluate((element, origin) => {
    (element as HTMLIFrameElement).contentWindow?.postMessage(
      { type: 'holochart:color-scheme', scheme: 'dark' },
      origin,
    );
  }, site.origin);
  await expect.poll(paper).toMatch(/0a0a0f|10,\s*10,\s*15/);
});
