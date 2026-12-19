import type { DataTransform } from '@mk7s/holochart-render';
import type { PolarSubplot } from './subplot.ts';

/** Overlay transform of a subplot: geometric px → overlay world px. */
export function subplotTransform(subplot: PolarSubplot, height: number): DataTransform {
  return { scaleX: 1, scaleY: 1, offsetX: subplot.cx, offsetY: height - subplot.cy };
}
