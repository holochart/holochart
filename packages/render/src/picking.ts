/** Optional pure CPU spatial-index preparation and queries; no GPU or renderer dependencies. */
export { PointIndex, pointInPolygon } from './picking/point-index.ts';
export type { PointIndexOptions } from './picking/point-index.ts';
export { preparePointIndexSteps } from './picking/point-index-steps.ts';
export type { PreparedPointIndex } from './picking/prepared-point-index.ts';
