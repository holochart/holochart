import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'tsdown';
import {
  ADDON_BANNER,
  ADDON_GLOBALS,
  addonBanner,
  iife2DPlugin,
  iife3DAddonPlugin,
  iifeGeoAddonPlugin,
} from '../../scripts/build/iife-split.ts';
import {
  DTS_OPTIONS,
  dtsWithoutInternalMembers,
  dtsWithoutBareImports,
  dtsWithoutMapComment,
  productionPlugins,
} from '../../scripts/build/tsdown-preset.ts';
import { basicScriptWorkerPlugin } from '../../scripts/build/basic-script-worker.ts';
import { statsScriptWorkerPlugin } from '../../scripts/build/stats-script-worker.ts';
import { financeScriptStreamPlugin } from '../../scripts/build/finance-script-stream.ts';
import { financeScriptViewPlugin } from '../../scripts/build/finance-script-view.ts';
import { scriptAssetBasePlugin } from '../../scripts/build/script-asset-base.ts';
import { classicFeatureLoaderPlugin } from '../../scripts/build/classic-feature-loader.ts';
import { classicCompressPlugin } from '../../scripts/build/classic-compress.ts';
import {
  svgScriptExportPlugin,
  svgScriptRendererPlugin,
} from '../../scripts/build/svg-script-export.ts';
import { worker3DScriptPlugin } from '../../scripts/build/3d-script-worker.ts';
import pkg from './package.json' with { type: 'json' };
import entries from './src/generated/entries.json' with { type: 'json' };

const source = (file: string): string => fileURLToPath(new URL(file, import.meta.url));

/** The built-in default font's face table (render), and its IIFE replacement. */
const FONT_FILES_MODULE = /[\\/]render[\\/]src[\\/]fonts[\\/]default-font-files\.ts$/;
const SCRIPT_FONT_FILES = fileURLToPath(
  new URL('../render/src/fonts/default-font-files.script.ts', import.meta.url),
);

/**
 * IIFE only: resolve the default font's faces to the OTF files shipped next to the script
 * (`dist/fonts/`) instead of the ESM build's lazy `data:` URL chunks, which a single-file bundle
 * would inline (four fonts, ~720 kB) — see render's `src/fonts/default-font-files.script.ts`.
 */
function scriptFontFilesPlugin() {
  return {
    name: 'holochart:script-font-files',
    resolveId(source: string, importer: string | undefined) {
      if (!importer || !source.endsWith('default-font-files.ts')) return null;
      const id = path.resolve(path.dirname(importer), source);
      return FONT_FILES_MODULE.test(id) ? SCRIPT_FONT_FILES : null;
    },
  };
}

/** A single-file script already contains trace drawing; omit its ESM loading adapters. */
function scriptTraceRendererPlugin() {
  return {
    name: 'holochart:script-trace-renderer',
    load: {
      filter: {
        id: /[\\/]traces-(?:stats[\\/]src[\\/](?:contour|parcoords|parcats)|hier[\\/]src[\\/](?:treemap|sunburst|sankey)|finance[\\/]src[\\/]indicator|basic[\\/]src[\\/](?:table|pie))[\\/]renderer\.ts$/,
      },
      handler: (id: string) => {
        const family = path.basename(path.dirname(id));
        const factory =
          family === 'contour'
            ? 'createContourRenderer'
            : family === 'treemap'
              ? 'rectRenderer'
              : `${family}Renderer`;
        const source = family === 'table' ? './table-trace-view.ts' : './plot.ts';
        return `export { ${factory} } from ${JSON.stringify(source)};\n`;
      },
    },
  };
}

/** The 2D trace packages' loaders of their accessibility chunks (`src/a11y-loader.ts`, S2.14). */
const TRACE_A11Y_LOADER = /[\\/]traces-(?!3d[\\/])[\w-]+[\\/]src[\\/]a11y-loader\.ts$/;

/**
 * 2D script only: leave out the trace packages' lazily loaded accessibility chunks (the keyboard
 * stops of the hierarchy, flow, statistical, grid, polar and funnelarea traces, backlog S2.14).
 * A single-file script would inline them (about 2.9 kB min+gz), which its size budget has no room
 * for (docs/release/bundle-size.md); their loaders become no-ops, so those traces have no
 * `a11y` and keyboard navigation skips them, as before S2.14. The ESM build loads the chunks on a
 * chart's first keyboard focus, and the 3D add-on carries the 3D package's chunk. Remove this
 * plugin from the 2D script's build to ship them in it.
 */
function scriptWithoutTraceA11yPlugin() {
  return {
    name: 'holochart:script-without-trace-a11y',
    load: {
      filter: { id: TRACE_A11Y_LOADER },
      handler: () =>
        'export const lazyA11y = () => undefined;\nexport const gridA11y = undefined;\n',
    },
  };
}

/** The 2.5D view's lazily loaded view (`src/view3d/view.ts`, plan E8.9). */
const VIEW3D_VIEW = /[\\/]src[\\/]view3d[\\/]view\.ts$/;

/**
 * ESM chunk names: the 2.5D view's lazily loaded view is `view3d-<hash>.js`, so apps (and the size
 * report, `tests/bundle/size/entries.ts`) can tell it apart. The extended trace modules the full
 * bundle shares with the per-type entries (`src/view3d/index.ts`) are `extruded-<hash>.js`; other
 * chunks keep rolldown's names.
 */
