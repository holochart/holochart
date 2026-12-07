import type { CoordinateFrame } from '@mk7s/holochart-runtime';
import type { PolarSubplot } from './subplot.ts';

const frames = new WeakMap<PolarSubplot, CoordinateFrame>();
/** Polar linear radius and angular calc coordinate, following the live subplot view. */
export function polarCoordinateFrame(subplot: PolarSubplot): CoordinateFrame {
  let frame = frames.get(subplot);
  if (!frame) {
    frame = {
      id: subplot.id,
      kind: 'polar',
      dimensions: ['r', 'theta'],
      toCoordinates(x, y, out) {
        const gx = x - subplot.cx,
          gy = subplot.cy - y;
        if (!subplot.inside(gx, gy)) return false;
        out.r = subplot.px2r(Math.hypot(gx, gy));
        out.theta = subplot.g2c(Math.atan2(gy, gx));
        return Number.isFinite(out.r) && Number.isFinite(out.theta);
      },
      toContainer(value, out) {
        const r = value.r!,
          theta = value.theta!;
        if (!Number.isFinite(r) || !Number.isFinite(theta)) return false;
        // r2px applies the same lower-range clamp as the drawn markers.
        const radius = subplot.r2px(r),
          angle = subplot.c2g(theta);
        const x = radius * Math.cos(angle),
          y = radius * Math.sin(angle);
        if (!subplot.inside(x, y)) return false;
        out[0] = subplot.cx + x;
        out[1] = subplot.cy - y;
        return true;
      },
    };
    frames.set(subplot, frame);
  }
  return frame;
}
