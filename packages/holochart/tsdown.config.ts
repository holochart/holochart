import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'tsdown';
import {
  ADDON_BANNER,
  ADDON_GLOBALS,
  CLASSIC_FAMILIES,
  addonBanner,
  classicFamilyGlobals,
  iife2DPlugin,
  iife3DAddonPlugin,
  iifeCompanionPlugin,
  iifeGeoAddonPlugin,
  iifePresentationPlugin,
  iifeFamilyAddonPlugin,
} from '../../scripts/build/iife-split.ts';
import {
  DTS_OPTIONS,
  dtsWithoutInternalMembers,
  dtsWithoutMapComment,
  productionPlugins,
} from '../../scripts/build/tsdown-preset.ts';
import { basicScriptWorkerPlugin } from '../../scripts/build/basic-script-worker.ts';
import { statsScriptWorkerPlugin } from '../../scripts/build/stats-script-worker.ts';
import { financeScriptStreamPlugin } from '../../scripts/build/finance-script-stream.ts';
import { financeScriptViewPlugin } from '../../scripts/build/finance-script-view.ts';
import { graphScriptWorkersPlugin } from '../../scripts/build/graph-script-workers.ts';
import { mapScriptAssetsPlugin } from '../../scripts/build/map-script-assets.ts';
import {
  sankeyCompanionPlugin,
  sankeySharedSource,
} from '../../scripts/build/iife-sankey-shared.ts';
import { scriptAssetBasePlugin } from '../../scripts/build/script-asset-base.ts';
import {
  classicFeatureLoaderPlugin,
  classicInlineViewsPlugin,
} from '../../scripts/build/classic-feature-loader.ts';
import { classicCompressPlugin } from '../../scripts/build/classic-compress.ts';
import {
  svgScriptExportPlugin,
  svgScriptRendererPlugin,
} from '../../scripts/build/svg-script-export.ts';
import { worker3DScriptPlugin } from '../../scripts/build/3d-script-worker.ts';
import { iifeAllWorkersPlugin } from '../../scripts/build/iife-all-workers.ts';
import { datasetReadersPlugin } from '../../scripts/build/dataset-readers.ts';
import { iifeAllPdfPlugin } from '../../scripts/build/iife-all-pdf.ts';
import { compactThreeShadersPlugin } from '../../scripts/build/shaders.ts';
import pkg from './package.json' with { type: 'json' };
import entries from './src/generated/entries.json' with { type: 'json' };

const source = (file: string): string => fileURLToPath(new URL(file, import.meta.url));

/** The modules whose exports are the properties of `window.Holochart` (`iife-split.ts`). */
const GLOBAL_MODULES = [
  source('./src/exports-core.ts'),
  source('./src/exports-validate.ts'),
  source('./src/exports-api.ts'),
  source('./src/exports-basic.ts'),
  source('./src/iife/addon-shared.ts'),
];

/** The built-in default font's face table (render), and its IIFE replacement. */
const FONT_FILES_MODULE = /[\\/]render[\\/]src[\\/]fonts[\\/]default-font-files\.ts$/;
const SCRIPT_FONT_FILES = fileURLToPath(
  new URL('../render/src/fonts/default-font-files.script.ts', import.meta.url),
);
const STANDALONE_FONT_FILES = fileURLToPath(
  new URL('../render/src/fonts/default-font-files.full.ts', import.meta.url),
);

/** The ESM build's table of font chunks, which a single-file bundle would inline (~800 kB). */
const FONT_CHUNKS_MODULE = /[\\/]render[\\/]src[\\/]fonts[\\/]font-modules\.ts$/;

/**
 * IIFE only: take the default font's faces from the script (the regular Latin subset) and the OTF
 * files shipped next to it (`dist/fonts/`), instead of the ESM build's lazy `data:` URL chunks: see
 * render's `src/fonts/default-font-files.script.ts`. The `standalone` script has no files next to
 * it and embeds the four full faces.
 */
