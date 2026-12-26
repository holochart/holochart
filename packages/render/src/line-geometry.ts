/** Optional CPU line geometry shared by SVG export and the renderer's tests. */
export { dashDistance } from './primitives/line-dash.ts';
export {
  END_BEVEL,
  END_BUTT,
  END_MITER,
  END_ROUND,
  END_SQUARE,
  OWN_EPS,
  computeSegmentFrame,
  quadReach,
} from './primitives/line-join.ts';
export type { LineCap, LineJoin, SegmentEnd, SegmentFrame } from './primitives/line-join.ts';
