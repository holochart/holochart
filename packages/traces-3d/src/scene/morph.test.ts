import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { SCENE_FOV } from './camera.ts';
import { sceneTransform } from './axes.ts';
import { flatView, viewTweens } from './morph.ts';

/** Where `p` (world) lands in container px, seen by `camera` in viewport `rect`. */
function project(
  view: ReturnType<typeof flatView>,
  rect: { x: number; y: number; width: number; height: number },
  p: Vector3,
): [number, number] {
  const cam = new PerspectiveCamera(SCENE_FOV, rect.width / rect.height, 0.01, 100);
  const c = view.camera;
  cam.up.set(c.up[0], c.up[1], c.up[2]);
  cam.position.set(c.eye[0], c.eye[1], c.eye[2]);
  cam.lookAt(c.center[0], c.center[1], c.center[2]);
  cam.updateMatrixWorld();
  const ndc = p.clone().project(cam);
  return [rect.x + ((ndc.x + 1) / 2) * rect.width, rect.y + ((1 - ndc.y) / 2) * rect.height];
}

describe('flatView (V3-D1)', () => {
  it('draws the flat plane where the 2D chart drew its points', () => {
    const scene = { x: 0, y: 0, width: 600, height: 400 };
    const plot = { x: 80, y: 40, width: 480, height: 300 }; // the 2D plot area, inside the scene's
    const x: [number, number] = [0, 10];
    const y: [number, number] = [0, 5];
    const zWorld = 0.1;
    const view = flatView(scene, plot, x, y, [1, 1, 0.6], zWorld);
    expect(view.aspect[0] / view.aspect[1]).toBeCloseTo(480 / 300, 9);
    expect(view.aspect.slice(1)).toEqual([1, 0.6]);
    const t = sceneTransform([x, y, [0, 1]], view.aspect);
    for (const [dx, dy] of [
      [0, 0],
      [2.5, 1],
      [10, 5],
      [7, 4.2],
    ] as const) {
      const world = new Vector3(dx * t.scaleX + t.offsetX, dy * t.scaleY + t.offsetY, zWorld);
      const [px, py] = project(view, scene, world);
      expect(px).toBeCloseTo(plot.x + (dx / 10) * plot.width, 6);
      expect(py).toBeCloseTo(plot.y + (1 - dy / 5) * plot.height, 6);
    }
  });
});

describe('viewTweens (V3-D1)', () => {
  it('moves camera, aspect ratio and ranges, with aspectmode manual on the way', () => {
    const a = flatView(
      { x: 0, y: 0, width: 400, height: 400 },
      { x: 0, y: 0, width: 400, height: 400 },
      [0, 10],
      [0, 10],
      [1, 1, 1],
      0,
    );
    const b = {
      camera: { eye: [1.25, 1.25, 1.25], center: [0, 0, 0], up: [0, 0, 1] } as const,
      aspect: [2, 1, 1] as [number, number, number],
      x: [-1, 11] as const,
      y: [2, 8] as const,
    };
    const tweens = viewTweens('scene', a, b as never, { x: (v) => v, y: (v) => v });
    const at = (path: string, e: number) => tweens.find((t) => t.path === path)!.tween(e);
    expect(at('scene.aspectmode', 0.3)).toBe('manual');
    expect(at('scene.aspectratio', 1)).toEqual({ x: 2, y: 1, z: 1 });
    expect(at('scene.xaxis.range', 0)).toEqual([0, 10]);
    expect(at('scene.yaxis.range', 0.5)).toEqual([1, 9]);
    const end = at('scene.camera', 1) as { eye: { x: number; z: number }; up: { z: number } };
    expect(end.eye.x).toBeCloseTo(1.25, 9);
    expect(end.up.z).toBeCloseTo(1, 9);
  });
});
