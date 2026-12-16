import type { geoRotation } from 'd3-geo';
import type { FrameCoordinates } from '@mk7s/holochart-runtime';

const radians = Math.PI / 180;

// The quincuncial back hemisphere divides into four corners along the planes y = ±z.
function plane([lon, lat]: [number, number], sign: number): number {
  return Math.sin(lon * radians) * Math.cos(lat * radians) + sign * Math.sin(lat * radians);
}

function root(left: number, right: number, value: (t: number) => number, positive: boolean) {
  for (let step = 0; step < 30; step++) {
    const t = (left + right) / 2;
    if (value(t) > 0 === positive) left = t;
    else right = t;
  }
  return (left + right) / 2;
}

/** First cut on a straight segment in data coordinates, sampled in the live projection rotation. */
export function objectSeamBetween(
  from: FrameCoordinates,
  to: FrameCoordinates,
  rotate: ReturnType<typeof geoRotation>,
  shape?: 'square' | 'quincuncial',
): number | undefined {
  const lon = from.lon!,
    lat = from.lat!;
  const dx = to.lon! - lon,
    dy = to.lat! - lat;
  const span = Math.max(Math.abs(dx), Math.abs(dy));
  if (!Number.isFinite(span) || span === 0 || span > 360) return;
  const at = (t: number) => rotate([lon + dx * t, lat + dy * t]);
  // Short intervals distinguish a wrap from a line through 0°, and bracket north and south
  // cuts separately when the data segment traverses more than one corner of the projection.
  const intervals = Math.ceil(span / (shape ? 15 : 45));
  let previous = at(0);
  for (let i = 1; i <= intervals; i++) {
    const left = (i - 1) / intervals;
    const right = i / intervals;
    const next = at(right);
    let first: number | undefined;
    if (shape === 'quincuncial') {
      for (const sign of [-1, 1]) {
        const positive = plane(previous, sign) > 0;
        if (positive === plane(next, sign) > 0) continue;
        const t = root(left, right, (u) => plane(at(u), sign), positive);
        if (Math.abs(at(t)[0]) > 90 && (first === undefined || t < first)) first = t;
      }
    } else if (shape === 'square' && previous[0] > 0 !== next[0] > 0) {
      const t = root(left, right, (u) => Math.sin(at(u)[0] * radians), previous[0] > 0);
      const [x, y] = at(t);
      // The square projections interrupt the zero meridian only toward the poles.
      if (Math.abs(x) > 179 || (Math.abs(x) < 1 && Math.abs(y) > 45)) first = t;
    } else if (Math.abs(next[0] - previous[0]) > 180) {
      const t = root(left, right, (u) => at(u)[0], previous[0] > 0);
      // Near a projected pole the longitude can also jump across the zero meridian.
      if (Math.abs(at(t - 1e-8)[0]) > 179 && Math.abs(at(t + 1e-8)[0]) > 179) first = t;
    }
    if (first !== undefined) return first;
    previous = next;
  }
}
