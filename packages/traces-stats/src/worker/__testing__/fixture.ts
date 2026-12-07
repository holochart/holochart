import {
  createScale,
  createBreakMap,
  supplyDefaults,
  type FullLayout,
  type ScaleOptions,
} from '@mk7s/holochart-core';
import { createChartRegistry, type AxisInfo, type CalcContext } from '@mk7s/holochart-runtime';
import { histogram2d } from '../../histogram2d/index.ts';
import { histogram2dcontour } from '../../histogram2dcontour/index.ts';
import { histogram } from '../../histogram/index.ts';

export function fixture(
  data: readonly Record<string, unknown>[],
  layout: Record<string, unknown> = {},
  scales: Partial<Record<'x' | 'y', Partial<ScaleOptions>>> = {},
) {
  const registry = createChartRegistry().register(histogram, histogram2d, histogram2dcontour);
  const { fullData, fullLayout } = supplyDefaults({ data, layout }, registry.core);
  const axis = (id: 'x' | 'y', fullLayout: FullLayout): AxisInfo => {
    const full = fullLayout[`${id}axis`]!;
    const type = full.type === '-' ? 'linear' : full.type;
    const raw = createScale({ type });
    const fixedRange =
      full.autorange === false && Array.isArray(full.range)
        ? ([raw.r2l(full.range[0]), raw.r2l(full.range[1])] as const)
        : undefined;
    const scale = createScale({
      type,
      ...scales[id],
      breaks: createBreakMap(
        full['rangebreaks'] as readonly Record<string, unknown>[],
        type,
        fixedRange ? { fixedRange } : {},
      ),
    });
    return { id, name: `${id}axis`, letter: id, type, scale, full } as AxisInfo;
  };
  const ctx: CalcContext = {
    fullLayout,
    index: 0,
    xaxis: axis('x', fullLayout),
    yaxis: axis('y', fullLayout),
  };
  return { trace: fullData[0]!, fullData, fullLayout, ctx };
}

export function samples(n: number) {
  return {
    type: 'histogram2d',
    x: Float64Array.from({ length: n }, (_, i) => i % 117),
    y: Float64Array.from({ length: n }, (_, i) => (i * 7) % 43),
    z: Float64Array.from({ length: n }, (_, i) => (i % 11) - 4),
  };
}
