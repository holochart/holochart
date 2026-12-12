import type { Viewport } from '@mk7s/holochart-render';
import type { PointIndex } from '@mk7s/holochart-render/picking';
import type { HoverQuery } from '@mk7s/holochart-runtime';
import { Vector4, type Matrix4 } from 'three';

/** Bound a screen rectangle on the Mercator plane. At the horizon, fall back to all points. */
function groundBounds(
  inverse: Matrix4,
  left: number,
  top: number,
  right: number,
  bottom: number,
): [number, number, number, number] | undefined {
  const m = inverse.elements;
  const clip = new Vector4();
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const y of [top, bottom]) {
    for (const x of [left, right]) {
      // Solve for clip-space z at world-space z = 0, then undo the perspective divide.
      const z = -(m[2]! * x + m[6]! * y + m[14]!) / m[10]!;
      clip.set(x, y, z, 1).applyMatrix4(inverse);
      if (!(clip.w > 0) || !Number.isFinite(clip.w)) return;
      minX = Math.min(minX, clip.x / clip.w);
      minY = Math.min(minY, clip.y / clip.w);
      maxX = Math.max(maxX, clip.x / clip.w);
      maxY = Math.max(maxY, clip.y / clip.w);
    }
  }
  return [minX, minY, maxX, maxY];
}

/** Rank Mercator points in CSS pixels using the matrix that draws the density surface. */
export function nearestGroundPoint(
  viewport: Viewport,
  { cx, cy, distance }: Pick<HoverQuery, 'cx' | 'cy' | 'distance'>,
  { x, y }: { x: Float64Array; y: Float64Array },
  index: PointIndex,
) {
  const camera = viewport.projector?.camera;
  if (!camera || !viewport.visible || cx === undefined || cy === undefined) return;
  const { x: left, y: top, width, height } = viewport.rect;
  const px = cx - left;
  const py = cy - top;
  if (!(px >= 0 && py >= 0 && px <= width && py <= height) || width <= 0 || height <= 0) return;

  // Expand the index search by a pixel for roundoff. The final hit uses the exact hover distance.
  const radius = distance + 1;
  const bounds = groundBounds(
    camera.projectionMatrixInverse,
    (2 * Math.max(0, px - radius)) / width - 1,
    1 - (2 * Math.max(0, py - radius)) / height,
    (2 * Math.min(width, px + radius)) / width - 1,
    1 - (2 * Math.min(height, py + radius)) / height,
  );
  const clip = new Vector4();
  let nearest: { pointIndex: number; cx: number; cy: number; distance: number } | undefined;
  for (const i of bounds ? index.withinRect(...bounds) : x.keys()) {
    clip.set(x[i]!, y[i]!, 0, 1).applyMatrix4(camera.projectionMatrix);
    if (!(clip.w > 0 && Math.abs(clip.z) <= clip.w)) continue;
    const screenX = (clip.x / clip.w + 1) * width * 0.5;
    const screenY = (1 - clip.y / clip.w) * height * 0.5;
    if (!(screenX >= 0 && screenY >= 0 && screenX <= width && screenY <= height)) continue;
    const d = Math.hypot(px - screenX, py - screenY);
    if (d <= (nearest?.distance ?? distance))
      nearest = { pointIndex: i, cx: left + screenX, cy: top + screenY, distance: d };
  }
  return nearest;
}
