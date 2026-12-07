import { isBuiltinScale } from '@mk7s/holochart-core/worker';
import type { FullTrace, FullLayout } from '@mk7s/holochart-core/worker';
import type { CalcContext } from '@mk7s/holochart-runtime';
import { axisInput, restoredBreaks, type HistogramInput } from './input.ts';

/** Strip plot/style modules before cloning; axis closures stay on the original fallback context. */
export function contourGridInput(trace: FullTrace, ctx: CalcContext): HistogramInput {
  const selected: Record<string, unknown> = {};
  for (const k of [
    '_index',
    '_length',
    'visible',
    'z',
    'x',
    'y',
    'transpose',
    'connectgaps',
    'xtype',
    'ytype',
    'x0',
    'y0',
    'dx',
    'dy',
    'xperiod',
    'yperiod',
    'xperiod0',
    'yperiod0',
    'xperiodalignment',
    'yperiodalignment',
    'autocontour',
    'ncontours',
    'zauto',
    'zmin',
    'zmax',
  ])
    if (k in trace) selected[k] = trace[k];
  const contours = (trace['contours'] ?? {}) as Record<string, unknown>;
  selected['contours'] = Object.fromEntries(
    ['type', 'coloring', 'operation', 'value', 'start', 'end', 'size'].map((k) => [k, contours[k]]),
  );
  selected['line'] = {
    smoothing: (trace['line'] as Record<string, unknown> | undefined)?.['smoothing'],
  };
  const x = axisInput(ctx.xaxis),
    y = axisInput(ctx.yaxis);
  const input: HistogramInput = {
    trace: selected as FullTrace,
    fullLayout: {} as FullLayout,
    ...(x ? { x } : {}),
    ...(y ? { y } : {}),
  };
  if (
    (ctx.xaxis && !isBuiltinScale(ctx.xaxis.scale)) ||
    (ctx.yaxis && !isBuiltinScale(ctx.yaxis.scale)) ||
    ctx.xaxis?.scale.breaks?.key !== restoredBreaks(x)?.key ||
    ctx.yaxis?.scale.breaks?.key !== restoredBreaks(y)?.key
  )
    return { ...input, context: ctx };
  return input;
}
