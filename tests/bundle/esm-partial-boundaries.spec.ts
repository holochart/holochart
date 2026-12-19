import { realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import type { OutputChunk } from './esm-app.ts';

const runtime = fileURLToPath(new URL('../../packages/runtime/src/index.ts', import.meta.url));
const families = {
  basic: ['bar', 'pie', 'scatter', 'table'],
  finance: ['candlestick', 'funnel', 'funnelarea', 'indicator', 'ohlc', 'waterfall'],
  hier: ['icicle', 'sankey', 'sunburst', 'treemap'],
  sci: ['barpolar', 'contour', 'heatmap', 'image', 'scatterpolar'],
  stats: [
    'beeswarm',
    'box',
    'histogram',
    'histogram2d',
    'histogram2dcontour',
    'horizon',
    'parcats',
    'parcoords',
    'ridgeline',
    'splom',
    'violin',
  ],
} as const;
const virtual = '\0holochart-partial-app';

/** Inspect source modules at the package boundary, including every surviving lazy chunk.
 * Published packages prebundle some siblings into the same file, hiding their source module IDs.
 */
async function bundledTraceModules(selection?: { family: string; trace: string }) {
  const entry =
    selection &&
    fileURLToPath(
      new URL(`../../packages/traces-${selection.family}/src/index.ts`, import.meta.url),
    );
  const vite = realpathSync(fileURLToPath(import.meta.resolve('vite')));
  const { rolldown } = (await import(
    pathToFileURL(createRequire(vite).resolve('rolldown')).href
  )) as {
    rolldown(options: Record<string, unknown>): Promise<{
      generate(options: Record<string, unknown>): Promise<{ output: OutputChunk[] }>;
      close(): Promise<void>;
    }>;
  };
  const code =
    `import { createChart, register } from ${JSON.stringify(runtime)};\n` +
    (selection
      ? `import { ${selection.trace} } from ${JSON.stringify(entry)}; register(${selection.trace});\n`
      : '') +
    'export { createChart };';
  const build = await rolldown({
    input: virtual,
    platform: 'browser',
    external: (id: string) => /^three(\/|$)/.test(id),
    resolve: { conditionNames: ['source'] },
    plugins: [
      {
        name: 'partial-app',
        resolveId: (id: string) => (id === virtual ? id : null),
        load: (id: string) => (id === virtual ? code : null),
      },
    ],
  });
  try {
    const { output } = await build.generate({ format: 'esm' });
    return [...new Set(output.flatMap((chunk) => chunk.moduleIds ?? []))]
      .map((file) => file.replaceAll('\\', '/'))
      .map((file) => /\/packages\/(traces-[\w-]+\/src\/.*)$/.exec(file)?.[1])
      .filter((file): file is string => file !== undefined)
      .sort();
  } finally {
    await build.close();
  }
}

test('the runtime by itself bundles no trace family', async () => {
  expect(await bundledTraceModules()).toEqual([]);
});

for (const [family, traces] of Object.entries(families)) {
  for (const trace of traces) {
    test(`registering only ${trace} excludes sibling implementations`, async () => {
      const modules = await bundledTraceModules({ family, trace });
      const prefix = `traces-${family}/src/`;
      expect(modules.some((file) => file.startsWith(prefix + trace + '/'))).toBe(true);
      expect(
        modules.filter((file) =>
          traces.some((sibling) => sibling !== trace && file.startsWith(prefix + sibling + '/')),
        ),
      ).toEqual([]);
      if (family === 'basic') {
        expect(modules.filter((file) => !file.startsWith(prefix))).toEqual([]);
      }
    });
  }
}
