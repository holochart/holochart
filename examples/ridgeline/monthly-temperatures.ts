import { createChart } from '@mk7s/holochart';
import '@mk7s/holochart/distributions';
import { gaussian, rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * A ridgeline (V3-C2, `@mk7s/holochart/distributions`): a year of seeded daily highs, one row per
 * month, each row's kernel density overlapping the row above. Rows are colored by their median
 * along a colorscale; the front rows hide the parts of the rows behind them.
 */
export const meta: ExampleMeta = {
  title: 'Ridgeline: daily highs by month',
  description:
    'Twelve months of seeded daily temperature highs as overlapping density curves, colored by each month’s median.',
  tags: ['ridgeline', 'joyplot', 'distribution', 'kde', 'density'],
  size: { width: 760, height: 620 },
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Thirty years of daily highs (°C) for a temperate city: seasonal mean, wider spread in spring. */
function highs() {
  const normal = gaussian(rng(41));
  const random = rng(42);
  const x: number[] = [];
  const y: string[] = [];
  for (let year = 0; year < 30; year++) {
    for (let m = 0; m < 12; m++) {
      const mean = 12 + 11 * Math.sin(((m - 3.2) / 12) * 2 * Math.PI);
      const spread = 3 + 1.5 * Math.cos(((m - 3) / 12) * 2 * Math.PI) ** 2;
      for (let d = 0; d < 30; d++) {
        // A few heat waves in summer give the right tails.
        const wave = m >= 5 && m <= 7 && random() < 0.06 ? 6 + random() * 4 : 0;
        x.push(mean + normal() * spread + wave);
        y.push(MONTHS[m]!);
      }
    }
  }
  return { x, y };
}

export function run(el: HTMLElement): ExampleHandle {
  const chart = createChart(el, {
    data: [
      {
        type: 'ridgeline',
        name: 'Daily high',
        ...highs(),
        overlap: 1.8,
        // Cold blue to warm red (RdYlBu, reversed).
        colorscale: [
          [0, '#313695'],
          [0.25, '#74add1'],
          [0.5, '#ffffbf'],
          [0.75, '#f46d43'],
          [1, '#a50026'],
        ],
        colorby: 'median',
        line: { color: 'rgba(255, 255, 255, 0.95)', width: 1.25 },
        hovertemplate: '%{y}: %{x:.1f} °C<br>median %{median:.1f} °C<extra></extra>',
      },
    ],
    layout: {
      title: { text: 'Daily highs by month, 30 years' },
      xaxis: { title: { text: '°C' }, zeroline: false },
      yaxis: { categoryorder: 'array', categoryarray: [...MONTHS].reverse(), showgrid: false },
      showlegend: false,
      margin: { l: 56 },
    },
    config: { responsive: true },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}
