import type { Vec3 } from '@mk7s/holochart-render';
import type { IUniform, Material, Vector3 } from 'three';
import type { SceneLayout } from './layout.ts';

/** Axis bounds in linear data coordinates; reversed axes keep the same clipping volume. */
export interface SceneClip {
  min: Vec3;
  max: Vec3;
}

export function sceneClip(layout: SceneLayout): SceneClip {
  const [x, y, z] = layout.axes;
  return {
    min: [Math.min(...x.range), Math.min(...y.range), Math.min(...z.range)],
    max: [Math.max(...x.range), Math.max(...y.range), Math.max(...z.range)],
  };
}

/** Clip uniforms use the same RTC origin as the instance attributes, before the world transform. */
export function applySceneClip(
  clip: SceneClip | null | undefined,
  origin: Vec3,
  uniforms: { uClipMin: IUniform<Vector3>; uClipMax: IUniform<Vector3> },
): void {
  if (!clip) return;
  uniforms.uClipMin.value.set(
    clip.min[0] - origin[0],
    clip.min[1] - origin[1],
    clip.min[2] - origin[2],
  );
  uniforms.uClipMax.value.set(
    clip.max[0] - origin[0],
    clip.max[1] - origin[1],
    clip.max[2] - origin[2],
  );
}

/** Visible and pick materials compile the same fragment discard, including three.js materials. */
export function setSceneClipDefine(material: Material, enabled: boolean): void {
  const m = material as Material & { defines?: Record<string, unknown> };
  const defines = (m.defines ??= {});
  if (enabled === Object.hasOwn(defines, 'HC_CLIP')) return;
  if (enabled) defines['HC_CLIP'] = '';
  else delete defines['HC_CLIP'];
  material.needsUpdate = true;
}
