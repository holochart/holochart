import { isPlainObject, type FigureInput } from '@mk7s/holochart-core';
import { withDatasets } from './run.ts';
import { chartObjects } from './objects.ts';
import type { ChartState } from './state.ts';
import type { figureExportSource } from './export-source.ts';

/** Capture the plotted inputs now. The factory can load later without seeing a newer edit. */
export function captureExport(runtime: ChartState): Parameters<typeof figureExportSource> {
  const figure = withDatasets(runtime, runtime.figure);
  const data = figure.data.map((trace, i) => {
    const selection = runtime.traces[i]?.selection;
    if (selection === undefined || !isPlainObject(trace)) return trace;
    return { ...trace, selectedpoints: selection === null ? null : [...selection] };
  });
  const layout = runtime.cssTemplate?.exportLayout() ?? figure.layout;
  return [
    { ...figure, data, layout } as FigureInput,
    runtime.chart.element.ownerDocument,
    { ...runtime.options, registry: runtime.registry },
    runtime.size,
    chartObjects(runtime),
  ];
}
