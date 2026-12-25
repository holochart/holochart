import { createChart } from '@mk7s/holochart';
import hx from '@mk7s/holochart-express';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Express ternary scatter (CHART-3): `px.scatter_ternary` on made-up district results, three vote
 * shares as the components, one trace per winner, marker areas by turnout.
 */
export const meta: ExampleMeta = {
  title: 'Express: ternary scatter of vote shares',
  description: 'Vote shares of three parties by district, colored by winner and sized by votes.',
  tags: ['express', 'scatterternary', 'ternary', 'grouping'],
  size: { width: 640, height: 500 },
  testTolerance: 0.004,
};

const PARTIES = ['Left', 'Center', 'Right'] as const;

/** `[Left, Center, Right]` votes in thousands. */
const VOTES = [
  [41, 22, 18],
  [35, 30, 12],
  [28, 31, 25],
  [12, 38, 20],
  [18, 21, 44],
  [22, 15, 39],
  [30, 28, 27],
  [9, 14, 33],
  [25, 40, 31],
  [48, 19, 30],
  [16, 27, 24],
  [38, 12, 26],
  [20, 33, 17],
  [14, 25, 41],
] as const;

export function run(el: HTMLElement): ExampleHandle {
  const districts = VOTES.map((votes, i) => ({
    district: `District ${i + 1}`,
    Left: votes[0],
    Center: votes[1],
    Right: votes[2],
    votes: votes[0] + votes[1] + votes[2],
    winner: PARTIES[votes.indexOf(Math.max(...votes) as never)],
  }));
  const figure = hx.scatterTernary(districts, {
    a: 'Left',
    b: 'Center',
    c: 'Right',
    color: 'winner',
    size: 'votes',
    sizeMax: 18,
    hoverName: 'district',
    labels: { winner: 'Winner', votes: 'Votes (thousands)' },
    title: 'Vote shares by district',
  });
  const chart = createChart(el, figure);
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}
