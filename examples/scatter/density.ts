import { createChart } from '@mk7s/holochart';
import { gaussian, rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * `marker.aggregate: 'auto'` (V3-S1): three million points drawn as a per-pixel count, binned on
 * the GPU and coloured on a log scale, so the chart pans and zooms at full frame rate. Zoom into a
 * cluster and the trace switches to markers once there are fewer points than pixels. Hover shows
 * the count of the pixel under the pointer in the density view and individual points after zooming.
 */
export const meta: ExampleMeta = {
  title: 'Scatter: three million points as density',
  description:
    "Three million seeded points with `marker.aggregate: 'auto'`: a GPU density view that turns back into markers as you zoom in.",
  tags: ['scatter', 'markers', 'performance', 'density'],
};

const COUNT = 3_000_000;

/** A spiral of clusters plus a uniform background, so dense and sparse areas both show. */
function points(n: number) {
  const random = rng(11);
  const normal = gaussian(rng(12));
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    if (i % 20 === 0) {
      x[i] = random() * 24 - 12;
      y[i] = random() * 24 - 12;
      continue;
    }
    const arm = random() * 4 * Math.PI;
    const r = 1 + arm * 0.75;
    const spread = 0.25 + arm * 0.06;
    x[i] = r * Math.cos(arm) + normal() * spread;
    y[i] = r * Math.sin(arm) + normal() * spread;
  }
  return { x, y };
}

export function run(el: HTMLElement): ExampleHandle {
  const chart = createChart(el, {
    data: [
      {
        type: 'scatter',
        mode: 'markers',
        name: '3M points',
        ...points(COUNT),
        marker: { aggregate: 'auto', colorscale: 'Viridis', color: '#21918c', size: 4 },
      },
    ],
    layout: {
      title: { text: "3,000,000 points, marker.aggregate: 'auto'" },
      xaxis: { range: [-13, 13] },
      yaxis: { range: [-13, 13], scaleanchor: 'x' },
      dragmode: 'pan',
    },
    config: { responsive: true, scrollZoom: true },
  });

  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}
