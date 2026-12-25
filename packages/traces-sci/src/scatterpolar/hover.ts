/**
 * `scatterpolar` hover (plan E11.4), following plotly.js `scatterpolar/hover.js`: the nearest
 * point in screen distance (scatter's hit test, run on the points' px positions), hidden points
 * excluded; else, with `hoveron` including `fills`, the fill under the pointer. Labels read
 * `r: …` and `θ: …` (axis-formatted), then the text; `hovertemplate` gets `%{r}` / `%{theta}`.
 */
import type { FullTrace } from '@mk7s/holochart-core';
import type { HoverContext, HoverPoint, HoverQuery } from '@mk7s/holochart-runtime';
import { scatter } from '@mk7s/holochart-traces-basic';
import { fillContains, linePath, polarFillGeometry } from '../polar/fill.ts';
import { polarPositions } from '../polar/positions.ts';
import { polarHoverText, polarPointFields } from '../polar/point-fields.ts';
import { subplotTransform } from '../polar/transform.ts';
import type { PlanarScatterCalc } from '../polar/planar.ts';
import type { ScatterpolarCalc } from './calc.ts';
import { innerCalc } from './plot.ts';

export function scatterpolarHoverPoints(
  calc: ScatterpolarCalc,
  trace: FullTrace,
  query: HoverQuery,
  ctx: HoverContext,
): HoverPoint[] {
  const { subplot, coords } = calc;
  if (!subplot) return [];
  const coordinates = query.frame?.id === subplot.id ? query.coordinates : undefined;
  const radius = coordinates ? subplot.r2px(coordinates.r!) : 0;
  const angle = coordinates ? subplot.c2g(coordinates.theta!) : 0;
  return planarHoverPoints(
    calc,
    trace,
    query,
    ctx,
    coordinates && [radius * Math.cos(angle), radius * Math.sin(angle)],
    (i, text) => {
      const point = polarPointFields(trace, i, subplot, coords.r[i]!, coords.theta[i]!);
      const { r, theta } = point.labels;
      return { ...point, hoverText: polarHoverText(trace, i, r!, theta!, text) };
    },
  );
}

/**
 * Hover of a scatter trace on a polar or ternary subplot: `at` is the hovered position in geometric
 * px when the query names one, and `describe` gives a point's fields, labels and label text.
 */
export function planarHoverPoints(
  calc: PlanarScatterCalc,
  trace: FullTrace,
  query: HoverQuery,
  ctx: HoverContext,
  at: readonly [number, number] | undefined,
  describe: (
    i: number,
    text: string | undefined,
  ) => Pick<HoverPoint, 'fields' | 'labels' | 'hoverText'>,
): HoverPoint[] {
  const subplot = calc.subplot;
  if (!subplot || calc.coords.length === 0) return [];
  // Domain queries are in overlay px from the bottom: `py + cy` is the figure height.
  const height = query.cy !== undefined ? query.py + query.cy : 0;
  const transform = subplotTransform(subplot, height);
  const gx = at ? at[0] : query.px - transform.offsetX;
  const gy = at ? at[1] : query.py - transform.offsetY;
  const flags = String(trace['hoveron'] ?? 'points').split('+');
  if (flags.includes('points')) {
    const found = scatter.hoverPoints!(
      innerCalc(calc, subplot),
      { ...trace, hoveron: 'points' },
      { ...query, mode: 'closest', xl: gx, yl: gy },
      { fullLayout: ctx.fullLayout, xaxis: undefined, yaxis: undefined, transform },
    );
    const p = found[0];
    if (p && p.pointIndex >= 0) {
      const { x: _x, y: _y, ...rest } = p;
      const point = describe(p.pointIndex, p.text);
      return [{ ...rest, ...point, fields: { ...p.fields, ...point.fields } }];
    }
  }
  if (flags.includes('fills') && subplot.inside(gx, gy)) {
    const path = linePath(trace, polarPositions(calc, subplot));
    const previous = calc.previous;
    const g = polarFillGeometry(
      trace,
      path,
      subplot,
      previous ? linePath(previous.trace, polarPositions(previous.calc, subplot)) : undefined,
      false,
    );
    if (g && fillContains(g, gx, gy)) {
      const text =
        typeof trace['text'] === 'string' && trace['text'] !== ''
          ? trace['text']
          : String(trace['name'] ?? '');
      const fillcolor = trace['fillcolor'];
      return [
        {
          pointIndex: -1,
          distance: Number.isFinite(query.distance) ? query.distance : Number.MAX_VALUE,
          px: query.px,
          py: query.py,
          text,
          hoverText: text,
          ...(typeof fillcolor === 'string' ? { color: fillcolor } : {}),
          fields: { hoveron: 'fills', fill: trace['fill'] },
        },
      ];
    }
  }
  return [];
}
