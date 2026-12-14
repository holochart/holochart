import { isArrayLike } from '@mk7s/holochart-core';
import type { GeoView } from '../geo/view.ts';
import type { ScattergeoCalc } from './calc.ts';
import type { GeoPositions } from './positions.ts';

const RADIANS = Math.PI / 180;
const STEP = 1e-5;

type Position = [number, number];

export interface MarkerDirections {
  readonly angle: Float32Array;
  /** Marker-only positions with the first point of each disconnected path hidden. */
  readonly x?: Float64Array;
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

/** Convert geographic references to the markers' clockwise screen angles. */
export function markerDirections(
  view: GeoView,
  calc: ScattergeoCalc,
  positions: GeoPositions,
  reference: 'north' | 'previous',
  styleAngle: unknown,
): MarkerDirections {
  const angle = new Float32Array(calc.length);
  const x = reference === 'previous' ? positions.x.slice() : undefined;
  const project = view.projection;
  const { lon, lat } = calc;
  for (let i = 0; i < calc.length; i++) {
    if (!Number.isFinite(positions.x[i])) continue;
    const a = lon[i]!;
    const b = lat[i]!;
    const origin = project([a, b]);
    if (!origin) continue;
    let t: number;
    if (x) {
      if (!Number.isFinite(positions.x[i - 1])) {
        x[i] = NaN;
        continue;
      }
      t = incomingHeading(a, b, lon[i - 1]!, lat[i - 1]!);
    } else {
      const raw = isArrayLike(styleAngle) ? styleAngle[i] : styleAngle;
      t = (typeof raw === 'number' ? raw : 0) * RADIANS;
    }
    const east = projectedDirection(project, a, b, origin, 1, 0);
    const north = projectedDirection(project, a, b, origin, 0, 1);
    const e = Math.cos(t);
    const n = Math.sin(t);
    angle[i] = Math.atan2(e * east[1] + n * north[1], e * east[0] + n * north[0]) / RADIANS;
  }
  return x ? { angle, x } : { angle };
}
