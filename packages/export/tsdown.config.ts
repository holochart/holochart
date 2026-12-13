import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { defineConfig } from 'tsdown';
import { ADDON_GLOBALS, addonBanner } from '../../scripts/build/iife-split.ts';
import { svgScriptRendererPlugin } from '../../scripts/build/svg-script-export.ts';
import {
  DTS_OPTIONS,
  dtsWithoutMapComment,
  productionPlugins,
} from '../../scripts/build/tsdown-preset.ts';
import {
  GRAPH_WORKERS,
  MAPLIBRE_CSS,
  MAPLIBRE_ENTRY,
  MAPLIBRE_MODULES,
  OPTIONAL_SCRIPT,
  TILE_MAP_MAKI,
  TILE_MAP_RASTER,
  TILE_MAP_SCRIPT,
  TILE_MAP_SVG,
} from './src/browser-assets.ts';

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

/** Keep optional browser assets available on the renderer's local page. */
function tileMapAssets() {
  const require = createRequire(new URL('../traces-map/package.json', import.meta.url));
  const library = dirname(require.resolve('maplibre-gl/package.json'));
  const imports: Readonly<Record<string, readonly [string, string]>> = {
    'map-overlay.ts': ["import('maplibre-gl').catch", MAPLIBRE_ENTRY],
    'map-scatter-details.ts': ["import('./maki-icons.ts').catch", TILE_MAP_MAKI],
  };
  const rewritten = new Set<string>();
  return {
    name: 'holochart:headless-tile-map',
    transform(code: string, id: string) {
      const file = /[\\/]traces-map[\\/]src[\\/]([^\\/]+)$/.exec(id)?.[1];
      const entry = file && imports[file];
      if (!entry) return undefined;
      const [source, asset] = entry;
      if (!code.includes(source)) throw new Error(`${file} no longer contains ${source}`);
      rewritten.add(asset);
      return code.replace(source, `import(new URL('/${asset}', location.href).href).catch`);
    },
    buildEnd() {
      if (rewritten.size !== Object.keys(imports).length)
        throw new Error('A headless tile-map asset import was not found');
    },
    generateBundle(this: {
      emitFile(file: { type: 'asset'; fileName: string; source: string }): unknown;
    }) {
      for (const fileName of [...MAPLIBRE_MODULES, MAPLIBRE_CSS]) {
        this.emitFile({
          type: 'asset',
          fileName,
          source: readFileSync(join(library, 'dist', fileName), 'utf8').replace(
            /\n\/\/# sourceMappingURL=.*$/m,
            '',
          ),
        });
      }
      this.emitFile({
        type: 'asset',
        fileName: 'maplibre-LICENSE.txt',
        source: readFileSync(join(library, 'LICENSE.txt'), 'utf8'),
      });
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
        // The graph clients use worker transport helpers that the main script does not export.
        '@mk7s/holochart-runtime/worker',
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
  {
    entry: 'src/browser-map.ts',
    outDir: 'dist/browser',
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    dts: false,
    deps: {
      alwaysBundle: [/^@mk7s\/holochart(?:\/map|-traces-map|-render\/picking)$/],
      neverBundle: Object.keys(ADDON_GLOBALS),
      onlyBundle: false,
    },
    inputOptions: { resolve: { conditionNames: ['source', 'browser', 'import', 'default'] } },
    outputOptions: {
      entryFileNames: TILE_MAP_SCRIPT,
      globals: ADDON_GLOBALS,
      banner: addonBanner(TILE_MAP_SCRIPT),
    },
    plugins: [...productionPlugins(), tileMapAssets()],
  },
  {
    entry: '../traces-map/src/maki-icons.ts',
    outDir: 'dist/browser',
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    dts: false,
    clean: false,
    outputOptions: { entryFileNames: TILE_MAP_MAKI },
  },
  // Tile maps paint their basemap under the figure. The ordinary classic export companions
  // omit underlay compositing, so serve these variants for headless tile maps.
  {
    entry: '../../scripts/build/iife-raster-entry.ts',
    outDir: 'dist/browser',
    format: 'iife',
    globalName: 'HolochartRaster',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    dts: false,
    clean: false,
    outputOptions: { entryFileNames: TILE_MAP_RASTER },
    plugins: [...productionPlugins()],
  },
  {
    entry: '../runtime/src/export/svg.ts',
    outDir: 'dist/browser',
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    dts: false,
    clean: false,
    deps: { alwaysBundle: [/^@mk7s\/holochart-render(?:\/line-geometry)?$/] },
    outputOptions: { entryFileNames: TILE_MAP_SVG },
    plugins: [svgScriptRendererPlugin()],
  },
]);
