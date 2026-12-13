import { geoRotation } from 'd3-geo';
import type { CoordinateFrame } from '@mk7s/holochart-runtime';
import type { GlobeRotation } from './globe-frame.ts';
import { objectSeamBetween } from './object-seams.ts';
import { hasSeams } from './projections.ts';
import type { GeoSubplot } from './subplot.ts';

const frames = new WeakMap<GeoSubplot, CoordinateFrame>();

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
        if (!view) return;
        const shape = hasSeams(view.projection)
          ? view.type.endsWith('quincuncial')
            ? 'quincuncial'
            : 'square'
          : undefined;
        if (!shape && (view.mode !== 'unclipped' || view.clipAngle !== null)) return;
        const current = view.state.rotation;
        if (current !== rotation) {
          rotation = current;
          rotate = geoRotation([-current.lon, -current.lat, current.roll]);
        }
        return objectSeamBetween(from, to, rotate, shape);
      },
    };
    frames.set(subplot, frame);
  }
  return frame;
}
