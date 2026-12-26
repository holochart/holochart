/**
 * `quiver` supply-defaults (CHART-7), following plotly.js `traces/quiver/defaults.js`.
 */
import {
  isArrayLike,
  type FullLayout,
  type FullTrace,
  type LayoutDefaultsContext,
  type TraceDefaultsContext,
} from '@mk7s/holochart-core';
import {
  hasColorscale,
  numericExtent,
  supplyColoraxisDefaults,
  supplyColorscaleDefaults,
} from '../shared/colorscale.ts';
import { arrowColors, type QuiverMarker } from './colors.ts';

function lengthOf(values: unknown): number | undefined {
  return isArrayLike(values) ? (values as ArrayLike<unknown>).length : undefined;
}

/** Coerce the positions and return the arrow count: 0 when there is no data. */
function coercePositions(ctx: TraceDefaultsContext): number {
  const x = lengthOf(ctx.coerce('x'));
  const y = lengthOf(ctx.coerce('y'));
  if (x === undefined && y === undefined) return 0;
  for (const [letter, length] of [
    ['x', x],
    ['y', y],
  ] as const) {
    if (length !== undefined) continue;
    ctx.coerce(`${letter}0`);
    ctx.coerce(`d${letter}`);
  }
  return Math.min(x ?? Infinity, y ?? Infinity);
}

export function supplyQuiverDefaults(
  traceIn: Readonly<Record<string, unknown>>,
  traceOut: FullTrace,
  ctx: TraceDefaultsContext,
): void {
  const length = coercePositions(ctx);
  if (length === 0) {
    traceOut.visible = false;
    return;
  }
  traceOut['_length'] = length;
  for (const key of ['u', 'v']) {
    if (!lengthOf(ctx.coerce(key))) traceOut[key] = new Array<number>(length).fill(0);
  }
  for (const key of ['arrowref', 'lengthmode', 'lengthfactor', 'anchor']) ctx.coerce(key);
  for (const key of ['uhoverformat', 'vhoverformat', 'text', 'textposition']) ctx.coerce(key);
  ctx.coerceContainer('textfont', { ...ctx.fullLayout.font });

  const markerIn = traceIn['marker'] as Record<string, unknown> | undefined;
  for (const key of ['arrowsize', 'line.width', 'line.dash']) ctx.coerce(`marker.${key}`);
  ctx.coerce('marker.color', ctx.defaultColor);
  if (hasColorscale(markerIn) || markerIn?.['coloraxis'] !== undefined) {
    supplyColorscaleDefaults(markerIn, ctx.coerce, 'marker.', { inTrace: true, showscale: true });
  }
  for (const which of ['selected', 'unselected']) {
    for (const key of ['marker.color', 'marker.line.width', 'textfont.color']) {
      ctx.coerce(`${which}.${key}`);
    }
  }
}

/** The color axes, with the lengths of the vectors that are colored by them in their range. */
export function supplyQuiverLayoutDefaults(
  layoutIn: Readonly<Record<string, unknown>>,
  layoutOut: FullLayout,
  ctx: LayoutDefaultsContext,
): void {
  supplyColoraxisDefaults(layoutIn, layoutOut, ctx);
  for (const trace of ctx.fullData) {
    if (trace.type !== 'quiver' || trace.visible === false) continue;
    const id = (trace['marker'] as QuiverMarker).coloraxis;
    const axis = id && (layoutOut[id] as { _min?: number; _max?: number } | undefined);
    if (!axis) continue;
    const [lo, hi] = numericExtent(arrowColors(trace) as ArrayLike<unknown>);
    axis._min = Math.min(axis._min ?? Infinity, lo);
    axis._max = Math.max(axis._max ?? -Infinity, hi);
  }
}
