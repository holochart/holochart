import type { VectorGradient } from './markers/gradient.ts';
import type { ArcData } from './primitives/arc.ts';
import type { FillData, FillTriangulation } from './primitives/fill.ts';
import type { LineData } from './primitives/line.ts';
import type { RectData } from './primitives/rect.ts';
import type { TextAnchorX, TextOutline } from './primitives/text-layout.ts';
import type { TextDecorationLines } from './primitives/text-style.ts';
import type { DataTransform, RGBA } from './types.ts';

/**
 * A registered SVG marker path and its placement relative to the marker radius.
 *
 * @example
 * ```ts
 * const pin: VectorMarkerPath = {
 *   path: 'M12 2C8 2 5 5 5 9c0 5 7 13 7 13s7-8 7-13c0-4-3-7-7-7z',
 *   fillRule: 'nonzero',
 *   // A 24 × 24 viewBox anchored at its center spans the marker diameter.
 *   frame: { anchorX: 12, anchorY: 12, radiusScale: 1 / 12, extent: 1 },
 * };
 * ```
 * @experimental
 */
export interface VectorMarkerPath {
  readonly path: string;
  readonly fillRule: 'evenodd' | 'nonzero';
  readonly frame: {
    readonly anchorX: number;
    readonly anchorY: number;
    readonly radiusScale: number;
    readonly extent: number;
  };
}

/** Packed marker data, including the changes made by incremental patches.
 * @experimental
 */
export interface VectorMarkers {
  readonly count: number;
  readonly positions: Float32Array;
  readonly size: Float32Array;
  /** Per marker: stroke width, symbol code, opacity, clockwise rotation. */
  readonly style: Float32Array;
  readonly fill: Uint8Array;
  /** When present, sample the renderer's lookup texture in place of the packed fill bytes. */
  readonly colorscale?: readonly [
    values: Float32Array,
    uniforms: {
      readonly uColorscale: {
        readonly value: { readonly image: { readonly data: ArrayLike<number> | null } } | null;
      };
      readonly uCRange: { readonly value: { readonly x: number; readonly y: number } };
      readonly uReverse: { readonly value: number };
      readonly uNanColor: {
        readonly value: {
          readonly x: number;
          readonly y: number;
          readonly z: number;
          readonly w: number;
        };
      };
    },
  ];
  /** Resolve registered path symbols. A missing path may be an image or a glyph. */
  readonly customPath?: (code: number) => VectorMarkerPath | undefined;
  readonly stroke: Uint8Array;
  /** Gradients of the fills (`setMarkerGradient`), when the markers have any. */
  readonly gradient?: (index: number, fill: RGBA) => VectorGradient | undefined;
  readonly transform: DataTransform;
}

/** Positioned, typeset text in viewport-local world coordinates.
 * @experimental
 */
export interface VectorText {
  readonly text: string;
  /** Typeset lines and their baselines in local, y-up coordinates when text soft-wraps. */
  readonly wrappedLines?: readonly (readonly [text: string, baseline: number])[] | null;
  readonly font: string | null;
  readonly fontSize: number;
  readonly lineHeight: number;
  readonly maxWidth: number;
  readonly anchorX: TextAnchorX;
  readonly textAlign: 'left' | 'center' | 'right';
  readonly color: RGBA;
  readonly outline: TextOutline | null;
  readonly decoration: TextDecorationLines | null;
  readonly rotation: number;
  readonly x: number;
  readonly y: number;
  readonly baseline: number;
  readonly blockWidth: number;
  readonly blockHeight: number;
}

/**
 * Figure-independent handoff from the GPU primitives to a vector exporter. A false result asks
 * the exporter to preserve the original drawing as a raster layer.
 * @experimental
 */
export interface VectorEmitter {
  rect(data: Readonly<RectData>, transform: Readonly<DataTransform>): boolean;
  line(
    data: Readonly<LineData>,
    transform: Readonly<DataTransform>,
    dash: readonly number[],
  ): boolean;
  arc(data: Readonly<ArcData>, transform: Readonly<DataTransform>): boolean;
  /** Triangulated positions give gradient paints the same bounds as the rendered fill. */
  fill(
    data: Readonly<FillData>,
    transform: Readonly<DataTransform>,
    geometry?: Readonly<Pick<FillTriangulation, 'positions' | 'indices'>>,
  ): boolean;
  markers(data: VectorMarkers): boolean;
  text(labels: readonly VectorText[]): boolean;
}