function scriptFontFilesPlugin(standalone = false) {
  return {
    name: 'holochart:script-font-files',
    resolveId(source: string, importer: string | undefined) {
      if (!importer || !source.endsWith('default-font-files.ts')) return null;
      const id = path.resolve(path.dirname(importer), source);
      if (!FONT_FILES_MODULE.test(id)) return null;
      return standalone ? STANDALONE_FONT_FILES : SCRIPT_FONT_FILES;
    },
    load: {
      filter: { id: FONT_CHUNKS_MODULE },
      handler: () => 'export const FONT_MODULES = {};\n',
    },
  };
}

/**
 * Use classic table and Sankey companions and inline the other trace renderers. A family add-on
 * (`'host'`) loads the Sankey companion through the main script's loader, so a view the page or
 * the headless exporter provided to the main script is the one it uses; the all-in-one script
 * (`'inline'`) has no companions and keeps the table and Sankey views inside.
 */
function scriptTraceRendererPlugin(companions: 'own' | 'host' | 'inline' = 'own') {
  const fromHost = companions === 'host';
  const table = JSON.stringify(source('./src/iife/table.ts'));
  const sankey = JSON.stringify(source('./src/iife/sankey.ts'));
  return {
    name: 'holochart:script-trace-renderer',
    load: {
      filter: {
        id: /[\\/]traces-(?:stats[\\/]src[\\/](?:shared[\\/]contour|parcoords|parcats)|hier[\\/]src[\\/](?:shared[\\/]hierarchy-rect|sunburst|sankey)|finance[\\/]src[\\/]indicator|sci[\\/]src[\\/](?:carpet|ternary|smith)|basic[\\/]src[\\/](?:table|pie))[\\/]renderer\.ts$/,
      },
      handler: (id: string) => {
        const family = path.basename(path.dirname(id));
        if (companions === 'inline' && (family === 'table' || family === 'sankey')) return null;
        if (family === 'table')
          return `
            import { createLazyTraceRenderer } from '@mk7s/holochart-runtime/view';
            import { loadTableView } from ${table};
            export const tableRenderer = createLazyTraceRenderer('table', () =>
              loadTableView().then(module => module.tableRenderer));
            export const loadTableA11y = () => loadTableView().then(module => module.tableA11y);
          `;
        if (family === 'sankey' && fromHost)
          return `
            import { createLazyTraceRenderer } from '@mk7s/holochart-runtime/view';
            ${sankeySharedSource()}
            export const sankeyRenderer = createLazyTraceRenderer('sankey', () =>
              Holochart.__iife.loadSankeyView().then(module => module.sankeyRenderer));
          `;
        if (family === 'sankey')
          return `
            import { createLazyTraceRenderer } from '@mk7s/holochart-runtime/view';
            import { loadSankeyView } from ${sankey};
            export const sankeyRenderer = createLazyTraceRenderer('sankey', () =>
              loadSankeyView().then(module => module.sankeyRenderer));
          `;
        const factory =
          family === 'contour'
            ? 'createContourRenderer'
            : family === 'hierarchy-rect'
              ? 'rectRenderer'
              : `${family}Renderer`;
        return `export { ${factory} } from './plot.ts';\n`;
      },
    },
  };
}

/** The loaders supplied by the classic trace keyboard companion. */
const TRACE_A11Y_LOADER = /[\\/]traces-(?:finance|hier|sci|stats)[\\/]src[\\/]a11y-loader\.ts$/;

/**
 * The classic build resolves all 2D keyboard builders from one sibling script. Each trace
 * still passes the same dependencies as its ESM loader.
 */
function scriptTraceKeyboardPlugin(fromHost = false) {
  const loader = JSON.stringify(source('./src/iife/trace-keyboard.ts'));
  return {
    name: 'holochart:script-trace-keyboard',
    load: {
      filter: { id: TRACE_A11Y_LOADER },
      // A family add-on uses the main script's loader, so every family shares one companion.
      handler: () =>
        fromHost
          ? 'export const lazyA11y = (...args) => Holochart.__iife.lazyA11y(...args);\n' +
            'export const gridA11y = Holochart.__iife.gridA11y;\n'
          : `export { lazyA11y, gridA11y } from ${loader};`,
    },
  };
}

