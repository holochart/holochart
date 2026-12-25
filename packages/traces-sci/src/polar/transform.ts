import type { DataTransform } from '@mk7s/holochart-render';
import type { PlanarSubplot } from './planar.ts';

/** Overlay transform of a subplot: geometric px → overlay world px. */
export function subplotTransform(
  subplot: Pick<PlanarSubplot, 'cx' | 'cy'>,
  height: number,
): DataTransform {
  return { scaleX: 1, scaleY: 1, offsetX: subplot.cx, offsetY: height - subplot.cy };
}
