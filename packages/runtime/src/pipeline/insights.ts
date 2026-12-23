import { getIn } from '@mk7s/holochart-core';
import type { PointerEventData } from '../events.ts';
import { loadTraceFacts } from '../a11y/features.ts';
import { traceInsights } from '../a11y/trace-insights.ts';
import type { ChartInsights, ChartView, HoveredPoint } from '../a11y/insights.ts';
import { accessibleText, formatAxisValue, traceNameText } from '../a11y/text.ts';
import { selectionOf } from './selection.ts';
import type { ChartState } from './state.ts';

/**
 * What the chart shows, as data (V3-AG8): each shown trace's facts and the current view. Loads the
 * insight code (with the summary rules) on first use; `undefined` before the first draw.
 */
export async function insights(
  runtime: ChartState,
  points: PointerEventData['points'],
): Promise<ChartInsights | undefined> {
  await runtime.partsLoad;
  const full = runtime.full;
  if (!full) return undefined;
  const { traceFacts } = await loadTraceFacts();
  const entries = traceInsights({
    fullLayout: full.fullLayout,
    fullData: full.fullData,
    fullConfig: full.fullConfig,
    axes: runtime.axes,
    module: (i) => runtime.traces[i]?.module,
    calc: (i) => {
      const slot = runtime.traces[i];
      return slot?.hasCalc ? { value: slot.calc } : undefined;
    },
    summarize: null,
    tables: false,
  });
  return {
    traces: entries.map(({ trace, name, type, insight }) => ({
      trace,
      name,
      type,
      ...traceFacts(insight),
    })),
    view: chartView(
      runtime,
      points.map(({ curveNumber, pointNumber, x, y, z }) => ({
        trace: curveNumber,
        point: pointNumber,
        ...(x === undefined ? {} : { x }),
        ...(y === undefined ? {} : { y }),
        ...(z === undefined ? {} : { z }),
      })),
    ),
  };
}

function chartView(runtime: ChartState, hovered: readonly HoveredPoint[]): ChartView {
  const fullData = runtime.full?.fullData ?? [];
  const axes: ChartView['axes'][number][] = [];
  for (const axis of runtime.axes.values()) {
    const range = axis.full.range as readonly unknown[] | undefined;
    const a = Number(range?.[0]);
    const b = Number(range?.[1]);
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    const title = accessibleText(getIn(axis.full, 'title.text'));
    axes.push({
      id: axis.id,
      type: axis.type,
      ...(title ? { title } : {}),
      range: [a, b],
      rangeText: [formatAxisValue(axis, a), formatAxisValue(axis, b)],
    });
  }
  const hiddenTraces: { trace: number; name: string }[] = [];
  const selected: { trace: number; points: readonly number[] }[] = [];
  fullData.forEach((trace, index) => {
    if (trace.visible === 'legendonly') {
      hiddenTraces.push({ trace: index, name: traceNameText(trace['name'], index) });
    }
    const points = selectionOf(runtime, index);
    if (points && points.length > 0) selected.push({ trace: index, points: [...points] });
  });
  return { axes, hiddenTraces, selected, hovered };
}
