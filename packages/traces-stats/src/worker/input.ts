import {
  createWorkerScale as createScale,
  createWorkerBreakMap as createBreakMap,
} from '@mk7s/holochart-core/worker';
import {
  isBuiltinScale,
  type FullLayout,
  type FullTrace,
  type ScaleOptions,
} from '@mk7s/holochart-core/worker';
import type { AxisInfo, CalcContext } from '@mk7s/holochart-runtime';
import { BIN_GROUPS_KEY, type BinGroup } from '../shared/bins.ts';

/** Only binning inputs cross the worker boundary; render modules and hooks stay on the page. */
export interface HistogramInput {
  readonly trace: FullTrace;
  readonly fullLayout: FullLayout;
  readonly x?: ScaleOptions & {
    readonly rangebreaks?: readonly Record<string, unknown>[];
    readonly fixedRange?: readonly [number, number];
  };
  readonly y?: HistogramInput['x'];
  /** Unserializable axis mappings run in slices on the page with their original context. */
  readonly context?: Pick<CalcContext, 'fullLayout' | 'xaxis' | 'yaxis'>;
}

const TRACE_KEYS = [
  'type',
  'visible',
  '_index',
  '_length',
  'x',
  'y',
  'z',
  'xaxis',
  'yaxis',
  '_xbingroup',
  '_ybingroup',
  'xbins',
  'ybins',
  'nbinsx',
  'nbinsy',
  'autobinx',
  'autobiny',
  'bingroup',
  'orientation',
  'histfunc',
  'histnorm',
  'cumulative',
] as const;

export function histogramInput(trace: FullTrace, ctx: CalcContext): HistogramInput {
  const copies = new Map<FullTrace, FullTrace>();
  const copy = (source: FullTrace): FullTrace => {
    const cached = copies.get(source);
    if (cached) return cached;
    const out: Record<string, unknown> = {};
    for (const key of TRACE_KEYS) if (key in source) out[key] = source[key];
    out['_input'] = Object.fromEntries(
      ['xbins', 'ybins', 'nbinsx', 'nbinsy', 'autobinx', 'autobiny'].map((key) => [
        key,
        source._input[key],
      ]),
    );
    out['_module'] = { categories: source._module?.categories ?? [] };
    out['marker'] = { color: (source['marker'] as { color?: unknown } | undefined)?.color };
    copies.set(source, out as FullTrace);
    return out as FullTrace;
  };
  const fullLayout: Record<string, unknown> = { barmode: ctx.fullLayout['barmode'] };
  const groups = ctx.fullLayout[BIN_GROUPS_KEY] as Record<string, BinGroup> | undefined;
  if (groups) {
    fullLayout[BIN_GROUPS_KEY] = Object.fromEntries(
      Object.entries(groups).map(([key, group]) => [
        key,
        {
          ...group,
          traces: group.traces.map(copy),
        },
      ]),
    );
  }
  for (const [key, value] of Object.entries(ctx.fullLayout)) {
    if (/^[xy]axis\d*$/.test(key)) fullLayout[key] = { type: (value as { type?: unknown }).type };
  }
  const x = axisInput(ctx.xaxis);
  const y = axisInput(ctx.yaxis);
  const input: HistogramInput = {
    trace: copy(trace),
    fullLayout: fullLayout as FullLayout,
    ...(x ? { x } : {}),
    ...(y ? { y } : {}),
  };
  // A hand-built mapping need not be reconstructible from axis defaults. Never silently replace it.
  if (
    (ctx.xaxis && !isBuiltinScale(ctx.xaxis.scale)) ||
    (ctx.yaxis && !isBuiltinScale(ctx.yaxis.scale)) ||
    ctx.xaxis?.scale.breaks?.key !== restoredBreaks(x)?.key ||
    ctx.yaxis?.scale.breaks?.key !== restoredBreaks(y)?.key
  )
    return { ...input, trace, fullLayout: ctx.fullLayout, context: ctx };
  return input;
}

export function axisInput(axis: AxisInfo | undefined): HistogramInput['x'] {
  if (!axis || !isBuiltinScale(axis.scale)) return undefined;
  const { scale, full } = axis;
  const plain = createScale({ type: scale.type });
  const range =
    full.autorange === false && Array.isArray(full.range)
      ? ([plain.r2l(full.range[0]), plain.r2l(full.range[1])] as const)
      : undefined;
  return {
    type: scale.type,
    categories: scale.categories,
    multicategories: scale.multicategories,
    ...(scale.breaks
      ? { rangebreaks: full['rangebreaks'] as readonly Record<string, unknown>[] }
      : {}),
    ...(range && range.every(Number.isFinite) ? { fixedRange: range } : {}),
  };
}

export function restoredBreaks(axis: HistogramInput['x']) {
  return axis
    ? createBreakMap(
        axis.rangebreaks,
        axis.type,
        axis.fixedRange ? { fixedRange: axis.fixedRange } : {},
      )
    : undefined;
}

export function restoredScale(axis: HistogramInput['x']) {
  return axis ? createScale({ ...axis, breaks: restoredBreaks(axis) }) : undefined;
}

export function histogramContext(
  input: HistogramInput,
): Pick<CalcContext, 'fullLayout' | 'xaxis' | 'yaxis'> {
  if (input.context) return input.context;
  const x = restoredScale(input.x);
  const y = restoredScale(input.y);
  return {
    fullLayout: input.fullLayout,
    xaxis: x ? ({ scale: x, type: x.type } as AxisInfo) : undefined,
    yaxis: y ? ({ scale: y, type: y.type } as AxisInfo) : undefined,
  };
}
