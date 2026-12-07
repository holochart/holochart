import { createChart } from '@mk7s/holochart';
import '@mk7s/holochart/distributions';
import { gaussian, rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * A beeswarm (V3-C2, `@mk7s/holochart/distributions`): 3,000 seeded salaries in four teams, one
 * marker each, pushed off their row just enough that none overlap. Placement runs in screen pixels
 * and is redone on zoom, so markers never overlap at any zoom; markers are colored by their value.
 */
export const meta: ExampleMeta = {
  title: 'Beeswarm: salaries by team',
  description:
    '3,000 seeded salaries in four teams, one marker each, packed without overlap and colored by value.',
  tags: ['beeswarm', 'swarm', 'distribution', 'markers'],
  size: { width: 860, height: 560 },
};

const TEAMS: [string, number, number, number][] = [
  ['Design', 400, 92_000, 14_000],
  ['Engineering', 1400, 128_000, 22_000],
  ['Sales', 800, 84_000, 26_000],
  ['Support', 400, 61_000, 9_000],
];

function salaries() {
  const normal = gaussian(rng(5));
  const x: number[] = [];
  const y: string[] = [];
  for (const [team, n, mean, sd] of TEAMS) {
    for (let i = 0; i < n; i++) {
      // Log-normal-ish: a long tail of senior salaries.
      x.push(Math.round((mean * Math.exp((normal() * sd) / mean)) / 500) * 500);
      y.push(team);
    }
  }
  return { x, y };
}

export function run(el: HTMLElement): ExampleHandle {
  const chart = createChart(el, {
    data: [
      {
        type: 'beeswarm',
        name: 'Salary',
        ...salaries(),
        marker: { size: 5, colorscale: 'Viridis' },
        gap: 0.5,
        hovertemplate: '%{y}: $%{x:,}<extra></extra>',
      },
    ],
    layout: {
      title: { text: 'Salaries by team, 3,000 people' },
      xaxis: { title: { text: 'Salary (USD)' }, tickprefix: '$' },
      yaxis: { showgrid: false },
      showlegend: false,
      dragmode: 'zoom',
    },
    config: { responsive: true },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}
