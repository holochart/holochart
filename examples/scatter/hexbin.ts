import { createChart } from '@mk7s/holochart';
import { gaussian, rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * `marker.aggregate: 'hexbin'` (V3-C2): one million points counted into hexagons on the GPU. The
 * hexagons keep their 12 px radius on screen, so zooming in re-bins finer; panning re-bins every
 * frame without touching the data. Colours follow `colorscale` on a log scale, as with
 * `'density'`.
 */
export const meta: ExampleMeta = {
  title: 'Scatter: one million points in hexagonal bins',
  description:
    "A million seeded points with `marker.aggregate: 'hexbin'`: GPU hexagonal binning that re-bins as you zoom and pan.",
  tags: ['scatter', 'markers', 'performance', 'density', 'hexbin'],
};

const COUNT = 1_000_000;

/** Two overlapping clouds with a ridge between them. */
function points(n: number) {
  const random = rng(21);
  const normal = gaussian(rng(22));
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const k = random();
    if (k < 0.45) {
      x[i] = -2 + normal() * 1.1;
      y[i] = -1 + normal() * 0.8;
    } else if (k < 0.85) {
      x[i] = 2.2 + normal() * 0.7;
      y[i] = 1.5 + normal() * 1.2;
    } else {
      const t = random() * 2 - 1;
      x[i] = t * 3 + normal() * 0.3;
      y[i] = t * 1.6 + normal() * 0.3;
    }
  }
  return { x, y };
}

export function run(el: HTMLElement): ExampleHandle {
  const chart = createChart(el, {
    data: [
      {
        type: 'scatter',
        mode: 'markers',
        name: '1M points',
        ...points(COUNT),
        marker: { aggregate: 'hexbin', aggregatesize: 12, colorscale: 'Viridis', size: 4 },
        hovertemplate: '(%{x:.2f}, %{y:.2f})<extra></extra>',
      },
    ],
    layout: {
      title: { text: "1,000,000 points, marker.aggregate: 'hexbin'" },
      xaxis: { range: [-6, 6] },
      yaxis: { range: [-5, 6], scaleanchor: 'x' },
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