/** The 2.5D view's lazily loaded view (`src/view3d/view.ts`, plan E8.9). */
const VIEW3D_VIEW = /[\\/]src[\\/]view3d[\\/]view\.ts$/;

/**
 * ESM chunk names: the 2.5D view's lazily loaded view is `view3d-<hash>.js`, so apps (and the size
 * report, `tests/bundle/size/entries.ts`) can tell it apart; other chunks keep rolldown's.
 */
function chunkFileNames(chunk: { facadeModuleId: string | null }): string {
  return chunk.facadeModuleId && VIEW3D_VIEW.test(chunk.facadeModuleId)
    ? 'view3d-[hash].js'
    : '[name]-[hash].js';
}

/** Workspace packages resolve through the `source` export condition in the IIFE builds. */
const SOURCE_CONDITIONS = {
  resolve: { conditionNames: ['source', 'browser', 'import', 'module', 'default'] },
};
/** The package version, checked by the 3D add-on against the main script's (`iife/host.ts`). */
const VERSION_DEFINE = { __HOLOCHART_VERSION__: JSON.stringify(pkg.version) };

/**
 * The ESM entries: the full bundle and the family subpaths written by hand, then `/core` and one
 * entry per trace type (`dist/traces/<type>.js`), from the manifest `tools/schema-gen` writes from
 * the full bundle's registry (`src/generated/entries.json`).
 */
const ESM_ENTRIES: Record<string, string> = {
  index: 'src/index.ts',
  share: 'src/share.ts',
  link: 'src/link.ts',
  geo: 'src/geo.ts',
  map: 'src/map.ts',
  graph: 'src/graph.ts',
  decisiontree: 'src/decisiontree.ts',
  distributions: 'src/distributions.ts',
  auto: 'src/auto.ts',
  'setup/core': 'src/setup/core.ts',
  'setup/auto': 'src/setup/auto.ts',
  'setup/decisiontree': 'src/setup/decisiontree.ts',
  'setup/geo': 'src/setup/geo.ts',
  'setup/graph': 'src/setup/graph.ts',
  'setup/graph3d': 'src/setup/graph3d.ts',
  plotly: 'src/plotly.ts',
  validate: 'src/validate.ts',
  [entries.core.dist]: entries.core.source,
  ...Object.fromEntries(entries.types.map((t) => [`traces/${t.type}`, t.source])),
};

/** Features the main script fetches the first time a figure uses one (`classic-feature-loader.ts`). */
const COMPANIONS: readonly {
  name: string;
  folder: string;
  entry: string;
  dependencies?: RegExp;
}[] = [
  {
    name: 'controls',
    folder: 'components',
    entry: '../../scripts/build/iife-controls-entry.ts',
  },
  { name: 'density', folder: 'traces-basic', entry: '../traces-basic/src/scatter/density.ts' },
  { name: 'animation', folder: 'runtime', entry: '../runtime/src/anim/animation.ts' },
  {
    name: 'datasets',
    folder: 'core',
    entry: '../core/src/data/load.ts',
    // The Arrow and Parquet readers.
    dependencies:
      /[\\/]node_modules[\\/](?:@uwdata[\\/](?:flechette|wk-geojson)|fflate|fzstd|hyparquet)[\\/]/,
  },
  { name: 'editing', folder: 'components', entry: '../components/src/shared/edit-controls.ts' },
];

