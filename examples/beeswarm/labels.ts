import { createChart } from '@mk7s/holochart';
import '@mk7s/holochart/distributions';
import { gaussian, rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * A beeswarm of named points: every marker has a `text`, shown on hover, so the swarm is a way to
 * find individuals as well as to see the distribution.
 */
export const meta: ExampleMeta = {
  title: 'Beeswarm: named points',
  description:
    'Seeded scores for 120 named teams in three leagues, each marker labeled on hover with its `text`.',
  tags: ['beeswarm', 'distribution', 'markers', 'hover', 'text'],
};

export function run(el: HTMLElement): ExampleHandle {
  const normal = gaussian(rng(12));
  const x: number[] = [];
  const y: string[] = [];
  const text: string[] = [];
  const leagues = ['North', 'Central', 'South'];
  leagues.forEach((league, l) => {
    for (let i = 0; i < 40; i++) {
      x.push(Math.round(60 + l * 4 + normal() * 9));
      y.push(league);
      text.push(`${league} team ${i + 1}`);
    }
  });
  const chart = createChart(el, {
    data: [
      {
        type: 'beeswarm',
        name: 'points',
        x,
        y,
        text,
        marker: { size: 9, colorscale: 'Plasma' },
        gap: 1.5,
        hovertemplate: '%{text}: %{x} points<extra></extra>',
      },
    ],
    layout: { title: { text: 'Season points by league' }, showlegend: false },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}