function chunkFileNames(chunk: { name: string; facadeModuleId: string | null }): string {
  if (chunk.facadeModuleId && VIEW3D_VIEW.test(chunk.facadeModuleId)) return 'view3d-[hash].js';
  return chunk.name === 'view3d' ? 'extruded-[hash].js' : '[name]-[hash].js';
}

/** Workspace packages resolve through the `source` export condition in the IIFE builds. */
const SOURCE_CONDITIONS = {
  resolve: { conditionNames: ['source', 'browser', 'import', 'module', 'default'] },
};
/** The package version, checked by the 3D add-on against the main script's (`iife/host.ts`). */
const VERSION_DEFINE = { __HOLOCHART_VERSION__: JSON.stringify(pkg.version) };

/**
 * Three builds (ADR-015):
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
 *   out (`tests/bundle/esm-no-distributions.spec.ts`). Then `dist/core.js` (`@mk7s/holochart/core`:
 *   the chart API without traces) and one `dist/traces/<type>.js` per trace type the full bundle
 *   registers (`@mk7s/holochart/<type>`, backlog PL-R2), generated from its registry.
 * - `dist/holochart.iife.min.js`: self-contained, minified IIFE for `<script>` / CDN use, exposing
 *   `window.Holochart`: the 2D bundle (`src/iife.ts`, everything but the 3D package). Everything is
 *   bundled, including `three` (which no longer ships a UMD or global build). Workspace packages
 *   resolve through the `source` export condition so the bundle and its sourcemap come straight
 *   from TypeScript sources, so the strip-descriptions plugin (ADR-020) runs on them here: the IIFE
 *   ships without attribute-schema descriptions. The built-in default font (TeX Gyre Heros, plan
 *   E2.18) ships as `dist/fonts/*.otf` with its license, loaded relative to the script when text
 *   first needs a face.
 * - `dist/holochart-3d.iife.min.js`: the 3D add-on (`src/iife-3d.ts`), loaded after the main
 *   script. It bundles only the 3D package and render's 3D chunks; three.js, core, the runtime,
 *   render and traces-basic are the main script's (`scripts/build/iife-split.ts`).
 * - `dist/holochart-geo.iife.min.js`: the geo add-on (`src/iife-geo.ts`, ADR-026), loaded after the
 *   main script like the 3D one: the geo package with its lazy code and the 1:110m basemap. The
 *   1:50m data is two files next to it, `dist/holochart-geo-{base,extras}-50m.json`.
 *
 * The IIFE sourcemaps map to file names and lines but leave out `sourcesContent` (10 MB of
 * TypeScript sources, most of the package's unpacked size); the ESM build's maps keep theirs.
 */
/**
 * The ESM entries: the full bundle and the family subpaths written by hand, then `/core` and one
 * entry per trace type (`dist/traces/<type>.js`, backlog PL-R2), from the manifest
 * `tools/schema-gen` writes from the full bundle's registry (`src/generated/entries.json`).
 */
const ESM_ENTRIES: Record<string, string> = {
  index: 'src/index.ts',
  share: 'src/share.ts',
  geo: 'src/geo.ts',
  map: 'src/map.ts',
  graph: 'src/graph.ts',
  decisiontree: 'src/decisiontree.ts',
  distributions: 'src/distributions.ts',
  plotly: 'src/plotly.ts',
  [entries.core.dist]: entries.core.source,
  ...Object.fromEntries(entries.types.map((t) => [`traces/${t.type}`, t.source])),
};

export default defineConfig([
  {
    entry: ESM_ENTRIES,
    format: 'esm',
    platform: 'neutral',
    target: 'es2022',
    sourcemap: true,
    dts: DTS_OPTIONS,
    clean: true,
    plugins: [
      ...productionPlugins(),
      dtsWithoutInternalMembers(),
      dtsWithoutMapComment(),
      dtsWithoutBareImports(),
    ],
    outputOptions: { chunkFileNames },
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
      scriptFontFilesPlugin(),
      scriptTraceRendererPlugin(),
      scriptAssetBasePlugin(),
      classicFeatureLoaderPlugin(),
      svgScriptExportPlugin(),
      statsScriptWorkerPlugin(),
      financeScriptStreamPlugin(),
      financeScriptViewPlugin(),
      basicScriptWorkerPlugin(),
      scriptWithoutTraceA11yPlugin(),
      iife2DPlugin(source('./src/iife/host.ts')),
      classicCompressPlugin(),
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
    outputOptions: { entryFileNames: '[name].iife.min.js' },
    plugins: [...productionPlugins()],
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
    entry: { 'holochart-svg-export': '../runtime/src/export/svg.ts' },
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    dts: false,
    clean: false,
    deps: { alwaysBundle: [/^@mk7s\/holochart-render$/] },
    plugins: [svgScriptRendererPlugin()],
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
        globalModules: [
          source('./src/api.ts'),
          source('./src/exports.ts'),
          source('./src/iife/addon-shared.ts'),
        ],
      }),
    ],
    inputOptions: SOURCE_CONDITIONS,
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
        globalModules: [
          source('./src/api.ts'),
          source('./src/exports.ts'),
          source('./src/iife/addon-shared.ts'),
        ],
      }),
    ],
    inputOptions: SOURCE_CONDITIONS,
  },
]);
