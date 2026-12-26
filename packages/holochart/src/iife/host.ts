/**
 * The handle the script-tag build's add-ons use (ADR-015): `Holochart.__iife`, set by the main
 * script (`holochart.iife.min.js`, `iife.ts`) and read by `holochart-3d.iife.min.js`
 * (`iife-3d.ts`). Internal: not part of the public API, and not in the ESM bundle.
 *
 * The add-on is built with the packages it shares mapped to the main script's instances
 * (`scripts/build/iife-split.ts`): `three` → {@link IIFEHost.three}, `@mk7s/holochart-render` →
 * `Holochart.render`, and core, the runtime, traces-basic and components → `Holochart` itself (the
 * main script has their public exports, and the `@internal` ones the add-on imports:
 * `addon-shared.ts`; the add-on's build checks every name it imports). So a page has one
 * three.js, one registry, one render root implementation and one copy of render's module state.
 */
import type * as Render from '@mk7s/holochart-render';
import type { provideSelectionView, provideShareMenu } from '@mk7s/holochart-components';
import type { provideA11yFeatures, provideRasterExport } from '@mk7s/holochart-runtime';
import type * as Three from './three.ts';
import type { gridA11y, lazyA11y, provideTraceKeyboard } from './trace-keyboard.ts';
import type { provideTableView } from './table.ts';
import type { loadSankeyView, provideSankeyView } from './sankey.ts';
import type { provideFamily } from './family-loader.ts';
import type { provideFeature } from './feature-loader.ts';
import type { provideColorbarView } from './colorbar.ts';
import type { provideLegendView } from './legend.ts';

/** Render's lazily loaded 3D chunks, which the 3D add-on provides to the main script. */
export interface Lazy3DModules {
  mesh: Render.MeshModule;
  'lines-markers-3d': Render.LinesMarkers3DModule;
  /** The 2.5D view and the extrusion primitive (`layout.view3d`, `depth`; plan E8.9). */
  extrusion: Render.ExtrusionModule;
  /** The full bundle's 2.5D view component's view (`view3d/view.ts`). */
  view3d: typeof import('../view3d/view.ts');
  /** Contact shadows and ambient occlusion (`layout.effects`, V3-D3). */
  presentation: Render.PresentationModule;
  /** The full bundle's effects component's view (`effects/view.ts`). */
  effects: typeof import('../effects/view.ts');
}

export type PresentationModules = Pick<Lazy3DModules, 'effects' | 'presentation'>;

export interface IIFEHost {
  /** The package version the main script was built from; the add-on must match it. */
  readonly version: string;
  /** The three.js exports add-ons may use (`three.ts`), from the main script's three.js. */
  readonly three: typeof Three;
  /** Resolve a companion against the core script, not the embedding page. */
  assetURL(file: string, doc?: Document): URL;
  /** Provide one of render's lazily loaded 3D chunks (the add-on, once, when it loads). */
  provideLazy3D<K extends keyof Lazy3DModules>(
    name: K,
    module: Lazy3DModules[K] | (() => Promise<Lazy3DModules[K]>),
  ): void;
  /** The 3D scene contract `graph3d` uses, here and in the headless exporter's graph add-on. */
  trace3d?: typeof import('../exports-3d.ts') & typeof import('./scene-shared.ts');
  readonly provideShareMenu: typeof provideShareMenu;
  readonly provideA11yFeatures: typeof provideA11yFeatures;
  readonly provideTraceKeyboard: typeof provideTraceKeyboard;
  /** The keyboard companion's builders, for the chart family scripts' traces. */
  readonly lazyA11y: typeof lazyA11y;
  readonly gridA11y: typeof gridA11y;
  readonly provideTableView: typeof provideTableView;
  readonly provideSankeyView: typeof provideSankeyView;
  /** The main script's Sankey companion loader, for the hierarchy add-on's Sankey trace. */
  readonly loadSankeyView: typeof loadSankeyView;
  /** What the hierarchy add-on shares with that companion (`scripts/build/iife-sankey-shared.ts`). */
  sankey?: object;
  /** A family script that installed itself (`iife/family-pack.ts`). */
  readonly provideFamily: typeof provideFamily;
  /** A feature companion's module, from a host that inlines it (`iife/feature-loader.ts`). */
  readonly provideFeature: typeof provideFeature;
  loadPresentation(): Promise<PresentationModules>;
  providePresentation(module: PresentationModules): void;
  readonly provideRasterExport: typeof provideRasterExport;
  readonly provideSelectionView: typeof provideSelectionView;
  readonly provideColorbarView: typeof provideColorbarView;
  readonly provideLegendView: typeof provideLegendView;
}

const provided = new Map<keyof Lazy3DModules, unknown>();

/** See {@link IIFEHost.provideLazy3D}. */
export function provideLazy3D<K extends keyof Lazy3DModules>(
  name: K,
  module: Lazy3DModules[K] | (() => Promise<Lazy3DModules[K]>),
): void {
  provided.set(name, module);
}

/**
 * In the main script, render's 3D loaders (`loadMeshModule`, `loadLinesMarkers3D`,
 * `loadExtrusionModule`) call this in
 * place of their dynamic `import()` (the build rewrites them, see `tsdown.config.ts`): the chunk
 * the 3D add-on provided, or a rejection that says to load the add-on.
 */
export function lazy3D<K extends keyof Lazy3DModules>(name: K): Promise<Lazy3DModules[K]> {
  const module = provided.get(name) as
    Lazy3DModules[K] | (() => Promise<Lazy3DModules[K]>) | undefined;
  if (typeof module === 'function') return module();
  if (module) return Promise.resolve(module);
  return Promise.reject(
    new Error(
      `[holochart] 3D code (${name}) is in holochart-3d.iife.min.js: load it after holochart.iife.min.js.`,
    ),
  );
}
