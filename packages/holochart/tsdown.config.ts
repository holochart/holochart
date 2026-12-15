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
  iifeGeoAddonPlugin,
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
import { scriptAssetBasePlugin } from '../../scripts/build/script-asset-base.ts';
import { classicFeatureLoaderPlugin } from '../../scripts/build/classic-feature-loader.ts';
import { classicCompressPlugin } from '../../scripts/build/classic-compress.ts';
import {
  svgScriptExportPlugin,
  svgScriptRendererPlugin,
} from '../../scripts/build/svg-script-export.ts';
import { worker3DScriptPlugin } from '../../scripts/build/3d-script-worker.ts';
import { iifeAllWorkersPlugin } from '../../scripts/build/iife-all-workers.ts';
import { iifeAllPdfPlugin } from '../../scripts/build/iife-all-pdf.ts';
import pkg from './package.json' with { type: 'json' };
import { traceEntrypoints } from './src/generated/trace-entry-catalog.ts';

const source = (file: string): string => fileURLToPath(new URL(file, import.meta.url));

/** The built-in default font's face table (render), and its IIFE replacement. */
const FONT_FILES_MODULE = /[\\/]render[\\/]src[\\/]fonts[\\/]default-font-files\.ts$/;
const SCRIPT_FONT_FILES = fileURLToPath(
  new URL('../render/src/fonts/default-font-files.script.ts', import.meta.url),
);
const STANDALONE_FONT_FILES = fileURLToPath(
  new URL('../render/src/fonts/default-font-files.full.ts', import.meta.url),
);

/**
 * IIFE only: resolve the default font's faces to the OTF files shipped next to the script
 * (`dist/fonts/`) instead of the ESM build's lazy `data:` URL chunks, which a single-file bundle
 * would inline (four fonts, ~720 kB) — see render's `src/fonts/default-font-files.script.ts`.
 */
function scriptFontFilesPlugin(standalone = false) {
  return {
    name: 'holochart:script-font-files',
    resolveId(source: string, importer: string | undefined) {
      if (!importer || !source.endsWith('default-font-files.ts')) return null;
      const id = path.resolve(path.dirname(importer), source);
      return FONT_FILES_MODULE.test(id)
        ? standalone
          ? STANDALONE_FONT_FILES
          : SCRIPT_FONT_FILES
        : null;
    },
  };
}

/** A single-file script already contains trace drawing; omit its ESM loading adapters. */
function scriptTraceRendererPlugin() {
  return {
    name: 'holochart:script-trace-renderer',
    load: {
      filter: {
        id: /[\\/]traces-(?:stats[\\/]src[\\/](?:shared[\\/]contour|parcoords|parcats)|hier[\\/]src[\\/](?:shared[\\/]hierarchy-rect|sunburst|sankey)|finance[\\/]src[\\/]indicator|basic[\\/]src[\\/](?:table|pie))[\\/]renderer\.ts$/,
      },
      handler: (id: string) => {
        const family = path.basename(path.dirname(id));
        const factory =
          family === 'contour'
            ? 'createContourRenderer'
            : family === 'hierarchy-rect'
              ? 'rectRenderer'
              : `${family}Renderer`;
        const source = family === 'table' ? './table-trace-view.ts' : './plot.ts';
        return `export { ${factory} } from ${JSON.stringify(source)};\n`;
      },
    },
  };
}

/** The classic scripts already contain these views; create them synchronously. */
function scriptComponentRendererPlugin() {
  return {
    name: 'holochart:script-component-renderer',
    load: {
      filter: {
        id: /[\\/]components[\\/]src[\\/](legend|colorbar|modebar|annotations)[\\/]renderer\.ts$/,
      },
      handler(id: string) {
        const name = path.basename(path.dirname(id));
        const capitalized = name[0]!.toUpperCase() + name.slice(1);
        const factory =
          name === 'modebar' ? 'createModebarComponentView' : `create${capitalized}View`;
        return `import { ${factory} } from './view.ts';\nexport const ${name}Renderer = { create: ${factory} };\n`;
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
 *   out (`tests/bundle/esm-no-distributions.spec.ts`).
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
 *
 * The IIFE sourcemaps map to file names and lines but leave out `sourcesContent` (10 MB of
 * TypeScript sources, most of the package's unpacked size); the ESM build's maps keep theirs.
 */
export default defineConfig([
  {
    entry: {
      index: 'src/index.ts',
      core: 'src/core.ts',
      share: 'src/share.ts',
      element: 'src/element.ts',
      geo: 'src/geo.ts',
      map: 'src/map.ts',
      graph: 'src/graph.ts',
      distributions: 'src/distributions.ts',
      plotly: 'src/plotly.ts',
      ...Object.fromEntries(traceEntrypoints.map((entry) => [entry.output, entry.source])),
    },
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
      scriptTraceRendererPlugin(),
      scriptComponentRendererPlugin(),
      scriptFontFilesPlugin(true),
      iifeAllWorkersPlugin(),
      iifeAllPdfPlugin(),
    ],
    inputOptions: SOURCE_CONDITIONS,
  },
  {
    entry: { 'holochart-element': 'src/iife-element.ts' },
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    sourcemap: true,
    dts: false,
    clean: false,
    define: VERSION_DEFINE,
    outputOptions: { entryFileNames: '[name].iife.min.js', sourcemapExcludeSources: true },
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
      scriptComponentRendererPlugin(),
      scriptAssetBasePlugin(),
      classicFeatureLoaderPlugin(source('./src/iife/family-loader.ts')),
      svgScriptExportPlugin(),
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
    entry: { 'holochart-raster': 'src/iife/raster.ts' },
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
        globalModules: [source('./src/exports-core.ts'), source('./src/iife/addon-shared.ts')],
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
        globalModules: [source('./src/exports-core.ts'), source('./src/iife/addon-shared.ts')],
      }),
    ],
    inputOptions: SOURCE_CONDITIONS,
  },
  ...CLASSIC_FAMILIES.map((family) => {
    const name = `holochart-${family}`;
    const entry = `src/iife/${family}.ts`;
    const globals = classicFamilyGlobals(family);
    const versionCheck = `if(Holochart.__iife.version!==${JSON.stringify(pkg.version)})throw new Error(${JSON.stringify(`[holochart] ${name}.iife.min.js needs the core script of the same version.`)});`;
    const dependencyCheck =
      family === 'sci'
        ? 'if(typeof HolochartStats!=="object"||!HolochartStats.library)throw new Error("[holochart] Load holochart-stats.iife.min.js before the scientific add-on, or use Holochart.preload.");'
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
        scriptTraceRendererPlugin(),
        scriptAssetBasePlugin(true),
        ...(family === 'stats' ? [statsScriptWorkerPlugin()] : []),
        ...(family === 'finance' ? [financeScriptStreamPlugin(), financeScriptViewPlugin()] : []),
        iifeFamilyAddonPlugin(family, {
          threeModule: source('./src/iife/three.ts'),
          entry: source(`./${entry}`),
          globalModules: [source('./src/exports-core.ts'), source('./src/iife/addon-shared.ts')],
          globals,
          ...(family === 'sci' && {
            extraModules: { '@mk7s/holochart-traces-stats': source('./src/iife/stats-shared.ts') },
          }),
        }),
      ],
    };
  }),
]);
