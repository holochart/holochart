import type { Vec3 } from '@mk7s/holochart-render';
import type { Scene3D } from './scene.ts';
import { closestCorner } from './walls.ts';

/**
 * The far wall of each axis for the scene's camera (the wall drawn behind the data): `1` for the
 * high side (`+a/2`), `0` for the low side, as `walls.ts` picks them.
 */
export function farWalls(scene: Scene3D): [0 | 1, 0 | 1, 0 | 1] {
  const cam = scene.camera;
  const toward: Vec3 =
    scene.projection === 'orthographic'
      ? [cam.eye[0] - cam.center[0], cam.eye[1] - cam.center[1], cam.eye[2] - cam.center[2]]
      : cam.eye;
  const closest = closestCorner(toward);
  return [closest & 1 ? 0 : 1, closest & 2 ? 0 : 1, closest & 4 ? 0 : 1];
}
