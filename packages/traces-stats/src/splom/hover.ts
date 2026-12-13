/**
 * `splom` hover and selection (plan E10.9, E6.1, E6.3). The runtime asks once per cell under the
 * pointer (or the selection), with that cell's axes in the context; the cell's dimensions come
 * from the axis ids (`_axesDim`).
 *
 * - **Hover** finds the sample nearest the pointer in the hovered cell, by px distance to the
 *   marker edge (`closest`, as scatter) or along the hover axis (`x` / `y`). The label names both
 *   dimensions (`label: value` for the cell's x and y dimension), then the sample's text; the
 *   trace name goes in the side box. `hovertemplate` gets `%{x}` / `%{y}` (the cell's two
 *   dimension values), `%{text}`, `%{customdata}`, `%{marker.color}` and `%{marker.size}`.
 * - **Selection** returns the samples inside the box or lasso of the cell. The selection is per
 *   trace, so the same samples are highlighted in every cell.
 *
 * Both scan the cell's two columns (O(n) per query, well under a millisecond at 100k samples), so
 * no spatial index is built per cell (a matrix of d dimensions has up to d² cells).
 */
import { isArrayLike, type FullTrace } from '@mk7s/holochart-core';
import { colorscaleT, resolveColorDomain, sampleColorscale } from '@mk7s/holochart-render';
import {
  formatAxisValue,
  selectionContains,
  type HoverContext,
  type HoverPoint,
  type HoverQuery,
  type KeyboardStops,
  type SelectionQuery,
} from '@mk7s/holochart-runtime';
import { markerStyle, resolveColorMapping, rgbaToCss } from '@mk7s/holochart-traces-basic';
import type { SplomCalc } from './calc.ts';
import { dimensionOfAxis, dimensionsOf } from './defaults.ts';

/** Smallest radius hover ranks with (Plotly's `MINRADIUS`). */
const MIN_RADIUS = 3;

/** The columns of the cell a hover / selection context is on, with their dimension indices. */
function cellColumns(
  calc: SplomCalc,
  trace: FullTrace,
  ctx: Pick<HoverContext, 'xaxis' | 'yaxis'>,
): { xi: number; yi: number; x: Float64Array; y: Float64Array } | undefined {
  if (!ctx.xaxis || !ctx.yaxis) return undefined;
  const xi = dimensionOfAxis(trace, ctx.xaxis.id);
  const yi = dimensionOfAxis(trace, ctx.yaxis.id);
  if (xi === undefined || yi === undefined) return undefined;
  const x = calc.columns[xi];
  const y = calc.columns[yi];
  return x && y ? { xi, yi, x, y } : undefined;
}

function valueAt(v: unknown, i: number): unknown {
  return isArrayLike(v) && typeof v !== 'string' ? (v as ArrayLike<unknown>)[i] : v;
}

function stringAt(v: unknown, i: number): string | undefined {
  const s = valueAt(v, i);
  return s === undefined || s === null || s === '' ? undefined : String(s);
}

interface ColorLookup {
  (i: number): string | undefined;
}

/**
 * Per-trace hover colors (the marker color of each sample, colorscale-mapped when numeric, as
 * given when a CSS color).
 */
const colorCache = new WeakMap<FullTrace, ColorLookup>();

function colorLookup(trace: FullTrace, ctx: HoverContext): ColorLookup {
  let lookup = colorCache.get(trace);
  if (lookup) return lookup;
  const style = markerStyle(trace, { fullLayout: ctx.fullLayout });
  const scale = style.colorscale;
  const values = style.colorValues;
  if (scale && values) {
    const [lo, hi] = resolveColorDomain(style.cmin ?? 0, style.cmax ?? 1, style.cmid ?? null);
    const reverse = style.reversescale === true;
    lookup = (i) => {
      const t = colorscaleT(values[i] ?? NaN, lo, hi, reverse);
      return Number.isNaN(t) ? undefined : rgbaToCss(sampleColorscale(scale, t));
    };
  } else if (
    style.color instanceof Float32Array &&
    resolveColorMapping(trace['marker'] as Record<string, unknown> | undefined, ctx.fullLayout)
  ) {
    // CSS colors among numeric ones: the per-point colors drawn (see `markerStyle`).
    const drawn = style.color;
    lookup = (i) =>
      4 * i < drawn.length ? rgbaToCss(drawn.subarray(4 * i, 4 * i + 4)) : undefined;
  } else {
    const color = (trace['marker'] as { color?: unknown } | undefined)?.color;
    lookup = (i) => stringAt(color, i);
  }
  colorCache.set(trace, lookup);
  return lookup;
}

/** The label name of a dimension: its label, else its axis id. */
function dimensionName(label: unknown, axisId: string): string {
  return typeof label === 'string' && label !== '' ? label : axisId;
}

