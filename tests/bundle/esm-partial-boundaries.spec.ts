import { realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import type { OutputChunk } from './esm-app.ts';

const runtime = fileURLToPath(new URL('../../packages/runtime/src/index.ts', import.meta.url));
const basic = fileURLToPath(new URL('../../packages/traces-basic/src/index.ts', import.meta.url));
const virtual = '\0holochart-partial-app';

/** Inspect source modules at the package boundary, including every surviving lazy chunk.
 * Published packages prebundle some siblings into the same file, hiding their source module IDs.
 */
async function bundledTraceModules(trace?: 'scatter' | 'bar') {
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
    (trace ? `import { ${trace} } from ${JSON.stringify(basic)}; register(${trace});\n` : '') +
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

for (const trace of ['scatter', 'bar'] as const) {
  test(`registering only ${trace} excludes sibling traces and other families`, async () => {
    const modules = await bundledTraceModules(trace);
    expect(modules.some((file) => file.startsWith(`traces-basic/src/${trace}/`))).toBe(true);
    const allowed = ['shared', trace, ...(trace === 'scatter' ? ['worker'] : [])];
    expect(
      modules.filter((file) => !allowed.some((dir) => file.startsWith(`traces-basic/src/${dir}/`))),
    ).toEqual([]);
  });
}
