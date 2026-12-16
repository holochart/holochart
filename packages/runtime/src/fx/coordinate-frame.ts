import type {
  CoordinateFrame,
  FrameCoordinates,
  HoverContext,
  HoverQuery,
  PixelSelectionRegion,
  SelectionQuery,
} from '../contracts.ts';
import { selectionContains } from './geometry.ts';

/** Test named coordinates against the actual screen gesture, including nonlinear projections. @experimental */
export function coordinateSelectionContains(
  query: SelectionQuery,
  coordinates: FrameCoordinates,
  output: [number, number] = [0, 0],
): boolean {
  if (!query.frame || !query.pixels || !query.frame.toContainer(coordinates, output)) return false;
  return selectionContains(query.pixels, output[0], output[1]);
}

/** Captured interaction context for the trace's own subplot frame. @internal */
export function withCoordinateFrame(
  context: HoverContext,
  frame: CoordinateFrame | undefined,
): HoverContext {
  return frame ? { ...context, coordinateFrame: frame } : context;
}

/** A selection retains screen geometry so nonlinear/wrapped mappings need no bounding-box approximation. @internal */
export function framedSelection(
  query: SelectionQuery,
  frame: CoordinateFrame | undefined,
  pixels: PixelSelectionRegion,
): SelectionQuery {
  return frame ? { ...query, frame, pixels } : query;
}

/** Mutable query storage is reused; a frame must never leak from the previous trace. @internal */
export function mapHoverFrame(
  query: HoverQuery & { frame?: CoordinateFrame; coordinates?: FrameCoordinates },
  context: HoverContext,
  x: number,
  y: number,
  output: Record<string, number>,
): boolean {
  const frame = context.coordinateFrame;
  query.frame = frame;
  query.coordinates = undefined;
  if (!frame) return true;
  for (const key in output) delete output[key];
  if (!frame.toCoordinates(x, y, output)) return false;
  query.coordinates = output;
  return true;
}
