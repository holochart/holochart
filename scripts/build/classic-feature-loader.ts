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
const objects = /[\\/]runtime[\\/]src[\\/]pipeline[\\/]objects\.ts$/;
const helper = fileURLToPath(
  new URL('../../packages/holochart/src/iife/companion.ts', import.meta.url),
);
const fromHelper = JSON.stringify(helper);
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
      filter: { id: objects },
      handler(code: string) {
        const placement = /(?<!typeof )import\('\.\/objects-place\.ts'\)/g;
        if ([...code.matchAll(placement)].length !== 1)
          throw new Error('Expected one object placement import for the classic companion.');
        return {
          code: `${code.replace(placement, (call) => '__hcLoadObjects()'.padEnd(call.length))}
            import { companion as __hcCompanion } from ${fromHelper};
            const __hcObjects = __hcCompanion('objects', 'HolochartObjects');
            const __hcLoadObjects = async () => globalThis.HolochartObjects ?? __hcObjects.load();`,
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
