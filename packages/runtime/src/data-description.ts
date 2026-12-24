import { isArrayLike, supplyDefaults, type AnyFigure } from '@mk7s/holochart-core';
import { describeChart, type DescribeInput } from './a11y/describe.ts';
import { traceInsights } from './a11y/trace-insights.ts';
import { loadChartSummary, loadTraceFacts } from './a11y/features.ts';
import { a11yParts } from './a11y/lazy.ts';
import { traceNameText } from './a11y/text.ts';
import { traceAttr } from './fx/point-values.ts';
import type { ChartRegistry } from './registry.ts';

/**
 * Describe a figure after defaults and calc. The caller selects traces whose calculations and
 * descriptions are independent of axes, layout, and browser resources.
 * @internal
 */
export async function describeDataFigure(figure: AnyFigure, registry: ChartRegistry) {
  const { fullLayout, fullData, fullConfig } = supplyDefaults(figure, registry.core);
  const axes: DescribeInput['axes'] = new Map();
  const modules = fullData.map((trace) => registry.getTrace(trace.type));
  const calculated = await Promise.all(
    fullData.map(async (trace, index) => {
      if (trace.visible === false) return;
      const module = modules[index];
      if (!module?.calc) return;
      if (!module.describe) await a11yParts(module);
      return {
        value: await module.calc(trace, {
          fullLayout,
          index,
          axes,
          xaxis: undefined,
          yaxis: undefined,
        }),
      };
    }),
  );
  const input: DescribeInput = {
    fullLayout,
    fullData,
    fullConfig,
    axes,
    module: (index) => modules[index],
    calc: (index) => calculated[index],
    tables: fullConfig.a11y.dataTable !== false,
    summarize: null,
  };
  const insights = traceInsights({ ...input, tables: false });
  const description = describeChart({
    ...input,
    summarize:
      insights.length > 0 && fullConfig.a11y.summaries
        ? (await loadChartSummary()).summarizeChart
        : null,
  });
  const facts = insights.length > 0 ? (await loadTraceFacts()).traceFacts : undefined;
  return {
    ...description,
    tables: description.tables.map(({ row: _row, ...table }) => table),
    insights: {
      traces: facts
        ? insights.map(({ trace, name, type, insight }) => ({
            trace,
            name,
            type,
            ...facts(insight),
          }))
        : [],
      view: {
        axes: [],
        hiddenTraces: fullData.flatMap((trace, index) =>
          trace.visible === 'legendonly'
            ? [{ trace: index, name: traceNameText(trace['name'], index) }]
            : [],
        ),
        selected: fullData.flatMap((trace, index) => {
          const points = traceAttr(trace, figure.data?.[index], 'selectedpoints');
          return isArrayLike(points) && points.length > 0
            ? [{ trace: index, points: Array.from(points, Number) }]
            : [];
        }),
        hovered: [],
      },
    },
  };
}
