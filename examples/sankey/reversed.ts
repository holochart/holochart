import { createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * A sankey read from right to left: `direction: 'reversed'` puts the sources on the right.
 * `node.sort: 'input'` keeps the age groups in the order they are listed instead of the order that
 * shortens the links, `link.sort: 'input'` stacks each node's links the same way, and
 * `node.hoverlabel` / `link.hoverlabel` style the two kinds of hover label separately.
 */
export const meta: ExampleMeta = {
  title: 'Sankey: reversed, in input order',
  description: 'Library loans by age group, flowing right to left with the groups kept in order.',
  tags: ['sankey', 'hierarchical', 'flow', 'direction', 'sort', 'hoverlabel'],
  testTolerance: 0.004,
};

const AGES = ['Under 12', '12 to 17', '18 to 64', '65 and over'];
const SHELVES = ['Picture books', 'Comics', 'Novels', 'Non-fiction'];

/** Loans per age group (rows) and shelf (columns), synthetic. */
const LOANS = [
  [420, 180, 60, 40],
  [10, 260, 190, 70],
  [120, 90, 380, 310],
  [30, 10, 290, 160],
];

export function run(el: HTMLElement): ExampleHandle {
  const links = LOANS.flatMap((row, age) =>
    row.map((value, shelf) => ({ source: age, target: AGES.length + shelf, value })),
  );
  const chart = createChart(el, {
    data: [
      {
        type: 'sankey',
        direction: 'reversed',
        valueformat: ',.0f',
        valuesuffix: ' loans',
        node: {
          label: [...AGES, ...SHELVES],
          sort: 'input',
          hoverlabel: { font: { size: 14 } },
        },
        link: {
          source: links.map((l) => l.source),
          target: links.map((l) => l.target),
          value: links.map((l) => l.value),
          sort: 'input',
          hoverlabel: { bgcolor: 'white', bordercolor: 'gray', font: { color: 'black' } },
        },
      },
    ],
    layout: { title: { text: 'Library loans by age group' } },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}
