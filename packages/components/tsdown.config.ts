import { defineConfig } from 'tsdown';
import { libraryConfig } from '../../scripts/build/tsdown-preset.ts';

/**
 * The views loaded on first use (`src/shared/lazy-view.ts`), by component: the modules the
 * components import with a dynamic `import()`.
 */
const LAZY_VIEW =
  /[\\/]src[\\/](?:(updatemenus|sliders|rangeslider|selections)[\\/]view|rangeselector[\\/](rangeselector))\.ts$/;
/** Modules only those views import (the API commands of update menus and sliders). */
const LAZY_ONLY = /[\\/]src[\\/]updatemenus[\\/]commands\.ts$/;

/**
 * Modules of the modebar and annotation views that another chunk uses too: the package entry
 * exports the icons, and the editing controls read the annotation geometry.
 */
const SHARED_VIEW = /[\\/]src[\\/](modebar|annotations)[\\/](icons|layout)\.ts$/;

/**
 * The DOM helpers every on-demand control shares (0.5 kB) stay with the loader of those controls,
 * which the package entry always imports. In a chunk of their own they would be one more request
 * for each figure with a control.
 */
const codeSplitting = {
  includeDependenciesRecursively: false,
  groups: [{ name: 'lazy-view', test: /[\\/]src[\\/]shared[\\/](?:lazy-view|dom)\.ts$/ }],
};

/**
 * Chunk file names: the lazily loaded views are `controls-<component>-<hash>.js`, and code only
 * they share `controls-shared-<hash>.js`, so apps (and the size report,
 * `tests/bundle/size/entries.ts`) can tell them apart; other chunks keep rolldown's
 * `[name]-[hash].js`.
 */
function chunkFileNames(suffix: string) {
  return (chunk: { facadeModuleId: string | null; moduleIds: readonly string[] }): string => {
    const id = chunk.facadeModuleId;
    const overlay =
      id && /[\\/]src[\\/](annotations|colorbar|legend|modebar)[\\/]view\.ts$/.exec(id)?.[1];
    if (overlay) return `${overlay}-view-[hash]${suffix}`;
    const shared = chunk.moduleIds.length === 1 && SHARED_VIEW.exec(chunk.moduleIds[0]!);
    if (shared) return `${shared[1]}-view-${shared[2]}-[hash]${suffix}`;
    const match = id ? LAZY_VIEW.exec(id) : null;
    const component = match?.[1] ?? match?.[2];
    if (component) return `controls-${component}-[hash]${suffix}`;
    const lazyOnly =
      chunk.moduleIds.length > 0 && chunk.moduleIds.every((id) => LAZY_ONLY.test(id));
    return lazyOnly ? `controls-shared-[hash]${suffix}` : `[name]-[hash]${suffix}`;
  };
}

/**
 * ESM + one bundled `index.d.ts` (ADR-015). `dist/index.js` has attribute-schema descriptions
 * stripped; `dist/index.development.js` keeps them (`development` export condition, ADR-020).
 * See scripts/build/tsdown-preset.ts.
 *
 * The views of the update menus, sliders, range selector, range slider and selections load on
 * first use (plan E21.6, `src/shared/lazy-view.ts`): nothing imports them statically, so rolldown
 * emits each as its own chunk (`dist/controls-*.js`), which app bundlers split out in turn and the
 * IIFE inlines. Code they share with the entry lands in shared chunks that `index.js` imports.
 */
const [production, development] = libraryConfig({ development: true }) as [
  Record<string, unknown>,
  Record<string, unknown>,
];

export default defineConfig([
  { ...production, outputOptions: { codeSplitting, chunkFileNames: chunkFileNames('.js') } },
  {
    ...development,
    outputOptions: {
      ...(development['outputOptions'] as Record<string, unknown>),
      codeSplitting,
      chunkFileNames: chunkFileNames('.development.js'),
    },
  },
]);
