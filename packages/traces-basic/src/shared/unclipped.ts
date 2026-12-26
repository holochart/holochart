/**
 * `cliponaxis: false`: markers and labels draw past the edge of the plot (`ctx.unclipped`), and the
 * ones of points outside the axis ranges are hidden, as Plotly's `hideOutsideRangePoints` does.
 */
import type { TracePlotContext } from '@mk7s/holochart-runtime';

/**
 * Whether a point (linear coordinates) is within both axis ranges, or `undefined` when the trace is
 * clipped to the plot and nothing needs hiding.
 */
export function withinRanges(
  ctx: TracePlotContext<unknown>,
): ((x: number, y: number) => boolean) | undefined {
  if (!ctx.unclipped) return undefined;
  const [inX, inY] = [ctx.xaxis, ctx.yaxis].map((axis) => {
    const [a, b] = axis!.scale.range;
    // Logarithms of round numbers can miss a range end by a rounding error.
    const slack = Math.abs(b - a) * 1e-9;
    const lo = Math.min(a, b) - slack;
    const hi = Math.max(a, b) + slack;
    return (v: number) => v >= lo && v <= hi;
  });
  return (x, y) => inX!(x) && inY!(y);
}