/**
 * ESM and classic deliveries (ADR-015):
 *
 * - `dist/index.js` + `dist/index.d.ts`: ESM for bundler users, the full bundle (3D included; its
 *   heavy code is in render's lazy chunks). Holochart packages and `three` (peer dependency,
 *   ADR-003) stay external. The same build has a second entry, `dist/geo.js` + `dist/geo.d.ts`
 *   (`@mk7s/holochart/geo`, ADR-026): it registers the geo package, which `dist/index.js` never
 *   imports (`tests/bundle/esm-no-geo.spec.ts`). A third, `dist/graph.js` + `dist/graph.d.ts`
 *   (`@mk7s/holochart/graph`, ADR-029), does the same for the graph package
 *   (`tests/bundle/esm-no-graph.spec.ts`), and a fourth, `dist/decisiontree.js` +
 *   `dist/decisiontree.d.ts` (`@mk7s/holochart/decisiontree`, ADR-030), for the `decisiontree`
 *   trace alone (`tests/bundle/esm-no-decisiontree.spec.ts`). A fifth, `dist/distributions.js` +
 *   `dist/distributions.d.ts` (`@mk7s/holochart/distributions`, backlog V3-C2), registers the
 *   `ridgeline`, `horizon` and `beeswarm` traces of the stats package, which `dist/index.js` leaves
 *   out (`tests/bundle/esm-no-distributions.spec.ts`). Then `dist/core.js`
 *   (`@mk7s/holochart/core`: the chart API without traces) and one `dist/traces/<type>.js` per
 *   trace type the full bundle registers (`@mk7s/holochart/<type>`), generated from its registry.
 * - `dist/holochart.iife.min.js`: the minified core IIFE for `<script>` / CDN use, exposing
 *   `window.Holochart` with basic traces and automatically loaded family companions. The core
 *   bundles its own `three`. Workspace packages
 *   resolve through the `source` export condition so the bundle and its sourcemap come straight
 *   from TypeScript sources, so the strip-descriptions plugin (ADR-020) runs on them here: the IIFE
 *   ships without attribute-schema descriptions. The built-in default font (TeX Gyre Heros, plan
 *   E2.18) ships as `dist/fonts/*.otf` with its license, loaded relative to the script when text
 *   first needs a face.
 * - `dist/holochart-all.iife.min.js`: a single script for the headless exporter, inlined MCP App,
 *   and offline embedding. It carries the built-in families and geo package, default fonts,
 *   workers and export renderers without fetching sibling files.
 * - `dist/holochart-3d.iife.min.js`: the 3D add-on (`src/iife-3d.ts`), loaded after the main
 *   script. It bundles only the 3D package and render's 3D chunks; three.js, core, the runtime,
 *   render and traces-basic are the main script's (`scripts/build/iife-split.ts`).
 * - `dist/holochart-geo.iife.min.js`: the geo add-on (`src/iife-geo.ts`, ADR-026), loaded after the
 *   main script like the 3D one: the geo package with its lazy code and the 1:110m basemap. The
 *   1:50m data is two files next to it, `dist/holochart-geo-{base,extras}-50m.json`.
 * - `dist/holochart-{stats,sci,carpet,contourcarpet,smith,hier,finance,express,graph,graph3d,map}.iife.min.js`: the
 *   chart families the main script loads when a figure needs one. The graph script's workers are in
 *   `dist/graph/`; MapLibre, its worker and stylesheet are in `dist/maplibre/`, and the map's Maki
 *   icons, marker clusters and `layout.map.layers` in `dist/holochart-map-{icons,clusters,layers}.js`,
 *   each fetched on first use.
 *
 * The IIFE sourcemaps map to file names and lines but leave out `sourcesContent` (10 MB of
 * TypeScript sources, most of the package's unpacked size); the ESM build's maps keep theirs.
 */
