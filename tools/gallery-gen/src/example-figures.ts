/**
 * The figures of the gallery's examples as JSON, without a browser: each example runs in Node with
 * jsdom, and the figure it passes to `createChart` (or `newPlot`, `react`, `fromJSON`) is encoded as
 * `chartToJSON` does. Nothing is drawn. What an example changes after its first figure is not in it.
 *
 *   node --conditions=source tools/gallery-gen/src/example-figures.ts <out.json> [example id …]
 *
 * Writes `{ "<id>": [figure, …] }`. Run it as a process of its own (`example-index.ts` does):
 * examples leave timers and globals behind. `figures.spec.ts` captures drawn charts in Chromium.
 */
import './figure-hooks.ts';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { JSDOM, VirtualConsole } from 'jsdom';
import type { ExampleModule } from '../../../examples/_lib/types.ts';
import { EXAMPLES_DIR, MANIFEST_FILE, type GalleryManifest } from './manifest.ts';

/** More examples than this without a figure means the capture is broken, not the examples. */
const MAX_FAILED_SHARE = 0.02;

/** How long an example may take to draw its first chart, in milliseconds. */
const DRAW_TIMEOUT = 3000;

const [out, ...requested] = process.argv.slice(2);
if (!out) throw new Error('Usage: example-figures.ts <out.json> [example id …]');

const { window } = new JSDOM('<!doctype html><body></body>', {
  url: 'http://localhost/',
  pretendToBeVisual: true,
  virtualConsole: new VirtualConsole(), // jsdom has no canvas, and says so for every one
});
class NoObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
const browser: Record<string, unknown> = {
  window,
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  ResizeObserver: NoObserver,
  IntersectionObserver: NoObserver,
};
for (const name of Object.getOwnPropertyNames(window)) {
  if (!(name in browser)) browser[name] = (window as unknown as Record<string, unknown>)[name];
}
for (const [name, value] of Object.entries(browser)) {
  if (!(name in globalThis))
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
}

const { chartToJSON } = await import('../../../packages/holochart/src/index.ts');

type Source = Parameters<typeof chartToJSON>[0];
let captured: Source[] = [];

/** Stands in for a chart: its figure can be read, and every method does nothing. */
function idleChart(element: unknown, figure: Partial<Source>): unknown {
  const chart: unknown = new Proxy(
    { element, data: [], layout: {}, ...figure },
    {
      get(target, key) {
        if (Reflect.has(target, key)) return Reflect.get(target, key) as unknown;
        if (key === 'then' || typeof key === 'symbol') return undefined;
        if (key === 'ready') return Promise.resolve(chart);
        if (key === 'on' || key === 'once') return () => () => {};
        return () => Promise.resolve(chart);
      },
    },
  );
  return chart;
}
Object.assign(globalThis, {
  holochartCapture(element: unknown, figure: Partial<Source>) {
    captured.push({ data: [], layout: {}, config: undefined, ...figure });
    return idleChart(element, figure);
  },
});
// Examples use the chart after it is ready, where the stand-in can't always follow.
process.on('unhandledRejection', () => {});
process.on('uncaughtException', () => {});
const report = console.error;
for (const level of ['log', 'info', 'warn', 'error'] as const) console[level] = () => {};

const ids = requested.length
  ? requested
  : (JSON.parse(readFileSync(MANIFEST_FILE, 'utf8')) as GalleryManifest).examples.map((e) => e.id);
const figures: Record<string, unknown[]> = {};
const failed: string[] = [];
for (const id of ids) {
  captured = [];
  try {
    const example = (await import(
      pathToFileURL(path.join(EXAMPLES_DIR, `${id}.ts`)).href
    )) as ExampleModule;
    const el = window.document.createElement('div');
    window.document.body.append(el);
    example.run(el);
    // Some examples load data or a module before they draw.
    for (let waited = 0; captured.length === 0; waited += 10) {
      if (waited > DRAW_TIMEOUT) throw new Error('it drew no chart');
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    figures[id] = captured.map((figure) => chartToJSON(figure));
  } catch (error) {
    failed.push(`${id}: ${error instanceof Error ? error.message : String(error)}`);
  }
}
if (failed.length) report(`No figure for:\n  ${failed.join('\n  ')}`);
writeFileSync(out, JSON.stringify(figures));
process.exit(failed.length > ids.length * MAX_FAILED_SHARE ? 1 : 0);
