/**
 * `quiver` hover, selection and event data (CHART-7), following plotly.js `traces/quiver/hover.js`:
 * the arrow whose shaft is nearest to the pointer, labeled with its position and vector.
 */
import { formatNumber, isArrayLike, localeOf, type FullTrace } from '@mk7s/holochart-core';
import type { HoverContext, HoverPoint, HoverQuery, SelectionQuery } from '@mk7s/holochart-runtime';
import { scatterSelectPoints } from '../scatter/interaction.ts';
import { rgbaToCss } from '../shared/colorscale.ts';
import type { QuiverCalc } from './calc.ts';
import { arrowColor, arrowColors } from './colors.ts';
import { arrowEnds } from './geometry.ts';
import { textTrace } from './text.ts';

/** Distance from the origin to the segment `(x0, y0) – (x1, y1)`. */
function segmentDistance(x0: number, y0: number, x1: number, y1: number): number {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const length = dx * dx + dy * dy;
  const t = length > 0 ? Math.min(1, Math.max(0, -(x0 * dx + y0 * dy) / length)) : 0;
  return Math.hypot(x0 + t * dx, y0 + t * dy);
}

export function quiverHoverPoints(
  calc: QuiverCalc,
  trace: FullTrace,
  query: HoverQuery,
  ctx: HoverContext,
): HoverPoint[] {
  const { transform: t } = ctx;
  const { x, y, length } = calc.points;
  const ends = arrowEnds(calc, trace, t);
  let best = -1;
  let distance = Infinity;
  for (let i = 0; i < length; i++) {
    const px = (x[i]! - query.xl) * t.scaleX;
    const py = (y[i]! - query.yl) * t.scaleY;
    const [x0, y0, x1, y1] = ends(i);
    const d = segmentDistance(px + x0, py + y0, px + x1, py + y1);
    if (d < distance) [best, distance] = [i, d];
  }
  if (best < 0 || distance > query.distance) return [];
  return [quiverPoint(calc, trace, best, distance, ctx)];
}

function quiverPoint(
  calc: QuiverCalc,
  trace: FullTrace,
  i: number,
  distance: number,
  ctx: HoverContext,
): HoverPoint {
  const { transform: t } = ctx;
  const { x, y } = calc.points;
  const vector = quiverEventData(calc, trace, i);
  const locale = localeOf((ctx.xaxis ?? ctx.yaxis)?.full);
  const labels: Record<string, string> = {};
  for (const key of ['u', 'v'] as const) {
    const tickformat = trace[`${key}hoverformat`] as string | undefined;
    labels[key] = tickformat
      ? formatNumber(vector[key], { tickformat, locale })
      : String(vector[key]);
  }
  const colors = arrowColors(trace);
  const given = trace['hoverinfo'];
  const info = String((isArrayLike(given) ? given[i] : given) ?? '');
  return {
    pointIndex: i,
    distance,
    px: x[i]! * t.scaleX + t.offsetX,
    py: y[i]! * t.scaleY + t.offsetY,
    spikeDistance: distance,
    x: ctx.xaxis ? ctx.xaxis.scale.l2d(x[i]!) : x[i],
    y: ctx.yaxis ? ctx.yaxis.scale.l2d(y[i]!) : y[i],
    color: rgbaToCss(arrowColor(trace, ctx.fullLayout)(i)),
    fields: {
      ...vector,
      'marker.color': typeof colors === 'string' ? colors : (colors as ArrayLike<unknown>)[i],
    },
    labels,
    extraText: (['u', 'v'] as const)
      .filter((key) => /^$|all/.test(info) || info.split('+').includes(key))
      .map((key) => `${key}: ${labels[key]}`)
      .join(', '),
  };
}

/** `u` and `v` of arrow `i`, for events. */
export function quiverEventData(
  { u, v }: QuiverCalc,
  _trace: FullTrace,
  i: number,
): { u: number; v: number } {
  return { u: u[i]!, v: v[i]! };
}

/** The arrows whose position is in a box or lasso. */
export function quiverSelectPoints(
  calc: QuiverCalc,
  trace: FullTrace,
  query: SelectionQuery,
): number[] {
  return scatterSelectPoints(calc.points, textTrace(trace), query);
}
