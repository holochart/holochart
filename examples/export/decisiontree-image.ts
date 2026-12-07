import { createChart, type Chart } from '@mk7s/holochart';
import '@mk7s/holochart/decisiontree';
import { STATUS_TREE } from '../_lib/decision-trees.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Exporting a `decisiontree` (ADR-030): its cards are HTML, not part of the WebGL frame, so the
 * trace paints the same tree onto the export canvas (`TraceView.paintExport`). The live chart is on
 * top and its PNG from `chart.toImage` below it, at the same size.
 */
export const meta: ExampleMeta = {
  title: 'Export: decision tree to PNG',
  description:
    'A decision tree and its PNG export one above the other: the exported image includes the HTML cards, links and labels.',
  tags: ['export', 'toimage', 'decisiontree', 'dom'],
  size: { width: 1100, height: 820 },
  // The live cards are DOM text rasterized by the OS; the export is Canvas2D text.
  testTolerance: 0.006,
};

const HEIGHT = 410;

export function run(el: HTMLElement): ExampleHandle {
  const chartEl = document.createElement('div');
  chartEl.style.height = `${HEIGHT}px`;
  const img = document.createElement('img');
  img.alt = 'PNG export of the decision tree';
  img.style.cssText = `display:block;width:100%;height:${HEIGHT}px;border-top:1px dashed #888;`;
  el.append(chartEl, img);
  let disposed = false;
  let chart: Chart | undefined = createChart(chartEl, {
    data: [
      { type: 'decisiontree', ...STATUS_TREE, card: { width: 140, padding: 10 }, nodeGap: 12 },
    ],
    layout: { title: { text: 'Live' }, margin: { l: 12, r: 12, t: 40, b: 12 } },
  });
  const ready = chart.ready.then(async (c) => {
    const url = await c.toImage({ format: 'png' });
    if (disposed) return;
    img.src = url;
    await img.decode();
  });
  return {
    ready,
    get renderer() {
      return chart?.three.renderer;
    },
    dispose: () => {
      disposed = true;
      chart?.destroy();
      chart = undefined;
      chartEl.remove();
      img.remove();
    },
  };
}
