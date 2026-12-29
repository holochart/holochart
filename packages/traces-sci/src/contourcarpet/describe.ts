import {
  accessibleText,
  traceNameText,
  type DescribeContext,
  type TraceDescription,
} from '@mk7s/holochart-runtime';
import { parameterAxis, type ContourcarpetCalc } from './calc.ts';
import { describeContour } from '../contour/describe.ts';

/** The accessible description: that of a contour plot, with `a` and `b` in place of x and y. */
export function describeContourcarpet(ctx: DescribeContext<ContourcarpetCalc>): TraceDescription {
  const kind = 'carpet contour plot';
  const { carpet } = ctx.calc;
  if (!carpet?.calc.grid) {
    const name = traceNameText(ctx.trace['name'], ctx.index);
    return { kind, summary: `Carpet contour plot "${name}": no carpet to be on.` };
  }
  const name = (k: 'a' | 'b'): string =>
    accessibleText((carpet.trace[`${k}axis`] as { title?: { text?: unknown } }).title?.text) || k;
  return describeContour(
    { ...ctx, xaxis: parameterAxis(carpet.trace, 'a'), yaxis: parameterAxis(carpet.trace, 'b') },
    'Carpet contour plot',
    [name('a'), name('b')],
  );
}