/** The splom module's `hoverPoints`: the sample nearest the pointer in the hovered cell. */
export function splomHoverPoints(
  calc: SplomCalc,
  trace: FullTrace,
  query: HoverQuery,
  ctx: HoverContext,
): HoverPoint[] {
  const cell = cellColumns(calc, trace, ctx);
  if (!cell) return [];
  const t = ctx.transform;
  const sx = Math.abs(t.scaleX) || 1;
  const sy = Math.abs(t.scaleY) || 1;
  const { x, y } = cell;
  const size = calc.markerSize;
  let best = -1;
  let bestD = Infinity;
  let bestD2 = Infinity;
  for (let i = 0; i < calc.length; i++) {
    const xv = x[i]!;
    const yv = y[i]!;
    if (!Number.isFinite(xv) || !Number.isFinite(yv)) continue;
    const dx = Math.abs(xv - query.xl) * sx;
    const dy = Math.abs(yv - query.yl) * sy;
    const radius = Math.max(MIN_RADIUS, (typeof size === 'number' ? size : (size[i] ?? 0)) / 2);
    let d: number;
    let d2: number;
    if (query.mode === 'closest') {
      d2 = Math.hypot(dx, dy);
      d = Math.max(d2 - radius, 1 - MIN_RADIUS / radius);
    } else {
      const along = query.mode === 'x' ? dx : dy;
      const kink = 1 - 1 / radius;
      d = along < radius ? (kink * along) / radius : along - radius + kink;
      d2 = query.mode === 'x' ? dy : dx;
    }
    if (d < bestD || (d === bestD && d2 < bestD2)) {
      best = i;
      bestD = d;
      bestD2 = d2;
    }
  }
  return best < 0 || bestD > query.distance ? [] : [splomPoint(trace, ctx, cell, best, bestD)];
}

/** A marker's label in this cell, shared by pointer and keyboard navigation. */
function splomPoint(
  trace: FullTrace,
  ctx: HoverContext,
  cell: NonNullable<ReturnType<typeof cellColumns>>,
  i: number,
  distance: number,
): HoverPoint {
  const { x, y } = cell;
  const t = ctx.transform;
  const dimensions = dimensionsOf(trace);
  const xd = dimensions[cell.xi];
  const yd = dimensions[cell.yi];
  const text = stringAt(trace['hovertext'], i) ?? stringAt(trace['text'], i);
  const info = trace['hoverinfo'];
  const flags =
    typeof info === 'string' && info && info !== 'all' ? info.split('+') : ['x', 'y', 'text'];
  const lines: string[] = [];
  if (flags.includes('x')) {
    lines.push(`${dimensionName(xd?.label, ctx.xaxis!.id)}: ${formatAxisValue(ctx.xaxis!, x[i]!)}`);
  }
  if (flags.includes('y')) {
    lines.push(`${dimensionName(yd?.label, ctx.yaxis!.id)}: ${formatAxisValue(ctx.yaxis!, y[i]!)}`);
  }
  if (flags.includes('text') && text !== undefined) lines.push(text);
  const marker = trace['marker'] as Record<string, unknown> | undefined;
  const fields: Record<string, unknown> = {
    'marker.size': valueAt(marker?.['size'], i),
    'marker.color': valueAt(marker?.['color'], i),
    'marker.symbol': valueAt(marker?.['symbol'], i),
  };
  if (trace['customdata'] !== undefined) fields['customdata'] = valueAt(trace['customdata'], i);
  if (trace['ids'] !== undefined) fields['id'] = valueAt(trace['ids'], i);
  const color = colorLookup(trace, ctx)(i);
  return {
    pointIndex: i,
    distance,
    px: x[i]! * t.scaleX + t.offsetX,
    py: y[i]! * t.scaleY + t.offsetY,
    x: valueAt(xd?.values, i),
    y: valueAt(yd?.values, i),
    ...(text !== undefined ? { text } : {}),
    ...(color !== undefined ? { color } : {}),
    // An empty label (hoverinfo without x, y and text) leaves only the name.
    hoverText: lines.join('<br>'),
    fields,
  };
}

/** The first populated matrix cell supplies one stop per sample in view. */
export function splomKeyboardPoints(
  calc: SplomCalc,
  trace: FullTrace,
  ctx: HoverContext,
): KeyboardStops | undefined {
  const cell = cellColumns(calc, trace, ctx);
  if (!cell) return undefined;
  const sorted = (range: readonly [number, number]) =>
    range[0] <= range[1] ? range : ([range[1], range[0]] as const);
  const x = sorted(ctx.xaxis!.scale.range);
  const y = sorted(ctx.yaxis!.scale.range);
  const order = splomSelectPoints(calc, trace, { kind: 'rect', x, y }, ctx);
  return {
    length: order.length,
    at(k) {
      const i = order[k];
      return i === undefined ? undefined : splomPoint(trace, ctx, cell, i, 0);
    },
  };
}

/** The splom module's `selectPoints`: samples inside the box or lasso of the cell. */
export function splomSelectPoints(
  calc: SplomCalc,
  trace: FullTrace,
  query: SelectionQuery,
  ctx: HoverContext,
): number[] {
  const cell = cellColumns(calc, trace, ctx);
  if (!cell) return [];
  const out: number[] = [];
  const { x, y } = cell;
  for (let i = 0; i < calc.length; i++) {
    const xv = x[i]!;
    const yv = y[i]!;
    if (Number.isFinite(xv) && Number.isFinite(yv) && selectionContains(query, xv, yv)) out.push(i);
  }
  return out;
}
