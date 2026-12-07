import type { CoordinateFrame } from '@mk7s/holochart-runtime';
import type { GeoSubplot } from './subplot.ts';

const frames = new WeakMap<GeoSubplot, CoordinateFrame>();
/** Geographic surface coordinates, following live map/globe projection changes.
 * The globe camera is orthographic and shares the surface projection (GeoSubplot.globeMatrix).
 * Raised regions still use screen-space GPU hit tests when there is no surface inverse.
 */
export function geoCoordinateFrame(subplot: GeoSubplot): CoordinateFrame {
  let frame = frames.get(subplot);
  if (!frame) {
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
      toContainer(value, out) {
        const point = subplot.view?.project(value.lon!, value.lat!);
        if (!point) return false;
        out[0] = subplot.rect.x + point[0];
        out[1] = subplot.rect.y + subplot.rect.height - point[1];
        return subplot.contains(out[0], out[1]);
      },
    };
    frames.set(subplot, frame);
  }
  return frame;
}
