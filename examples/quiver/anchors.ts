import { createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/** `anchor` (CHART-7): which part of the arrow sits at its point. */
export const meta: ExampleMeta = {
  title: 'Quiver: anchors',
  description: 'The same vectors from their points (tail), centered on them, and up to them (tip).',
  tags: ['quiver', 'anchor', 'subplots'],
  size: { width: 840, height: 340 },
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  const x = [0, 1, 2, 0, 1, 2, 0, 1, 2];
  const y = [0, 0, 0, 1, 1, 1, 2, 2, 2];
  const anchors = ['tail', 'center', 'tip'] as const;
  const chart = createChart(el, {
    data: anchors.flatMap((anchor, k) => {
      const axes = [{}, { xaxis: 'x2', yaxis: 'y2' }, { xaxis: 'x3', yaxis: 'y3' }][k] as {
        xaxis?: 'x2';
        yaxis?: 'y2';
      };
      return [
        {
          type: 'quiver' as const,
          x,
          y,
          u: x.map(() => 1),
          v: [1, 0.5, 0, 1, 0.5, 0, 1, 0.5, 0],
          anchor,
          ...axes,
        },
        { type: 'scatter' as const, mode: 'markers' as const, x, y, marker: { size: 6 }, ...axes },
      ];
    }),
    layout: {
      showlegend: false,
      grid: { rows: 1, columns: 3, pattern: 'independent' },
      xaxis: { title: { text: "anchor: 'tail'" } },
      xaxis2: { title: { text: "anchor: 'center'" } },
      xaxis3: { title: { text: "anchor: 'tip'" } },
    },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}
