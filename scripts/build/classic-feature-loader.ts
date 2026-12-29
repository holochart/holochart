import { fileURLToPath } from 'node:url';

const share = /[\\/]components[\\/]src[\\/]modebar[\\/]share-menu-loader\.ts$/;
const slides = /[\\/]components[\\/]src[\\/]modebar[\\/]slide-controls-loader\.ts$/;
const a11y = /[\\/]runtime[\\/]src[\\/]a11y[\\/]features\.ts$/;
const raster = /[\\/]runtime[\\/]src[\\/]export[\\/]raster-loader\.ts$/;
const csv = /[\\/]runtime[\\/]src[\\/]export[\\/]csv-loader\.ts$/;
const status = /[\\/]components[\\/]src[\\/]modebar[\\/]plot-export-status-loader\.ts$/;
const selection = /[\\/]components[\\/]src[\\/]selections[\\/]loader\.ts$/;
const overlayView = /[\\/]components[\\/]src[\\/](colorbar|legend)[\\/]loader\.ts$/;
const overlayLoaders = { colorbar: 'loadColorbarView', legend: 'loadLegendView' } as const;
/** Modules whose one dynamic import reads a companion script, by the end of their path. */
const COMPANIONS: Readonly<Record<string, readonly [specifier: string, name: string]>> = {
  'runtime/src/pipeline/objects.ts': ['./objects-place.ts', 'objects'],
  'components/src/updatemenus/updatemenus.ts': ['./view.ts', 'controls'],
  'components/src/sliders/sliders.ts': ['./view.ts', 'controls'],
  'components/src/rangeslider/rangeslider.ts': ['./view.ts', 'controls'],
  'components/src/rangeselector/component.ts': ['./rangeselector.ts', 'controls'],
  'traces-basic/src/scatter/density-loader.ts': ['./density.ts', 'density'],
  'runtime/src/pipeline/animation.ts': ['../anim/animation.ts', 'animation'],
  'runtime/src/pipeline/run.ts': ['@mk7s/holochart-core/load', 'datasets'],
  'components/src/shared/editing.ts': ['./edit-controls.ts', 'editing'],
};
const companionImport =
  /[\\/](runtime[\\/]src[\\/]pipeline[\\/](?:objects|animation|run)|components[\\/]src[\\/](?:updatemenus[\\/]updatemenus|sliders[\\/]sliders|rangeslider[\\/]rangeslider|rangeselector[\\/]component|shared[\\/]editing)|traces-basic[\\/]src[\\/]scatter[\\/]density-loader)\.ts$/;
const helper = fileURLToPath(
  new URL('../../packages/holochart/src/iife/companion.ts', import.meta.url),
);
const fromHelper = JSON.stringify(helper);
const featureLoader = JSON.stringify(
  fileURLToPath(new URL('../../packages/holochart/src/iife/feature-loader.ts', import.meta.url)),
);
const exportLoader = 'holochart:load-classic-raster';

const inlineView = /[\\/]components[\\/]src[\\/](annotations|modebar)[\\/]renderer\.ts$/;
const inlineFactories = {
  annotations: 'createAnnotationsView',
  modebar: 'createModebarComponentView',
} as const;

/** The classic scripts contain the annotation and modebar views: create them synchronously. */
export function classicInlineViewsPlugin() {
  return {
    name: 'holochart:classic-inline-views',
    load(id: string) {
      const view = inlineView.exec(id)?.[1] as keyof typeof inlineFactories | undefined;
      if (view)
        return `
        import { ${inlineFactories[view]} as create } from './view.ts';
        export const ${view}Renderer = { create };
      `;
    },
  };
}

/** Keep optional features out of the main classic script, with no changes to the ESM split. */
export function classicFeatureLoaderPlugin(traceLoader?: string) {
  return {
    name: 'holochart:classic-feature-loader',
    transform: {
      filter: { id: companionImport },
      handler(code: string, id: string) {
        const module = companionImport.exec(id)?.[1]?.replaceAll('\\', '/');
        const [specifier, name] = COMPANIONS[`${module}.ts`]!;
        let found = 0;
        // The dynamic import, not the `typeof import(…)` type of the module.
        const rerouted = code.replace(/(?<!typeof )import\('([^']+)'\)/g, (call, path) => {
          if (path !== specifier) return call;
          found++;
          // Padded to the same length: the sourcemap stays right.
          return `__hc('${name}')`.padEnd(call.length);
        });
        if (found !== 1) throw new Error(`Expected one import('${specifier}') in ${id}.`);
        return {
          code: `${rerouted}
            import { loadFeature as __hc } from ${featureLoader};`,
          map: null,
        };
      },
    },
    resolveId(id: string) {
      if (id === exportLoader) return `\0${id}`;
    },
    load(id: string) {
      if (traceLoader && /[\\/]runtime[\\/]src[\\/]pipeline[\\/]trace-modules\.ts$/.test(id))
        return `
        export { loadClassicTraces as prepareModules } from ${JSON.stringify(traceLoader)};
        export const completeModules = () => {};
      `;
      if (share.test(id))
        return `
        import { companion } from ${fromHelper};
        const loader = companion('share', 'HolochartShare');
        export const provideShareMenu = fn => loader.provide({ openChartShare: fn });
        export const loadShareMenu = async doc => (await loader.load(doc)).openChartShare;
      `;
      if (slides.test(id))
        return `
        import { companion } from ${fromHelper};
        const loader = companion('slides', 'HolochartSlides');
        export const provideSlideControls = loader.provide;
        export const loadSlideControls = async doc => (await loader.load(doc)).mountSlideControls;
      `;
      if (a11y.test(id))
        return `
        import { companion } from ${fromHelper};
        const loader = companion('a11y', 'HolochartA11y');
        export const provideA11yFeatures = loader.provide;
        export const loadChartSummary = loader.load;
        export const loadTraceFacts = loader.load;
        export const loadDataTable = loader.load;
      `;
      if (raster.test(id))
        return `
        import { loader } from '${exportLoader}';
        export const provideRasterExport = loader.provide;
        export const loadRasterExport = loader.load;
      `;
      if (csv.test(id))
        return `export { loadRasterExport as loadCsvExport } from './raster-loader.ts';`;
      if (status.test(id)) return `export { load as loadPlotExportStatus } from '${exportLoader}';`;
      if (id === `\0${exportLoader}`)
        return `import { companion } from ${fromHelper};
        export const loader = companion('raster', 'HolochartRaster');
        export const load = loader.load;`;
      const overlay = overlayView.exec(id)?.[1] as keyof typeof overlayLoaders | undefined;
      if (overlay) {
        const script = fileURLToPath(
          new URL(`../../packages/holochart/src/iife/${overlay}.ts`, import.meta.url),
        );
        return `export { ${overlayLoaders[overlay]} } from ${JSON.stringify(script)};`;
      }
      if (selection.test(id))
        return `
        import { companion } from ${fromHelper};
        const loader = companion('selection', 'HolochartSelection');
        export const provideSelectionView = loader.provide;
        export const loadSelectionView = loader.load;
      `;
    },
  };
}
