import { realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Page } from '@playwright/test';

/**
 * Helpers of the ESM bundle smoke tests: `@mk7s/holochart`'s ESM build bundled with code splitting
 * (rolldown, the bundler behind Vite 8, as an app would), served to the page from one origin. Needs
 * the packages built (`pnpm build`).
 */
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const ENTRY = resolve(ROOT, 'packages/holochart/dist/index.js');
const ELEMENT_ENTRY = resolve(ROOT, 'packages/holochart/dist/element.js');
const SHARE_ENTRY = resolve(ROOT, 'packages/holochart/dist/share.js');
/** `@mk7s/holochart/geo` as built: the entry that adds the geo package (ADR-026). */
export const GEO_ENTRY = resolve(ROOT, 'packages/holochart/dist/geo.js');
/** `@mk7s/holochart/graph` as built: the entry that adds the graph package (ADR-029). */
export const GRAPH_ENTRY = resolve(ROOT, 'packages/holochart/dist/graph.js');
/** `@mk7s/holochart/decisiontree` as built: the entry that adds the decision tree (ADR-030). */
export const DECISION_TREE_ENTRY = resolve(ROOT, 'packages/holochart/dist/decisiontree.js');
/** `@mk7s/holochart/distributions` as built: ridgeline, horizon and beeswarm (backlog V3-C2). */
export const DISTRIBUTIONS_ENTRY = resolve(ROOT, 'packages/holochart/dist/distributions.js');
export const ORIGIN = 'http://holochart.test';

export interface OutputChunk {
  type: 'chunk' | 'asset';
  fileName: string;
  code?: string;
  isEntry?: boolean;
  imports?: string[];
  /** The modules bundled into the chunk (absolute paths; virtual modules start with `\0`). */
  moduleIds?: string[];
}

interface AppOptions {
  share?: boolean;
  /** Use the actual package subpaths from the selective ESM API. */
  selective?: readonly string[];
  element?: boolean;
  /** Real gallery entry points mounted by the sharing round-trip tests. */
  gallery?: Readonly<Record<string, string>>;
}

/** Bundle the full ESM build (three included) into chunks, in memory: file name → code. */
export async function bundleApp(options?: AppOptions): Promise<Map<string, string>> {
  const output = await bundleAppChunks([], options);
  return new Map(output.map((c) => [c.fileName, c.code ?? '']));
}

/**
 * The chunks of an app that imports the full ESM build (three included), with the modules each
 * chunk was made of. `addOns`: built entries the app imports after it for their side effects
 * ({@link GEO_ENTRY}, {@link GRAPH_ENTRY}, {@link DECISION_TREE_ENTRY}, {@link DISTRIBUTIONS_ENTRY}).
 */
export async function bundleAppChunks(
  addOns: readonly string[] = [],
  options?: AppOptions,
): Promise<OutputChunk[]> {
  const vite = realpathSync(fileURLToPath(import.meta.resolve('vite')));
  const rolldown = (await import(pathToFileURL(createRequire(vite).resolve('rolldown')).href)) as {
    rolldown(options: Record<string, unknown>): Promise<{
      generate(options: Record<string, unknown>): Promise<{ output: OutputChunk[] }>;
      close(): Promise<void>;
    }>;
  };
  const build = await rolldown.rolldown({
    input: 'app',
    ...(options?.selective && { cwd: resolve(ROOT, 'packages/holochart') }),
    platform: 'browser',
    logLevel: 'warn',
    plugins: [
      {
        name: 'app-entry',
        resolveId: (id: string) => (id === 'app' ? id : null),
        load: (id: string) => {
          if (id !== 'app') return null;
          if (options?.selective)
            return (
              'import * as core from "@mk7s/holochart/core";\n' +
              'import { registry } from "@mk7s/holochart-runtime";\n' +
              options.selective
                .map((path) => 'import ' + JSON.stringify('@mk7s/holochart/' + path) + ';\n')
                .join('') +
              'window.Holochart = { ...core, traceTypes: () => registry.list().traces.map((trace) => trace.type) };'
            );
          if (options?.element)
            return `import { defineHoloChart } from ${JSON.stringify(ELEMENT_ENTRY)}; defineHoloChart();`;
          return (
            `import * as Holochart from ${JSON.stringify(ENTRY)};\n` +
            (options?.share
              ? `import * as Share from ${JSON.stringify(SHARE_ENTRY)}; window.Holochart = { ...Holochart, ...Share };`
              : 'window.Holochart = Holochart;') +
            Object.entries(options?.gallery ?? {})
              .map(
                ([name, file], i) =>
                  `\nimport { run as run${i} } from ${JSON.stringify(resolve(ROOT, file))}; (window.gallery ??= {})[${JSON.stringify(name)}] = run${i};`,
              )
              .join('') +
            addOns.map((file) => `\nimport ${JSON.stringify(file)};`).join('')
          );
        },
      },
    ],
  });
  try {
    const { output } = await build.generate({ format: 'es', entryFileNames: 'app.js' });
    return output.filter((c) => c.type === 'chunk');
  } finally {
    await build.close();
  }
}

/**
 * Serve a page loading `app.js` and every chunk from {@link ORIGIN}; every other request is
 * aborted. Returns the errors and requested URLs as they come in.
 */
export async function serveApp(
  page: Page,
  chunks: ReadonlyMap<string, string>,
): Promise<{ errors: string[]; requests: string[] }> {
  const errors: string[] = [];
  const requests: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  // Network requests only: WebKit also reports the page's own blob: URLs (the text engine's worker
  // and the font data it hands over).
  page.on('request', (req) => {
    if (!req.url().startsWith('blob:')) requests.push(req.url());
  });
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    // The page's own in-memory data (the text engine starts its worker from a blob). WebKit sends
    // these through the route handler; Chromium and Firefox do not.
    if (url.protocol === 'blob:') {
      await route.continue();
      return;
    }
    if (url.origin !== ORIGIN) {
      await route.abort('internetdisconnected');
      return;
    }
    if (url.pathname === '/') {
      await route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><html><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>',
      });
      return;
    }
    const code = chunks.get(url.pathname.slice(1));
    if (code === undefined) await route.fulfill({ status: 404, body: 'not found' });
    else await route.fulfill({ contentType: 'text/javascript', body: code });
  });
  return { errors, requests };
}
