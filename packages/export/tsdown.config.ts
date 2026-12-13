import { readFileSync } from 'node:fs';
import { defineConfig } from 'tsdown';
import { ADDON_GLOBALS, addonBanner } from '../../scripts/build/iife-split.ts';
import {
  DTS_OPTIONS,
  dtsWithoutMapComment,
  productionPlugins,
} from '../../scripts/build/tsdown-preset.ts';
import { GRAPH_WORKERS, OPTIONAL_SCRIPT } from './src/browser-assets.ts';

const globals: Record<string, string> = {
  ...ADDON_GLOBALS,
  '@mk7s/holochart-traces-3d': 'Holochart.__iife.trace3d',
};
// The optional traces use additional basic-trace helpers. Keep those in the headless
// add-on so the classic build can keep its existing global exports.
delete globals['@mk7s/holochart-traces-basic'];

/** Adapt the graph package's worker URLs to the headless renderer's local page. */
function graphWorkers() {
  const workers = [
    { client: 'client.ts', worker: 'layout-worker' },
    { client: 'link-index-client.ts', worker: 'link-index-worker' },
  ] as const;
  const rewritten = new Set<string>();
  return {
    name: 'holochart:headless-graph-workers',
    transform(code: string, id: string) {
      if (!/[\\/]traces-graph[\\/]src[\\/]worker[\\/]/.test(id)) return undefined;
      const entry = workers.find(({ client }) => id.split(/[\\/]/).at(-1) === client);
      if (!entry) return undefined;
      const source = `new URL('./${entry.worker}.ts', import.meta.url)`;
      if (!code.includes(source)) throw new Error(`${entry.client} no longer contains ${source}`);
      rewritten.add(entry.worker);
      return code.replace(source, `new URL('/${GRAPH_WORKERS[entry.worker]}', location.href)`);
    },
    buildEnd() {
      if (rewritten.size !== workers.length) throw new Error('A graph worker URL was not found');
    },
    generateBundle(this: {
      emitFile(file: { type: 'asset'; fileName: string; source: string }): unknown;
    }) {
      for (const { worker } of workers) {
        const file = new URL(`../traces-graph/dist/${worker}.js`, import.meta.url);
        this.emitFile({
          type: 'asset',
          fileName: GRAPH_WORKERS[worker],
          source: readFileSync(file, 'utf8').replace(/\n\/\/# sourceMappingURL=.*$/m, ''),
        });
      }
    },
  };
}

export default defineConfig([
  {
    entry: { index: 'src/index.ts', cli: 'src/cli.ts' },
    format: 'esm',
    platform: 'node',
    target: 'node22',
    fixedExtension: false,
    sourcemap: true,
    dts: DTS_OPTIONS,
    plugins: [dtsWithoutMapComment()],
  },
  {
    entry: 'src/browser-optional.ts',
    outDir: 'dist/browser',
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    dts: false,
    deps: {
      alwaysBundle: [
        /^@mk7s\/holochart(?:\/(?:graph|decisiontree|distributions)|-traces-(?:basic|graph|stats)(?:\/.*)?)$/,
      ],
      neverBundle: Object.keys(globals),
      onlyBundle: false,
    },
    inputOptions: { resolve: { conditionNames: ['source', 'browser', 'import', 'default'] } },
    outputOptions: {
      entryFileNames: OPTIONAL_SCRIPT,
      globals,
      banner: addonBanner(OPTIONAL_SCRIPT),
    },
    plugins: [...productionPlugins(), graphWorkers()],
  },
]);
