import { SCRIPT_ASSET_BASE } from './script-asset-base.ts';

const share = /[\\/]components[\\/]src[\\/]modebar[\\/]share-menu-loader\.ts$/;
const slides = /[\\/]components[\\/]src[\\/]modebar[\\/]slide-controls-loader\.ts$/;
const a11y = /[\\/]runtime[\\/]src[\\/]a11y[\\/]features\.ts$/;
const raster = /[\\/]runtime[\\/]src[\\/]export[\\/]raster-loader\.ts$/;
const csv = /[\\/]runtime[\\/]src[\\/]export[\\/]csv-loader\.ts$/;
const status = /[\\/]components[\\/]src[\\/]modebar[\\/]plot-export-status-loader\.ts$/;
const selection = /[\\/]components[\\/]src[\\/]selections[\\/]loader\.ts$/;
const helper = 'holochart:load-classic';
export const CLASSIC_COMPANION = helper;
const exportLoader = 'holochart:load-classic-raster';

/** Keep optional features out of the main classic script, with no changes to the ESM split. */
export function classicFeatureLoaderPlugin(traceLoader?: string) {
  return {
    name: 'holochart:classic-feature-loader',
    resolveId(id: string) {
      if (id === helper || id === exportLoader) return `\0${id}`;
    },
    load(id: string) {
      if (traceLoader && /[\\/]runtime[\\/]src[\\/]pipeline[\\/]trace-modules\.ts$/.test(id))
        return `export { loadClassicTraces as prepareTraceModules } from ${JSON.stringify(traceLoader)};`;
      if (share.test(id))
        return `
        import { companion } from '${helper}';
        const loader = companion('share', 'HolochartShare');
        export const provideShareMenu = fn => loader.provide({ openChartShare: fn });
        export const loadShareMenu = async doc => (await loader.load(doc)).openChartShare;
      `;
      if (slides.test(id))
        return `
        import { companion } from '${helper}';
        const loader = companion('slides', 'HolochartSlides');
        export const provideSlideControls = loader.provide;
        export const loadSlideControls = async doc => (await loader.load(doc)).mountSlideControls;
      `;
      if (a11y.test(id))
        return `
        import { companion } from '${helper}';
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
        return `import { companion } from '${helper}';
        export const loader = companion('raster', 'HolochartRaster');
        export const load = loader.load;`;
      if (selection.test(id))
        return `
        import { companion } from '${helper}';
        const loader = companion('selection', 'HolochartSelection');
        export const provideSelectionView = loader.provide;
        export const loadSelectionView = loader.load;
      `;
      if (id === `\0${helper}`)
        return `
        import { scriptAssetURL } from '${SCRIPT_ASSET_BASE}';
        export function companion(name, globalName) {
          let supplied;
          const requests = new WeakMap();
          return {
            provide(value) { supplied = value; },
            async load(doc = document) {
              if (supplied) return supplied;
              const installed = doc.defaultView?.[globalName];
              if (installed) return installed;
              let pending = requests.get(doc);
              if (!pending) {
                pending = new Promise((resolve, reject) => {
                  const script = doc.createElement('script');
                  script.src = scriptAssetURL('./holochart-' + name + '.iife.min.js').href;
                  const finish = value => {
                    script.remove();
                    if (value) resolve(value);
                    else reject(new Error('The Holochart ' + name + ' companion did not load.'));
                  };
                  script.addEventListener('load', () => finish(doc.defaultView?.[globalName]), { once: true });
                  script.addEventListener('error', () => finish(), { once: true });
                  doc.head.append(script);
                }).catch(error => { requests.delete(doc); throw error; });
                requests.set(doc, pending);
              }
              return pending;
            }
          };
        }
      `;
    },
  };
}