export default defineConfig([
  {
    entry: ESM_ENTRIES,
    format: 'esm',
    platform: 'neutral',
    target: 'es2022',
    sourcemap: true,
    dts: DTS_OPTIONS,
    clean: true,
    plugins: [...productionPlugins(), dtsWithoutInternalMembers(), dtsWithoutMapComment()],
    outputOptions: { chunkFileNames },
  },
  {
    entry: { 'holochart-all': 'src/iife-all.ts' },
    format: 'iife',
    globalName: 'Holochart',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    sourcemap: true,
    dts: false,
    clean: false,
    outputOptions: { entryFileNames: '[name].iife.min.js', sourcemapExcludeSources: true },
    deps: { alwaysBundle: [/.*/], onlyBundle: false },
    plugins: [
      ...productionPlugins(),
      datasetReadersPlugin(),
      compactThreeShadersPlugin(),
      scriptTraceRendererPlugin('inline'),
      classicInlineViewsPlugin(),
      scriptFontFilesPlugin(true),
      iifeAllWorkersPlugin(),
      iifeAllPdfPlugin(),
      classicCompressPlugin('holochart-all.iife.min.js', { rename: false }),
    ],
    inputOptions: SOURCE_CONDITIONS,
  },
  {
    entry: 'src/element.ts',
    format: 'esm',
    platform: 'neutral',
    target: 'es2022',
    minify: true,
    sourcemap: true,
    dts: DTS_OPTIONS,
    clean: false,
    deps: { neverBundle: ['@mk7s/holochart/auto', '@mk7s/holochart-runtime'], onlyBundle: false },
    plugins: [...productionPlugins(), dtsWithoutInternalMembers(), dtsWithoutMapComment()],
    outputOptions: { chunkFileNames: 'element-[name].js' },
  },
  {
    entry: { holochart: 'src/iife.ts' },
    format: 'iife',
    globalName: 'Holochart',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    sourcemap: true,
    dts: false,
    clean: false,
    outputOptions: { entryFileNames: '[name].iife.min.js', sourcemapExcludeSources: true },
    deps: { alwaysBundle: [/.*/], onlyBundle: false },
    define: VERSION_DEFINE,
    plugins: [
      ...productionPlugins(),
      compactThreeShadersPlugin(),
      scriptFontFilesPlugin(),
      scriptTraceRendererPlugin(),
      classicInlineViewsPlugin(),
      scriptAssetBasePlugin(),
      classicFeatureLoaderPlugin(source('./src/iife/family-loader.ts')),
      svgScriptExportPlugin(),
      basicScriptWorkerPlugin(),
      scriptTraceKeyboardPlugin(),
      iife2DPlugin(source('./src/iife/host.ts')),
      classicCompressPlugin('holochart.iife.min.js'),
    ],
    inputOptions: SOURCE_CONDITIONS,
    // The font files (and their license) the script loads, next to it.
    copy: [{ from: '../render/fonts/*', to: 'dist/fonts' }],
  },
  {
    entry: { 'holochart-a11y': '../runtime/src/a11y/classic-features.ts' },
    format: 'iife',
    globalName: 'HolochartA11y',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    dts: false,
    clean: false,
    outputOptions: {
      entryFileNames: '[name].iife.min.js',
      globals: { '@mk7s/holochart-core': 'Holochart' },
    },
    deps: { neverBundle: ['@mk7s/holochart-core'], onlyBundle: false },
    inputOptions: SOURCE_CONDITIONS,
    plugins: [...productionPlugins()],
  },
  {
    entry: { 'holochart-keyboard': '../../scripts/build/iife-keyboard-entry.ts' },
    format: 'iife',
    globalName: 'HolochartKeyboard',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    dts: false,
    clean: false,
    outputOptions: { entryFileNames: '[name].iife.min.js' },
    plugins: [...productionPlugins()],
  },
  {
    entry: { 'holochart-table': '../../scripts/build/iife-table-entry.ts' },
    format: 'iife',
    globalName: 'HolochartTable',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    dts: false,
    clean: false,
    outputOptions: {
      entryFileNames: '[name].iife.min.js',
      globals: ADDON_GLOBALS,
      banner: addonBanner('holochart-table.iife.min.js'),
    },
    deps: { neverBundle: Object.keys(ADDON_GLOBALS), onlyBundle: false },
    inputOptions: SOURCE_CONDITIONS,
    plugins: [...productionPlugins()],
  },
  {
    entry: { 'holochart-sankey': '../../scripts/build/iife-sankey-entry.ts' },
    format: 'iife',
    globalName: 'HolochartSankey',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    dts: false,
    clean: false,
    outputOptions: {
      entryFileNames: '[name].iife.min.js',
      globals: ADDON_GLOBALS,
      banner: addonBanner('holochart-sankey.iife.min.js'),
    },
    deps: { neverBundle: Object.keys(ADDON_GLOBALS), onlyBundle: false },
    inputOptions: SOURCE_CONDITIONS,
    plugins: [...productionPlugins(), sankeyCompanionPlugin()],
  },
  {
    entry: { 'holochart-share': '../components/src/modebar/share-menu.ts' },
    format: 'iife',
    globalName: 'HolochartShare',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    dts: false,
    clean: false,
    outputOptions: { entryFileNames: '[name].iife.min.js' },
    deps: { alwaysBundle: [/.*/], onlyBundle: false },
    inputOptions: SOURCE_CONDITIONS,
    plugins: [...productionPlugins(), scriptAssetBasePlugin(), classicFeatureLoaderPlugin()],
  },
  {
    entry: { 'holochart-slides': '../components/src/modebar/slide-controls.ts' },
    format: 'iife',
    globalName: 'HolochartSlides',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    dts: false,
    clean: false,
    outputOptions: { entryFileNames: '[name].iife.min.js' },
    plugins: [...productionPlugins()],
  },
  {
    entry: { 'holochart-raster': '../../scripts/build/iife-raster-entry.ts' },
    format: 'iife',
    globalName: 'HolochartRaster',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    dts: false,
    clean: false,
    outputOptions: {
      entryFileNames: '[name].iife.min.js',
      // Nothing reads the global's module tag.
      generatedCode: { symbols: false },
    },
    plugins: [
      ...productionPlugins(),
      classicCompressPlugin('holochart-raster.iife.min.js', { sourcemap: false }),
    ],
  },
  {
    entry: { 'holochart-selection': '../components/src/selections/view.ts' },
    format: 'iife',
    globalName: 'HolochartSelection',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    dts: false,
    clean: false,
    outputOptions: { entryFileNames: '[name].iife.min.js', globals: { ...ADDON_GLOBALS } },
    deps: { neverBundle: Object.keys(ADDON_GLOBALS), onlyBundle: false },
    inputOptions: SOURCE_CONDITIONS,
    plugins: [...productionPlugins()],
  },
  {
    entry: { 'holochart-colorbar': '../components/src/colorbar/view.ts' },
    format: 'iife',
    globalName: 'HolochartColorbar',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    dts: false,
    clean: false,
    outputOptions: {
      entryFileNames: '[name].iife.min.js',
      globals: ADDON_GLOBALS,
      banner: addonBanner('holochart-colorbar.iife.min.js'),
    },
    deps: { neverBundle: Object.keys(ADDON_GLOBALS), onlyBundle: false },
    inputOptions: SOURCE_CONDITIONS,
    plugins: [...productionPlugins()],
  },
  {
    entry: { 'holochart-legend': '../components/src/legend/view.ts' },
    format: 'iife',
    globalName: 'HolochartLegend',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    dts: false,
    clean: false,
    outputOptions: {
      entryFileNames: '[name].iife.min.js',
      globals: ADDON_GLOBALS,
      banner: addonBanner('holochart-legend.iife.min.js'),
    },
    deps: { neverBundle: Object.keys(ADDON_GLOBALS), onlyBundle: false },
    inputOptions: SOURCE_CONDITIONS,
    plugins: [...productionPlugins()],
  },
  ...COMPANIONS.map(({ name, folder, entry, dependencies }) => {
    const file = `holochart-${name}.iife.min.js`;
    return {
      entry: { [`holochart-${name}`]: entry },
      format: 'iife' as const,
      globalName: `Holochart${name[0]!.toUpperCase()}${name.slice(1)}`,
      platform: 'browser' as const,
      target: 'es2022',
      minify: true,
      dts: false,
      clean: false,
      outputOptions: {
        entryFileNames: '[name].iife.min.js',
        globals: ADDON_GLOBALS,
        banner: addonBanner(file),
      },
      deps: { alwaysBundle: [/.*/], onlyBundle: false as const },
      inputOptions: SOURCE_CONDITIONS,
      plugins: [
        ...productionPlugins(),
        datasetReadersPlugin(),
        iifeCompanionPlugin(
          name,
          folder,
          {
            threeModule: source('./src/iife/three.ts'),
            entry: source(`./${entry}`),
            globalModules: GLOBAL_MODULES,
          },
          dependencies,
        ),
        classicCompressPlugin(file, { sourcemap: false }),
      ],
    };
  }),
  {
    entry: { 'holochart-svg-export': '../runtime/src/export/svg.ts' },
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    dts: false,
    clean: false,
    deps: { alwaysBundle: [/^@mk7s\/holochart-render(?:\/line-geometry)?$/] },
    plugins: [svgScriptRendererPlugin()],
  },
  {
    entry: { 'holochart-objects': '../runtime/src/pipeline/objects-place.ts' },
    format: 'iife',
    globalName: 'HolochartObjects',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    dts: false,
    clean: false,
    outputOptions: {
      entryFileNames: '[name].iife.min.js',
      globals: { three: ADDON_GLOBALS['three']! },
      banner: addonBanner('holochart-objects.iife.min.js'),
    },
    deps: { neverBundle: ['three'], onlyBundle: false },
    inputOptions: SOURCE_CONDITIONS,
    plugins: [
      ...productionPlugins(),
      classicCompressPlugin('holochart-objects.iife.min.js', { sourcemap: false }),
    ],
  },
  {
    entry: { 'holochart-pdf-export': '../runtime/src/export/pdf.ts' },
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    dts: false,
    clean: false,
    deps: { alwaysBundle: [/.*/], onlyBundle: false },
  },
  {
    entry: { 'holochart-pptx-export': '../runtime/src/export/pptx.ts' },
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    dts: false,
    clean: false,
    deps: { alwaysBundle: [/.*/], onlyBundle: false },
  },
  {
    entry: { 'holochart-3d': 'src/iife-3d.ts' },
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    sourcemap: true,
    dts: false,
    clean: false,
    outputOptions: {
      entryFileNames: '[name].iife.min.js',
      sourcemapExcludeSources: true,
      globals: { ...ADDON_GLOBALS },
      banner: ADDON_BANNER,
    },
    deps: { alwaysBundle: [/.*/], onlyBundle: false },
    define: VERSION_DEFINE,
    plugins: [
      ...productionPlugins(),
      worker3DScriptPlugin(),
      iife3DAddonPlugin({
        threeModule: source('./src/iife/three.ts'),
        entry: source('./src/iife-3d.ts'),
        globalModules: GLOBAL_MODULES,
      }),
      classicCompressPlugin('holochart-3d.iife.min.js'),
    ],
    inputOptions: SOURCE_CONDITIONS,
  },
  {
    entry: { 'holochart-presentation': '../../scripts/build/iife-presentation-entry.ts' },
    format: 'iife',
    globalName: 'HolochartPresentation',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    dts: false,
    clean: false,
    outputOptions: {
      entryFileNames: '[name].iife.min.js',
      globals: ADDON_GLOBALS,
      banner: addonBanner('holochart-presentation.iife.min.js'),
    },
    deps: { alwaysBundle: [/.*/], onlyBundle: false },
    inputOptions: SOURCE_CONDITIONS,
    plugins: [
      ...productionPlugins(),
      iifePresentationPlugin({
        threeModule: source('./src/iife/three.ts'),
        entry: source('../../scripts/build/iife-presentation-entry.ts'),
        globalModules: GLOBAL_MODULES,
      }),
    ],
  },
  {
    entry: { 'holochart-element': 'src/iife-element.ts' },
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    dts: false,
    clean: false,
    outputOptions: {
      entryFileNames: '[name].iife.min.js',
      globals: ADDON_GLOBALS,
      banner: addonBanner('holochart-element.iife.min.js'),
    },
    deps: { neverBundle: Object.keys(ADDON_GLOBALS), onlyBundle: false },
    inputOptions: SOURCE_CONDITIONS,
    plugins: [
      ...productionPlugins(),
      classicCompressPlugin('holochart-element.iife.min.js', { sourcemap: false }),
    ],
  },
  {
    entry: { 'holochart-element-startup': 'src/element/startup.ts' },
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    dts: false,
    clean: false,
  },
  {
    entry: { 'holochart-geo': 'src/iife-geo.ts' },
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    sourcemap: true,
    dts: false,
    clean: false,
    outputOptions: {
      entryFileNames: '[name].iife.min.js',
      sourcemapExcludeSources: true,
      globals: { ...ADDON_GLOBALS },
      banner: addonBanner('holochart-geo.iife.min.js'),
    },
    deps: { alwaysBundle: [/.*/], onlyBundle: false },
    define: VERSION_DEFINE,
    plugins: [
      ...productionPlugins(),
      iifeGeoAddonPlugin({
        threeModule: source('./src/iife/three.ts'),
        entry: source('./src/iife-geo.ts'),
        globalModules: GLOBAL_MODULES,
      }),
    ],
    inputOptions: SOURCE_CONDITIONS,
  },
  {
    entry: { 'holochart-map-icons': '../traces-map/src/maki-icons.ts' },
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    dts: false,
    clean: false,
  },
  {
    entry: { 'holochart-map-clusters': '../traces-map/src/clusters.ts' },
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    dts: false,
    clean: false,
  },
  {
    entry: { 'holochart-map-layers': '../traces-map/src/layers.ts' },
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    dts: false,
    clean: false,
    deps: { alwaysBundle: [/.*/], onlyBundle: false },
    inputOptions: SOURCE_CONDITIONS,
    plugins: [...productionPlugins()],
  },
  ...CLASSIC_FAMILIES.map((family) => {
    const name = `holochart-${family}`;
    const entry = `src/iife/${family}.ts`;
    const globals = classicFamilyGlobals(family);
    const versionCheck = `if(Holochart.__iife.version!==${JSON.stringify(pkg.version)})throw new Error(${JSON.stringify(`[holochart] ${name}.iife.min.js needs the core script of the same version.`)});`;
    const dependencyCheck =
      family === 'sci' || family === 'contourcarpet'
        ? `if(typeof HolochartStats!="object"||!HolochartStats.library)throw new Error("[holochart] Load holochart-stats.iife.min.js before ${name}.iife.min.js, or use Holochart.preload.");`
        : family === 'graph3d'
          ? 'if(!Holochart.__iife.trace3d)throw new Error("[holochart] graph3d needs holochart-3d.iife.min.js loaded before it is drawn.");'
          : '';
    return {
      entry: { [name]: entry },
      format: 'iife' as const,
      globalName: `Holochart${family[0]!.toUpperCase()}${family.slice(1)}`,
      platform: 'browser' as const,
      target: 'es2022',
      minify: true,
      sourcemap: true,
      dts: false,
      clean: false,
      outputOptions: {
        entryFileNames: '[name].iife.min.js',
        sourcemapExcludeSources: true,
        globals: { ...globals },
        banner: addonBanner(`${name}.iife.min.js`) + versionCheck + dependencyCheck,
      },
      deps: { alwaysBundle: [/.*/], onlyBundle: false as const },
      inputOptions: SOURCE_CONDITIONS,
      plugins: [
        ...productionPlugins(),
        scriptTraceRendererPlugin('host'),
        scriptTraceKeyboardPlugin(true),
        scriptAssetBasePlugin(true),
        ...(family === 'stats' ? [statsScriptWorkerPlugin()] : []),
        ...(family === 'graph' ? [graphScriptWorkersPlugin()] : []),
        ...(family === 'map' ? [mapScriptAssetsPlugin()] : []),
        ...(family === 'finance' ? [financeScriptStreamPlugin(), financeScriptViewPlugin()] : []),
        iifeFamilyAddonPlugin(family, {
          threeModule: source('./src/iife/three.ts'),
          entry: source(`./${entry}`),
          globalModules: GLOBAL_MODULES,
          globals,
          ...((family === 'sci' || family === 'contourcarpet') && {
            extraModules: {
              '@mk7s/holochart-traces-stats': [source('./src/iife/stats-shared.ts')],
            },
          }),
          ...(family === 'graph3d' && {
            extraModules: {
              '@mk7s/holochart-traces-3d': [
                source('./src/exports-3d.ts'),
                source('./src/iife/scene-shared.ts'),
              ],
            },
          }),
        }),
      ],
    };
  }),
]);
