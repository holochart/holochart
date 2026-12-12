import type { ArcData } from './primitives/arc.ts';
import type { FillData, FillTriangulation } from './primitives/fill.ts';
import type { LineData } from './primitives/line.ts';
import type { RectData } from './primitives/rect.ts';
import type { TextAnchorX, TextOutline } from './primitives/text-layout.ts';
import type { TextDecorationLines } from './primitives/text-style.ts';
import type { DataTransform, RGBA } from './types.ts';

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
  readonly stroke: Uint8Array;
  readonly transform: DataTransform;
}

/** Positioned, typeset text in viewport-local world coordinates.
 * @experimental
 */
export interface VectorText {
  readonly text: string;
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
