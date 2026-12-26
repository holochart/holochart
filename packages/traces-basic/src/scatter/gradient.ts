/** `marker.gradient`: the attributes in the renderer's terms. */
import { isArrayLike, toRGBA, type FullTrace } from '@mk7s/holochart-core';
import type { MarkerSet, RGBA } from '@mk7s/holochart-render';
import { setMarkerGradient } from '@mk7s/holochart-render/marker-gradient';
import { hasGradient } from './gradient-loader.ts';
import { markerOf } from './style.ts';

/**
 * A color, black without a valid one (Plotly). `toRGBA` makes every fully transparent color black;
 * a gradient that fades out needs the red, green and blue it was given.
 */
export function gradientColor(value: unknown): RGBA {
  const css = String(value ?? '');
  const color = toRGBA(css) ?? [0, 0, 0, 1];
  if (color[3] > 0) return color;
  const opaque = toRGBA(css.replace(/,[^,]*\)$/, ', 1)').replace(/^(#\w{6})00$/, '$1'));
  return opaque ? [opaque[0], opaque[1], opaque[2], 0] : color;
}

/** Bring the gradients of a trace's markers up to date, after the markers themselves. */
export function syncGradient(markers: MarkerSet, trace: FullTrace): void {
  if (!hasGradient(trace)) return setMarkerGradient(markers, undefined);
  const { type, color } = markerOf(trace).gradient!;
  setMarkerGradient(markers, {
    type,
    color:
      isArrayLike(color) && typeof color !== 'string'
        ? Float32Array.from(Array.from(color as ArrayLike<unknown>, gradientColor).flat())
        : gradientColor(color),
  });
}
