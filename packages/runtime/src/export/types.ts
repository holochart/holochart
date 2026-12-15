/**
 * Types of image export (plan E18.1). Kept apart from `image.ts`, which is loaded on demand, so
 * the chart can name them without pulling the export code into every bundle.
 */
import type { RenderRoot } from '@mk7s/holochart-render';
import type { FigureInput } from '@mk7s/holochart-core';

/** Output formats of {@link ToImageOptions.format}. */
export type ImageFormat = 'png' | 'jpeg' | 'webp' | 'svg' | 'pdf' | 'pptx';

/**
 * Options of `chart.toImage` / `toImage(el, …)` (Plotly's `toImage` options, plus `transparent`).
 */
export interface ToImageOptions {
  /** Image format. Default `'png'`. */
  readonly format?: ImageFormat;
  /** Slides use the `slide` theme and presentation lighting. Defaults to the chart's own look. */
  readonly preset?: 'slide-16:9' | 'slide-4:3';
  /** With a slide preset, use 24 px or 32 px base text. Default `'standard'`. */
  readonly projection?: 'standard' | 'large';
  /** Optional HTTP(S) PPTX speaker-notes links, in figure order. Published short links also link the picture. */
  readonly shareUrls?: readonly (string | null)[];
  /**
   * Width of the exported figure in CSS px: the figure is laid out again at this size. Default
   * (also `null`): the chart's current width (`layout.width`, else 700 for a figure object).
   * Slide defaults are 1920 × 1080 and 1440 × 1080. Explicit dimensions still win.
   * PDF page dimensions use 96 CSS pixels per inch (72 PDF points).
   */
  readonly width?: number | null;
  /** Height in CSS px; see {@link width}. */
  readonly height?: number | null;
  /**
   * Pixels per CSS px: the image is `width·scale × height·scale` pixels. Default 1 (not the
   * screen's device pixel ratio, so exports are the same on every screen). For SVG, sets the
   * document dimensions and the resolution of any raster layers, not the vector layout. For
   * PDF, only the resolution of raster layers changes; the physical page stays the same size.
   */
  readonly scale?: number;
  /**
   * Drop the paper background (the default look's `#0a0a0f`), and the plot-area background
   * unless the figure sets `layout.plot_bgcolor` itself, for an image with an alpha channel.
   * Ignored for `jpeg`, which has none. Default `false`.
   */
  readonly transparent?: boolean;
  /** Resolve to the base64 data without the data URL prefix (Plotly). */
  readonly imageDataOnly?: boolean;
  /** Use Chromium's lossless WebP encoder for static posters. @internal */
  readonly losslessWebp?: boolean;
}

/** Options of `chart.downloadImage` / `downloadImage(el, …)`. */
export interface DownloadImageOptions extends ToImageOptions {
  /** File name without extension. Default `'newplot'` (Plotly's). */
  readonly filename?: string;
}

/** What the lazily loaded export code needs from a chart (internal). */
export interface ExportSource {
  /** The figure to draw (the chart's current input, with its interactive selection). */
  readonly figure: FigureInput;
  /** Default size (CSS px) when the options give none. */
  readonly width: number;
  readonly height: number;
  /** The document to create the offscreen host in. */
  readonly document: Document;
  /**
   * Create the offscreen chart in `host` at `pixelRatio`. It shares the source's registry and
   * renderer factory, keeps its drawing buffer, and has no interaction or a11y mirror.
   */
  create(host: HTMLElement, figure: FigureInput, pixelRatio: number): ExportChart;
}

/** The slice of `Chart` the export code uses. */
export interface ExportChart {
  readonly ready: Promise<unknown>;
  readonly three: {
    readonly root: {
      renderNow(): void;
      readonly canvas: HTMLCanvasElement;
      readonly renderer: {
        getContext?(): unknown;
      };
    };
  };
  destroy(): void;
  vectorRoot?(): RenderRoot;
  /** DOM views that paint into an export, in draw order. */
  painters?(): readonly ExportPainter[];
  /** The offscreen chart's accessible description, when requested by a document exporter. */
  describe?(): Promise<
    | {
        label: string;
        summary: string;
        overview: string;
        traces: readonly string[];
      }
    | undefined
  >;
}

/**
 * A layer a view paints into an image export.
 *
 * @example
 * ```ts
 * const watermark: ExportPainter = {
 *   rect: { x: 0, y: 0, width: 120, height: 24 },
 *   paint(g, rect) {
 *     g.fillText('Draft', rect.x + 8, rect.y + 16);
 *   },
 * };
 * ```
 * @experimental
 */
export interface ExportPainter {
  /** Paint behind the figure in ESM builds. By default painters draw over the figure. */
  readonly underlay?: boolean;
  /** Container CSS px, top-left origin. */
  readonly rect: Readonly<{ x: number; y: number; width: number; height: number }>;
  paint(
    g: CanvasRenderingContext2D,
    rect: Readonly<{ x: number; y: number; width: number; height: number }>,
  ): void | Promise<void>;
}
