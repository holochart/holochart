/**
 * Supply-defaults shared by `waterfall` and `funnel` (plotly.js `scatter/xy_defaults.js`,
 * `scatter/period_defaults.js`, bar's `handleText` and `scatter/grouping_defaults.js`): the
 * coordinates and their count, period alignment, label styles, and per layout the offset groups of
 * each alignment group, so grouped bars line up across subplots.
 */
import {
  isArrayLike,
  isTwoLevel,
  supplyTextFonts,
  type FullLayout,
  type FullTrace,
  type LayoutDefaultsContext,
  type TraceDefaultsContext,
  recordOffsetGroups,
} from '@mk7s/holochart-core';

function lengthOf(v: unknown): number | undefined {
  // Multicategory data is two rows, `[[groups], [items]]`: the count is a row's.
  if (isTwoLevel(v)) return Math.min(v[0].length, v[1].length);
  return isArrayLike(v) ? v.length : undefined;
}

/**
 * Plotly's `handleXYDefaults`: coerce `x` and `y` (and `x0`/`dx` or `y0`/`dy` for a missing one)
 * and set `_length`. Returns the bar count, 0 without data.
 */
export function supplyCoordinates(traceOut: FullTrace, ctx: TraceDefaultsContext): number {
  const nx = lengthOf(ctx.coerce('x'));
  const ny = lengthOf(ctx.coerce('y'));
  let length: number;
  if (nx !== undefined) {
    length = ny !== undefined ? Math.min(nx, ny) : nx;
    if (ny === undefined) {
      ctx.coerce('y0');
      ctx.coerce('dy');
    }
  } else {
    if (ny === undefined) return 0;
    length = ny;
    ctx.coerce('x0');
    ctx.coerce('dx');
  }
  if (length === 0) return 0;
  traceOut['_length'] = length;
  // Plotly's `handlePeriodDefaults` (both letters, as bar): `period0` / `periodalignment` only
  // matter with a period.
  for (const letter of ['x', 'y'] as const) {
    if (ctx.coerce(`${letter}period`) === undefined) continue;
    ctx.coerce(`${letter}period0`);
    ctx.coerce(`${letter}periodalignment`);
  }
  return length;
}

/** Whether any bar may show a label (`textposition` is not `'none'` everywhere). */
export function mayShowText(textposition: unknown): boolean {
  return isArrayLike(textposition) || textposition !== 'none';
}

/**
 * Label styles when some bar may show a label (bar's `handleText`): `textfont` from
 * `layout.font`, `insidetextfont` (its color left to contrast with the bar unless the user set
 * one) and `outsidetextfont` from it, `insidetextanchor`, `textangle`, `constraintext`,
 * `cliponaxis`. Returns the `textposition`.
 */
export function supplyTextDefaults(
  traceIn: Readonly<Record<string, unknown>>,
  traceOut: FullTrace,
  ctx: TraceDefaultsContext,
): unknown {
  const textposition = ctx.coerce('textposition');
  if (!mayShowText(textposition)) return textposition;
  supplyTextFonts(traceIn, traceOut, ctx);
  ctx.coerce('insidetextanchor');
  ctx.coerce('textangle');
  ctx.coerce('constraintext');
  ctx.coerce('cliponaxis');
  return textposition;
}

/** The position axis id of a (defaulted) bar-like trace. */
export function positionAxisId(trace: FullTrace): string {
  return String(trace['orientation'] === 'h' ? trace['yaxis'] : trace['xaxis']);
}

/** Record the offset groups of the visible traces of `type`, whose layout mode is `mode`. */
export function supplyAlignmentGroups(
  type: 'waterfall' | 'funnel',
  layoutOut: FullLayout,
  ctx: LayoutDefaultsContext,
): void {
  recordOffsetGroups(
    layoutOut,
    ctx.fullData.filter((trace) => trace.type === type && trace.visible === true),
    layoutOut[`${type}mode`] === 'group',
  );
}
