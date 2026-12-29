/**
 * Pie `automargin`: the room labels outside the pie need around the plot area, as in plotly.js'
 * `traces/pie/plot.js`. The margins and the pie's radius depend on each other, so the runtime asks
 * again for the plot area of every layout pass.
 */
import type { FullLayout, FullTrace } from '@mk7s/holochart-core';
import { domainRect, type ComponentLayoutContext, type MarginPush } from '@mk7s/holochart-runtime';
import type { PieCalc } from './calc.ts';
import { layoutPieText } from './label-layout.ts';
import { layoutPieAreas, measureTitles } from './layout.ts';

/** Space between a label and the figure's edge, px. */
const PAD = 5;

/**
 * The margins along one direction (`width` px, minimum margins `base`) that leave `before` and
 * `after` px free outside the fractions `from` and `to` of the plot area between them (Plotly's
 * `doAutoMargin`).
 */
function solve(
  width: number,
  base: readonly [number, number],
  from: number,
  to: number,
  before: number,
  after: number,
): [number, number] {
  let [a, b] = base;
  const starts = [
    [0, base[0]],
    [from, before],
  ] as const;
  const ends = [
    [1, base[1]],
    [to, after],
  ] as const;
  for (const [x0, k] of starts) {
    for (const [x1, n] of ends) {
      if (x1 <= x0) continue;
      const l = (k * x1 + (n - width) * x0) / (x1 - x0);
      const r = (n * (1 - x0) + (k - width) * (1 - x1)) / (x1 - x0);
      if (l + r > a + b) [a, b] = [l, r];
    }
  }
  return [a, b];
}

/** The room one laid-out pie needs, or `undefined` when no label is outside of it. */
export function pieMarginPush(
  trace: FullTrace,
  calc: PieCalc,
  fullLayout: FullLayout,
  plot: { readonly width: number; readonly height: number },
): MarginPush | undefined {
  const at = calc.layout;
  if (!at || !(plot.width > 0 && plot.height > 0)) return undefined;
  const { cx, cy, r } = at;
  const { points, lines } = layoutPieText(trace, calc, fullLayout, { unfitted: true });
  let [x0, x1, y0, y1] = [cx - r, cx + r, cy - r, cy + r];
  const add = (x: number, y: number): void => {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  };
  let outside = false;
  for (const p of points) {
    if (p.yLabelMin === undefined) continue;
    outside = true;
    add(p.xLabelMin! + p.labelExtraX, p.yLabelMin + p.labelExtraY);
    add(p.xLabelMax! + p.labelExtraX, p.yLabelMax! + p.labelExtraY);
  }
  if (!outside) return undefined;
  for (const line of lines) for (const [x, y] of line.points) add(x, y);

  const { x, y } = trace['domain'] as Record<'x' | 'y', readonly [number, number]>;
  const m = fullLayout.margin;
  const w = (at.domain.width / 2 - r) / plot.width;
  const h = (at.domain.height / 2 - r) / plot.height;
  const [left, right] = solve(
    at.width,
    [m.l, m.r],
    x[0] - w,
    x[1] + w,
    cx - r - x0 + PAD,
    x1 - cx - r + PAD,
  );
  const [bottom, top] = solve(
    at.height,
    [m.b, m.t],
    y[0] - h,
    y[1] + h,
    y1 - cy - r + PAD,
    cy - r - y0 + PAD,
  );
  return { l: left, r: right, t: top, b: bottom, pad: 0 };
}

/** The `pushMargin` of `pie`: one push per pie with `automargin`. */
export function pushPieMargins(ctx: ComponentLayoutContext): MarginPush[] {
  const { fullLayout, plotArea, width, height } = ctx;
  if (!plotArea || !ctx.fullData.some((t) => t.type === 'pie' && t['automargin'])) return [];
  const pies = ctx.fullData.flatMap((trace) => {
    const calc = ctx.calcdata?.(trace._index) as PieCalc | undefined;
    if (trace.type !== 'pie' || trace.visible !== true || !calc) return [];
    const { x, y } = trace['domain'] as Record<'x' | 'y', readonly [number, number]>;
    return [{ trace, calc, rect: domainRect(plotArea, x, y) }];
  });
  measureTitles(pies);
  layoutPieAreas(pies, { width, height });
  return pies.flatMap(({ trace, calc }) => {
    const push = trace['automargin'] && pieMarginPush(trace, calc, fullLayout, plotArea);
    return push ? [push] : [];
  });
}
