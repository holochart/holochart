/**
 * Arrow colors (CHART-7): one color, one per arrow, or a colorscale over `marker.color` numbers or,
 * without them, over the lengths of the vectors.
 */
import { isArrayLike, toRGBA, type FullLayout, type FullTrace } from '@mk7s/holochart-core';
import type { ColorbarSpec } from '@mk7s/holochart-runtime';
import { mapColor, markerColorbar, resolveColorMapping } from '../shared/colorscale.ts';

/** A defaulted `marker`. */
export interface QuiverMarker {
  readonly color?: unknown;
  readonly cauto?: boolean;
  readonly coloraxis?: string;
  readonly arrowsize: number;
  readonly line: { readonly width: number; readonly dash: string };
}

export type RGBA = readonly [number, number, number, number];

/** `u` and `v` of arrow `i`; both 0 unless both are numbers (Plotly). */
export function vectorAt(trace: FullTrace, i: number): [number, number] {
  const at = (key: string): number => {
    const value = (trace[key] as ArrayLike<unknown>)[i];
    return typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')
      ? Number(value)
      : NaN;
  };
  const u = at('u');
  const v = at('v');
  return Number.isFinite(u) && Number.isFinite(v) ? [u, v] : [0, 0];
}

const LENGTHS = new WeakMap<FullTrace, Float64Array>();

/** What colors the arrows: `marker.color`, or the vector lengths with a colorscale and no array. */
export function arrowColors(trace: FullTrace): unknown {
  const marker = trace['marker'] as QuiverMarker;
  const scaled = marker.cauto !== undefined || marker.coloraxis !== undefined;
  if (!scaled || isArrayLike(marker.color)) return marker.color;
  let lengths = LENGTHS.get(trace);
  if (!lengths) {
    lengths = new Float64Array(trace['_length'] as number);
    for (let i = 0; i < lengths.length; i++) lengths[i] = Math.hypot(...vectorAt(trace, i));
    LENGTHS.set(trace, lengths);
  }
  return lengths;
}

/** The color of each arrow. */
export function arrowColor(
  trace: FullTrace,
  fullLayout: FullLayout | undefined,
): (i: number) => RGBA {
  const color = arrowColors(trace);
  const parse = (value: unknown): RGBA =>
    ((typeof value === 'string' && toRGBA(value)) || [0.27, 0.27, 0.27, 1]) as RGBA;
  if (!isArrayLike(color)) {
    const one = parse(color);
    return () => one;
  }
  const values = color as ArrayLike<unknown>;
  const mapping = resolveColorMapping({ ...(trace['marker'] as object), color }, fullLayout);
  return (i) => {
    const value = values[i];
    return mapping && typeof value === 'number' ? mapColor(value, mapping) : parse(value);
  };
}

/** The bar of the arrows' colorscale, when they have one and show it. */
export function quiverColorbar(
  trace: FullTrace,
  ctx: { readonly fullLayout: FullLayout },
): ColorbarSpec | null {
  if (trace.visible !== true) return null;
  const marker = { ...(trace['marker'] as object), color: arrowColors(trace) };
  return markerColorbar({ ...trace, marker }, ctx.fullLayout);
}
