import { isArrayLike } from '@mk7s/holochart-core';
import type { GeoView } from '../geo/view.ts';
import type { ScattergeoCalc } from './calc.ts';
import type { GeoPositions } from './positions.ts';

const RADIANS = Math.PI / 180;
const STEP = 1e-5;

type Position = [number, number];

export interface MarkerDirections {
  readonly angle: Float32Array;
  /** Marker-only positions for offsets and the hidden first point of each disconnected path. */
  readonly x?: Float64Array;
  readonly y?: Float64Array;
}

export interface MarkerDirectionOptions {
  readonly angleref?: unknown;
  readonly angle?: unknown;
  readonly standoff?: unknown;
}

function numberAt(values: unknown, index: number): number {
  const value = isArrayLike(values) ? values[index] : values;
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

/** Unit tangent of the projected meridian or parallel, in screen coordinates (y down). */
function projectedDirection(
  project: GeoView['projection'],
  lon: number,
  lat: number,
  origin: Position,
  dx: number,
  dy: number,
): Position {
  // The shorter finite difference stays on the same side of a projection seam. A one-sided
  // difference also works at a pole or at the edge of an inset.
  let best = Infinity;
  let direction: Position = [dx, -dy];
  for (const sense of [1, -1]) {
    const p = project([lon + STEP * dx * sense, lat + STEP * dy * sense]);
    if (!p) continue;
    const x = p[0] - origin[0];
    const y = p[1] - origin[1];
    const length = Math.hypot(x, y);
    if (length > 0 && length < best) {
      direction = [(sense * x) / length, (sense * y) / length];
      best = length;
    }
  }
  return direction;
}

/** The incoming course at a point is the reverse of the bearing back to its predecessor. */
function incomingHeading(lon: number, lat: number, previousLon: number, previousLat: number) {
  const phi = lat * RADIANS;
  const prevPhi = previousLat * RADIANS;
  const delta = (previousLon - lon) * RADIANS;
  const east = Math.sin(delta) * Math.cos(prevPhi);
  const north =
    Math.cos(phi) * Math.sin(prevPhi) - Math.sin(phi) * Math.cos(prevPhi) * Math.cos(delta);
  return -Math.atan2(east, north) - Math.PI;
}

/** Convert geographic references to clockwise angles and CSS-pixel offsets to base positions. */
export function markerDirections(
  view: GeoView,
  calc: ScattergeoCalc,
  positions: GeoPositions,
  { angleref, angle: styleAngle, standoff }: MarkerDirectionOptions,
): MarkerDirections {
  const angle = new Float32Array(calc.length);
  const x = angleref === 'previous' || standoff ? positions.x.slice() : undefined;
  const y = standoff ? positions.y.slice() : undefined;
  const { scaleX, scaleY } = view.transform;
  const project = view.projection;
  const { lon, lat } = calc;
  for (let i = 0; i < calc.length; i++) {
    if (!Number.isFinite(positions.x[i])) continue;
    let t = numberAt(styleAngle, i) * RADIANS;
    if (angleref === 'north' || angleref === 'previous') {
      const a = lon[i]!;
      const b = lat[i]!;
      const origin = project([a, b]);
      if (!origin) continue;
      if (angleref === 'previous' && x) {
        // Only a gap ends a path. A previous point on the far side of a globe still has a bearing.
        if (!Number.isFinite(lon[i - 1])) {
          x[i] = NaN;
          continue;
        }
        t = incomingHeading(a, b, lon[i - 1]!, lat[i - 1]!);
      }
      const east = projectedDirection(project, a, b, origin, 1, 0);
      const north = projectedDirection(project, a, b, origin, 0, 1);
      const e = Math.cos(t);
      const n = Math.sin(t);
      t = Math.atan2(e * east[1] + n * north[1], e * east[0] + n * north[0]);
    }
    angle[i] = t / RADIANS;
    if (x && y) {
      const distance = Math.max(0, numberAt(standoff, i));
      x[i] = positions.x[i]! - (distance * Math.sin(t)) / scaleX;
      y[i] = positions.y[i]! - (distance * Math.cos(t)) / scaleY;
    }
  }
  return { angle, ...(x ? { x } : {}), ...(y ? { y } : {}) };
}
