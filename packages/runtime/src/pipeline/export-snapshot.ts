import { isPlainObject, type FigureInput } from '@mk7s/holochart-core';
import { chartObjects } from './objects.ts';
import type { ChartState } from './state.ts';
import type { figureExportSource } from './export-source.ts';

/** Capture the plotted inputs now. The factory can load later without seeing a newer edit. */
export function captureExport(runtime: ChartState): Parameters<typeof figureExportSource> {
  const figure = runtime.figure;
  const data = figure.data.map((trace, i) => {
    const selection = runtime.traces[i]?.selection;
    if (selection === undefined || !isPlainObject(trace)) return trace;
    return { ...trace, selectedpoints: selection === null ? null : [...selection] };
  });
  return [
    {
      data,
      layout: figure.layout,
      ...(figure.config === undefined ? {} : { config: figure.config }),
      ...(figure.frames === undefined ? {} : { frames: figure.frames }),
      ...(figure.datasets === undefined ? {} : { datasets: figure.datasets }),
    } as FigureInput,
    runtime.chart.element.ownerDocument,
    { ...runtime.options, registry: runtime.registry },
    runtime.size,
    chartObjects(runtime),
  ];
}
