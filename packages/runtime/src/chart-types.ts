import type {
  RenderRoot,
  RenderRootOptions,
  ThreeWebGLBackend,
  Viewport,
} from '@mk7s/holochart-render';
import type { Scene } from 'three';
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- API Extractor resolves the TSDoc links below
import type { Chart, createChart } from './chart.ts';
import type { ChartRegistry } from './registry.ts';

/** Options for {@link createChart} that are not part of the figure. */
export interface ChartOptions {
  /** Registry to resolve trace types and components from. Default: the shared `registry`. */
  registry?: ChartRegistry;
  /** Active frame indicator for a snapshot that already contains the frame's edits. */
  initialFrame?: string;
  /**
   * Low-level render-root options (tests inject a fake renderer and frame scheduler here). A
   * `pixelRatio` here wins over `config.pixelRatio` (image export renders at its `scale`).
   */
  renderRoot?: Pick<
    RenderRootOptions,
    'createRenderer' | 'scheduler' | 'preserveDrawingBuffer' | 'pixelRatio'
  >;
}

/** A partial figure for {@link Chart.update}: merged into the current figure. */
export interface FigurePatch {
  /** Per-trace patches, matched to `options.traces` (or to trace `i` for `data[i]`). */
  data?: readonly (Readonly<Record<string, unknown>> | null | undefined)[];
  layout?: Readonly<Record<string, unknown>>;
  /** Changing config re-creates the chart's renderer. */
  config?: Readonly<Record<string, unknown>>;
}

/**
 * Escape hatches into three.js (plan §7.2, E8.13). `renderer` and `scene` are three.js objects;
 * the members typed by the render package (`root`, `overlay`, `viewports`, `subplot`) are
 * experimental like that package.
 */
export interface ChartThree extends ThreeWebGLBackend {
  /**
   * The renderer that draws this chart. With `config.sharedRenderer` it also draws other charts,
   * and its `domElement` is not this chart's canvas: use `root.canvas`.
   */
  readonly backend: 'three-webgl';
  readonly renderer: ThreeWebGLBackend['renderer'];
  /** The render root: render loop, viewports, resources. @experimental */
  readonly root: RenderRoot;
  /** The overlay viewport's scene (paper-space, drawn last): add custom objects here. */
  readonly scene: Scene;
  /** The overlay viewport. @experimental */
  readonly overlay: Viewport;
  /** Every viewport, in draw order. @experimental */
  readonly viewports: readonly Viewport[];
  /** The viewport of a cartesian subplot (`'xy'`, `'x2y2'`). @experimental */
  subplot(id: string): Viewport | undefined;
}
