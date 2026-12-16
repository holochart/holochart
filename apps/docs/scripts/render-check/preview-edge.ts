import type { BrowserContext, Page, Route } from '@playwright/test';
import { serveHolochart } from '../../../../deploy/cloudflare/sharing.js';
import { createSharingService } from '../../../../deploy/sharing/service.ts';
import { fileShareStats } from '../../../../deploy/sharing/stats.ts';
import { fileShareStore } from '../../../../deploy/sharing/store.ts';

async function fulfill(route: Route, response: Response): Promise<void> {
  const headers = new Headers(response.headers);
  // Node fetch delivers decompressed bytes.
  for (const name of ['content-encoding', 'content-length', 'transfer-encoding', 'connection']) {
    headers.delete(name);
  }
  await route.fulfill({
    status: response.status,
    headers: Object.fromEntries(headers),
    body: Buffer.from(await response.arrayBuffer()),
  });
}

const viewerAssets = '/holochart/viewer-assets/';

function isLocalPreview(base: URL): boolean {
  return (
    process.env['DOCS_RENDER_SERVER'] === 'preview' &&
    ['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname) &&
    base.pathname === '/holochart/'
  );
}

export async function fulfillLocalViewerAsset(route: Route, base: URL): Promise<boolean> {
  const request = route.request();
  if (!isLocalPreview(base) || !new URL(request.url()).pathname.startsWith(viewerAssets))
    return false;
  // Node's fetch asks for Brotli, which `vitepress preview` produces on the fly: 4 s for the main
  // script and 9 s for Plotly locally, more on CI. The browser gets plain bytes either way.
  const response = await serveHolochart(
    new Request(request.url(), {
      method: request.method(),
      headers: { 'accept-encoding': 'identity' },
    }),
    { DOCS_ORIGIN: base.origin },
  );
  await fulfill(route, response);
  return true;
}

export async function useLocalViewerAssets(context: BrowserContext, base: URL): Promise<void> {
  if (!isLocalPreview(base)) return;
  await context.route(
    (url) => url.origin === base.origin && url.pathname.startsWith(viewerAssets),
    async (route) => {
      if (!(await fulfillLocalViewerAsset(route, base))) await route.continue();
    },
  );
}

/** Bare VitePress preview serves the build but cannot run Pages Functions. Use the real handlers
 * for those two surfaces in local preview, and leave deployed URLs and every other request alone. */
export async function useLocalPreviewEdge(
  page: Page,
  base: URL,
  file: string,
  temporaryDirectory: string,
): Promise<void> {
  if (!isLocalPreview(base)) return;
  // `vitepress preview` sends the gzipped DuckDB engine with no Content-Type, so it Brotli-compresses
  // the 8.7 MB as text, on the fly: 20 s locally, past the example's 45 s on CI. That measures the
  // preview server, not the page, so ask for the file as stored.
  await page.context().route(
    (url) => url.origin === base.origin && url.pathname.endsWith('.wasm-gzip'),
    async (route) =>
      route.fulfill({
        response: await route.fetch({
          headers: { ...route.request().headers(), 'accept-encoding': 'identity' },
        }),
      }),
  );
  if (file === 'playground/index.md' || file === 'v/index.md') {
    await useLocalViewerAssets(page.context(), base);
  } else if (file === 'guides/sharing-stats.md') {
    const sharing = createSharingService({
      store: fileShareStore(temporaryDirectory + '/charts'),
      stats: fileShareStats(temporaryDirectory + '/stats'),
    });
    await page.context().route(new URL('api/sharing-stats', base).href, async (route) => {
      const request = route.request();
      const response = await sharing(
        new Request(request.url(), { method: request.method() }),
        'docs-preview',
      );
      if (response) await fulfill(route, response);
      else await route.continue();
    });
  }
}
