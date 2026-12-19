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
import type { ScatterpolarCalc } from './calc.ts';
import { innerCalc } from './plot.ts';

export function scatterpolarHoverPoints(
  calc: ScatterpolarCalc,
  trace: FullTrace,
  query: HoverQuery,
  ctx: HoverContext,
): HoverPoint[] {
  const subplot = calc.subplot;
  if (!subplot || calc.coords.length === 0) return [];
  // Domain queries are in overlay px from the bottom: `py + cy` is the figure height.
  const height = query.cy !== undefined ? query.py + query.cy : 0;
  const transform = subplotTransform(subplot, height);
  const coordinates = query.frame?.id === subplot.id ? query.coordinates : undefined;
  const radius = coordinates ? subplot.r2px(coordinates.r!) : 0;
  const angle = coordinates ? subplot.c2g(coordinates.theta!) : 0;
  const gx = coordinates ? radius * Math.cos(angle) : query.px - transform.offsetX;
  const gy = coordinates ? radius * Math.sin(angle) : query.py - transform.offsetY;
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
      const i = p.pointIndex;
      const { fields, labels } = polarPointFields(
        trace,
        i,
        subplot,
        calc.coords.r[i]!,
        calc.coords.theta[i]!,
      );
      const { x: _x, y: _y, ...rest } = p;
      return [
        {
          ...rest,
          fields: { ...p.fields, ...fields },
          labels,
          hoverText: polarHoverText(trace, i, labels['r']!, labels['theta']!, p.text),
        },
      ];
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
