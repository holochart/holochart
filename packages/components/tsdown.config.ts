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
 * Modules with a chunk of their own: the views loaded on first use and what only they import.
 * Rolldown splits these at the dynamic imports.
 */
const ON_DEMAND =
  /[\\/](?:view|events|edit|edit-controls|legend-keys|legend-scroll|share-menu|slide-controls|slide-clipboard|plot-clipboard|plot-export-status|[\w-]+-loader|commands|step|rangeselector|actions|shape-actions|buttons|icons|toggle|hit|annotations[\\/]layout|(?:rangeslider|selections)[\\/]geometry)\.ts$/;

/**
 * One chunk per component folder, so an app that registers some components doesn't download the
 * others, and a component loaded on demand (`@mk7s/holochart/core`) stays out of the first
 * download: bundlers place whole modules, and a single `index.js` would put every component in the
 * chunk of the first one used.
 *
 * - The DOM helpers every on-demand control shares (0.5 kB) stay with the loader of those controls.
 *   In a chunk of their own they would be one more request for each figure with a control.
 * - `shared/layers.ts`, `placement.ts`, `shapes.ts` and `dom-colors.ts` serve the components drawn
 *   in the plot area and the boxes around it, which the axes and titles don't need.
 */
const codeSplitting = {
  includeDependenciesRecursively: false,
  groups: [
    { name: 'lazy-view', test: /[\\/]src[\\/]shared[\\/](?:lazy-view|dom)\.ts$/, priority: 2 },
    // Only the shapes view uses these, but the package entry exports some of them.
    {
      name: 'shapes-draw',
      test: /[\\/]src[\\/]shapes[\\/](?:batch|drag|outline)\.ts$/,
      priority: 2,
    },
    {
      name: 'placed',
      test: /[\\/]src[\\/]shared[\\/](?:layers|placement|shapes|dom-colors)\.ts$/,
      priority: 2,
    },
    {
      name: (id: string): string | null =>
        ON_DEMAND.test(id)
          ? null
          : (/[\\/]components[\\/]src[\\/]([a-z]+)[\\/][\w-]+\.ts$/.exec(id)?.[1] ?? null),
      priority: 1,
    },
  ],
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
