import { geoRotation } from 'd3-geo';
import type { CoordinateFrame, FrameCoordinates } from '@mk7s/holochart-runtime';
import type { GlobeRotation } from './globe-frame.ts';
import type { GeoSubplot } from './subplot.ts';

const frames = new WeakMap<GeoSubplot, CoordinateFrame>();

function seamBetween(
  from: FrameCoordinates,
  to: FrameCoordinates,
  rotate: ReturnType<typeof geoRotation>,
): number | undefined {
  const lon = from.lon!,
    lat = from.lat!;
  const dx = to.lon! - lon,
    dy = to.lat! - lat;
  const span = Math.max(Math.abs(dx), Math.abs(dy));
  if (!Number.isFinite(span) || span === 0 || span > 360) return;
  // Follow the data segment through short angular intervals so that a line through 0°
  // is not mistaken for the shorter great-circle path across the antimeridian.
  const intervals = Math.ceil(span / 45);
  const rotatedLon = (t: number): number => rotate([lon + dx * t, lat + dy * t])[0];
  let previous = rotatedLon(0);
  for (let i = 1; i <= intervals; i++) {
    const next = rotatedLon(i / intervals);
    if (Math.abs(next - previous) > 180) {
      let left = (i - 1) / intervals;
      let right = i / intervals;
      for (let step = 0; step < 30; step++) {
        const t = (left + right) / 2;
        if (rotatedLon(t) > 0 === previous > 0) left = t;
        else right = t;
      }
      // A jump near a projected pole can cross the zero meridian instead.
      if (Math.abs(rotatedLon(left)) > 179 && Math.abs(rotatedLon(right)) > 179)
        return (left + right) / 2;
    }
    previous = next;
  }
}

/** Geographic surface coordinates, following live map/globe projection changes.
 * The globe camera is orthographic and shares the surface projection (GeoSubplot.globeMatrix).
 * Raised regions still use screen-space GPU hit tests when there is no surface inverse.
 */
export function geoCoordinateFrame(subplot: GeoSubplot): CoordinateFrame {
  let frame = frames.get(subplot);
  if (!frame) {
    let rotation: GlobeRotation | undefined;
    let rotate: ReturnType<typeof geoRotation>;
    frame = {
      id: subplot.id,
      kind: 'geo',
      dimensions: ['lon', 'lat'],
      toCoordinates(x, y, out) {
        if (!subplot.contains(x, y)) return false;
        const at = subplot.toSubplot(x, y);
        const lonlat = subplot.view?.invert(at[0], at[1]);
        if (!lonlat) return false;
        out.lon = lonlat[0];
        out.lat = lonlat[1];
        return true;
      },
      toContainer(value, out, clipToViewport = true) {
        const point = subplot.view?.project(value.lon!, value.lat!);
        if (!point) return false;
        out[0] = subplot.rect.x + point[0];
        out[1] = subplot.rect.y + subplot.rect.height - point[1];
        return !clipToViewport || subplot.contains(out[0], out[1]);
      },
      seamBetween(from, to) {
        const view = subplot.view;
        if (view?.mode !== 'unclipped' || view.clipAngle !== null) return;
        const current = view.state.rotation;
        if (current !== rotation) {
          rotation = current;
          rotate = geoRotation([-current.lon, -current.lat, current.roll]);
        }
        return seamBetween(from, to, rotate);
      },
    };
    frames.set(subplot, frame);
  }
  return frame;
}
