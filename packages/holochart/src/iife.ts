/**
 * Entry of `holochart.iife.min.js`, the script-tag build (ADR-015): the 2D bundle
 * (`bundle-2d.ts`) as `window.Holochart`, plus what the `holochart-3d.iife.min.js` add-on uses
 * and is not API: the handle `Holochart.__iife` (`iife/host.ts`) and the packages' `@internal`
 * exports the 3D code imports (`iife/addon-shared.ts`).
 */
import { companion } from './iife/companion.ts';
import { provideLazy3D, type IIFEHost, type PresentationModules } from './iife/host.ts';
import { gridA11y, lazyA11y, provideTraceKeyboard } from './iife/trace-keyboard.ts';
import { provideTableView } from './iife/table.ts';
import { loadSankeyView, provideSankeyView } from './iife/sankey.ts';
import { provideColorbarView } from './iife/colorbar.ts';
import { provideFamily } from './iife/family-loader.ts';
import { provideFeature } from './iife/feature-loader.ts';
import { provideLegendView } from './iife/legend.ts';
import { provideSelectionView, provideShareMenu } from '@mk7s/holochart-components';
import { provideA11yFeatures, provideRasterExport } from '@mk7s/holochart-runtime';
import { scriptAssetURL } from 'holochart:script-asset-base';
import * as three from './iife/three.ts';

export * from './bundle-2d.ts';
export * from './iife/addon-shared.ts';
export { preload } from './iife/family-loader.ts';

const presentation = companion<PresentationModules>('presentation', 'HolochartPresentation');

/** Internal: the handle add-on scripts use (`iife/host.ts`). Not public API. */
export const __iife: IIFEHost = {
  version: __HOLOCHART_VERSION__,
  three,
  assetURL: scriptAssetURL,
  provideLazy3D,
  loadPresentation: presentation.load,
  providePresentation: presentation.provide,
  provideShareMenu,
  provideA11yFeatures,
  provideTraceKeyboard,
  lazyA11y,
  gridA11y,
  provideTableView,
  loadSankeyView,
  provideFamily,
  provideFeature,
  provideSankeyView,
  provideRasterExport,
  provideSelectionView,
  provideColorbarView,
  provideLegendView,
};
