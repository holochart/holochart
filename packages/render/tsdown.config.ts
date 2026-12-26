import path from 'node:path';
import { defineConfig } from 'tsdown';
import { compactShaderModulesPlugin } from '../../scripts/build/shaders.ts';
import { libraryConfig } from '../../scripts/build/tsdown-preset.ts';

/** The lazily loaded fill chunk's entry (plan E21.6, `src/primitives/fill-lazy.ts`). */
const FILL_LAZY = /[\\/]src[\\/]primitives[\\/]fill-lazy\.ts$/;
/** The modules of the fill chunk: the fill primitive and its triangulation code. */
const FILL_MODULE = /[\\/]src[\\/]primitives[\\/]fill(?:-triangulate|-arrangement|\.glsl)?\.ts$/;

/**
 * The lazily loaded picker chunk's entry (GEO8, `src/picking/picker-lazy.ts`): the pickers, for
 * code that picks only in a lazy chunk of its own (a map's 3D globe).
 */
const PICKER_LAZY = /[\\/]src[\\/]picking[\\/]picker-lazy\.ts$/;
/**
 * The modules of the picker chunk: everything of `src/picking/` but the point index, which the
 * 2D hover of every chart uses and `./index.js` therefore has anyway.
 */
const PICKER_MODULE =
  /[\\/]src[\\/]picking[\\/](?:picker|gpu-picking|cpu-picking|pick-id|pick-window|pick-hits|pick\.glsl|mesh-pick-material|object-pick-material|types)\.ts$/;

const CPU_INDEX_LAZY = /[\\/]src[\\/]picking[\\/]cpu-index-preparation\.ts$/;

/**
 * Main build: the dynamic `import()` of a lazy entry (`fill-loader.ts` → `./fill-lazy.ts`,
 * `picker-loader.ts` → `./picker-lazy.ts`) stays a dynamic import of the separately built file
 * (below) instead of pointing into `index.js`, which also contains that code for the public
 * exports.
 */
function lazyImport(entry: RegExp, file: string) {
  return {
    name: `holochart:lazy-import:${file}`,
    resolveId(source: string, importer: string | undefined) {
      if (!importer || !source.endsWith(`${file}.ts`)) return null;
      const id = path.resolve(path.dirname(importer), source);
      return entry.test(id) ? { id: `./${file}.js`, external: true } : null;
    },
  };
}

/**
 * Lazy chunk build: the chunk bundles its own modules and imports the rest from the shared render
 * entry. The picker and fill use `index.js`. CPU index preparation only needs `picking.js`.
 */
function sharedFromIndex(entry: RegExp, own: RegExp, sharedEntry: string) {
  return {
    name: 'holochart:lazy-shared-from-index',
    resolveId(source: string, importer: string | undefined) {
      if (!importer || !source.startsWith('.')) return null;
      const id = path.resolve(path.dirname(importer), source);
      return entry.test(id) || own.test(id) ? null : { id: sharedEntry, external: true };
    },
  };
}

/** The build of one lazy chunk: `dist/<name>.js`. */
function lazyChunk(
  name: string,
  source: string,
  entry: RegExp,
  own: RegExp,
  shared = './index.js',
) {
  return {
    entry: { [name]: source },
    format: 'esm' as const,
    platform: 'neutral' as const,
    target: 'es2022',
    sourcemap: true,
    dts: false,
    // Every build writes to dist/; tsdown cleans once for all configs before building.
    clean: false,
    plugins: [compactShaderModulesPlugin(), sharedFromIndex(entry, own, shared)],
  };
}

/**
 * ESM + one bundled `index.d.ts` (ADR-015). The production strip-descriptions plugin (ADR-020)
 * runs here too; this package declares no attribute schemas, so it has no development build.
 * See scripts/build/tsdown-preset.ts.
 *
 * Plus `dist/fill-lazy.js`, the fill code loaded on first use (plan E21.6; see
 * `src/primitives/fill-lazy.ts` for why it is its own build rather than a split chunk), and
 * `dist/picker-lazy.js`, the pickers for code that picks from a lazy chunk (GEO8; see
 * `src/picking/picker-lazy.ts`).
 */
const [main] = libraryConfig() as [Record<string, unknown>];
const publicEntries = {
  index: 'src/index.ts',
  geometry: 'src/geometry.ts',
  'marker-gradient': 'src/marker-gradient.ts',
  picking: 'src/picking.ts',
};
const pickerLazy = lazyChunk(
  'picker-lazy',
  'src/picking/picker-lazy.ts',
  PICKER_LAZY,
  PICKER_MODULE,
);

export default defineConfig([
  {
    ...main,
    dts: false,
    inputOptions: { resolve: { mainFields: ['module', 'main'] } },
    // Ship the adapted glyph atlas to consumers, independent of their bundler plugins.
    deps: {
      alwaysBundle: [/^troika-/, /^webgl-sdf-generator$/, /^bidi-js$/],
    },
    entry: {
      ...publicEntries,
      // Internal output boundaries keep shared state, transforms and built-in shapes from
      // pulling in the text renderer or custom symbol registry while a consumer loads them lazily.
      'text-primitive': 'src/primitives/text.ts',
      'text-state': 'src/primitives/text-state.ts',
      precision: 'src/precision.ts',
      types: 'src/types.ts',
      'symbol-registry': 'src/markers/symbol-registry.ts',
      'marker-shapes': 'src/markers/symbols.ts',
      // Only annotations draw arrows, and their view loads on first use.
      'arrow-geometry': 'src/primitives/arrow-geometry.ts',
    },
    // Few figures draw images. In a chunk of its own, an application whose lazy chunks alone draw
    // them doesn't download the primitive with `index.js`.
    outputOptions: {
      ...(main['outputOptions'] as Record<string, unknown>),
      codeSplitting: {
        includeDependenciesRecursively: false,
        groups: [{ name: 'image', test: /[\\/]src[\\/]primitives[\\/]image\.ts$/ }],
      },
    },
    plugins: [
      ...(main['plugins'] as unknown[]),
      lazyImport(FILL_LAZY, 'fill-lazy'),
      lazyImport(PICKER_LAZY, 'picker-lazy'),
      lazyImport(CPU_INDEX_LAZY, 'cpu-index-preparation'),
    ],
  },
  {
    ...main,
    clean: false,
    // Bundle declarations from the public entries only. The JS split points are private.
    entry: publicEntries,
    dts: { ...(main['dts'] as object), emitDtsOnly: true },
  },
  // Keep the CPU copies of the line shader independent from the renderer entry's chunks.
  // Applications can then tree-shake the copies on index.js and load these on first SVG export.
  { ...main, entry: { 'line-geometry': 'src/line-geometry.ts' } },
  // Its own copies of the line stream helpers, for the same reason: loaded on the first append.
  { ...main, entry: { 'line-splice': 'src/line-splice.ts' } },
  // Its own copies of the line stream helpers, for the same reason: only price bars load it.
  { ...main, entry: { 'line-append': 'src/line-append.ts' } },
  lazyChunk('fill-lazy', 'src/primitives/fill-lazy.ts', FILL_LAZY, FILL_MODULE),
  {
    ...pickerLazy,
    plugins: [lazyImport(CPU_INDEX_LAZY, 'cpu-index-preparation'), ...pickerLazy.plugins],
  },
  lazyChunk(
    'cpu-index-preparation',
    'src/picking/cpu-index-preparation.ts',
    CPU_INDEX_LAZY,
    CPU_INDEX_LAZY,
    './picking.js',
  ),
]);
