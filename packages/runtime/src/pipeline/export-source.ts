import type { ChartState } from './state.ts';
import type { ExportPainter, ExportSource } from '../export/types.ts';
import { isPlainObject, type FigureInput } from '@mk7s/holochart-core';
import { type ChartOptions, Chart, exportPainters } from '../chart.ts';
import type { Size } from '../layout.ts';
import { DEFAULT_SIZE, OFFSCREEN } from './mount.ts';
import { chartObjects, loadObjects } from './objects.ts';

/** The current figure, size and renderer setup, for an offscreen export chart. */
export function exportSource(runtime: ChartState): ExportSource {
  const figure = runtime.figure;
  // The interactive selection (E6.3) lives in the trace slots: hand it over as `selectedpoints`.
  const data = figure.data.map((trace, i) => {
    const selection = runtime.traces[i]?.selection;
    if (selection === undefined || !isPlainObject(trace)) return trace;
    return { ...trace, selectedpoints: selection === null ? null : [...selection] };
  });
  return figureExportSource(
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
  );
}

/**
 * What the export code needs to draw `figure` offscreen (see `export/image.ts`): an offscreen
 * chart factory with `options`' registry and renderer factory, and the default size — `size`, else
 * the figure's `layout.width` / `height`, else 700 × 450 like a chart in an unsized element.
 * Internal: used by `chart.toImage` and the functional `toImage(figure)`.
 */
export function figureExportSource(
  figure: FigureInput,
  document: Document,
  options: ChartOptions = {},
  size?: Readonly<Size>,
  objects: ReturnType<typeof chartObjects> = [],
): ExportSource {
  const layout = isPlainObject(figure.layout) ? figure.layout : {};
  const dim = (key: 'width' | 'height'): number => {
    const v = layout[key];
    return typeof v === 'number' && v >= 10 ? v : DEFAULT_SIZE[key];
  };
  const renderRoot = options.renderRoot;
  return {
    figure,
    width: size?.width ?? dim('width'),
    height: size?.height ?? dim('height'),
    document,
    create: (host, input, pixelRatio) => {
      OFFSCREEN.add(host);
      const chart = new Chart(host, input, {
        ...(options.registry ? { registry: options.registry } : {}),
        renderRoot: {
          ...(renderRoot?.createRenderer ? { createRenderer: renderRoot.createRenderer } : {}),
          ...(renderRoot?.scheduler ? { scheduler: renderRoot.scheduler } : {}),
          pixelRatio,
        },
      });
      // `chart.addObject` objects: clones share the caller's geometry and materials, and the
      // export chart detaches them before it disposes its viewports.
      for (const { object, options: placed } of objects) chart.addObject(object.clone(), placed);
      return {
        // Placement of the objects is a lazy chunk: the frame waits for it.
        ready:
          objects.length > 0
            ? Promise.all([chart.ready, loadObjects()]).then(() => {})
            : chart.ready,
        get three() {
          return chart.three;
        },
        destroy: () => chart.destroy(),
        painters: () => exportPainters(chart),
        vectorRoot: () => chart.three.root,
      };
    },
  };
}

/** The views of `runtime` that paint into image exports, for `exportPainters` (`chart.ts`). */
export function statePainters(runtime: ChartState): ExportPainter[] {
  const painters: ExportPainter[] = [];
  for (const slot of runtime.traces) {
    const view = slot?.view;
    if (!slot || !view?.paintExport) continue;
    const rect = slot.domLayer?.rect ?? runtime.plotArea;
    painters.push({ rect: { ...rect }, paint: (g, r) => view.paintExport?.(g, r) });
  }
  return painters;
}
