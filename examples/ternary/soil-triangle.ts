import { createChart } from '@mk7s/holochart';
import { gaussian, rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * The USDA soil texture triangle (CHART-3), the best-known ternary chart: each class is a closed
 * `fill: 'toself'` outline in clay, sand and silt percentages (`ternary.sum: 100`), named by a
 * `mode: 'text'` trace. Made-up soil samples are drawn on top. Hovering a sample shows its three
 * percentages; hovering a class shows its name (`hoveron: 'fills'`).
 */
export const meta: ExampleMeta = {
  title: 'Ternary: the USDA soil texture triangle',
  description:
    'The twelve soil texture classes as filled areas by clay, sand and silt percentage, with soil samples on top.',
  tags: ['ternary', 'scatterternary', 'fills', 'text', 'science'],
  size: { width: 720, height: 600 },
  testTolerance: 0.004,
};

/** Each class: its color, where its name goes and its corners, as `[clay, sand]` percentages. */
type Class = [name: string, color: string, at: number[], ...corners: number[][]];
// prettier-ignore
const CLASSES: readonly Class[] = [
  ['Clay', '#c2703d', [60, 20], [100, 0], [55, 45], [40, 45], [40, 20], [60, 0]],
  ['Silty clay', '#8f7aa8', [46, 7], [60, 0], [40, 20], [40, 0]],
  ['Sandy clay', '#d4a24c', [41, 52], [55, 45], [35, 65], [35, 45]],
  ['Clay loam', '#a5845c', [33.5, 32], [40, 45], [40, 20], [27, 20], [27, 45]],
  ['Silty clay<br>loam', '#7d94b5', [35.5, 10], [40, 20], [40, 0], [27, 0], [27, 20]],
  ['Sandy clay<br>loam', '#ddb768', [28.5, 60], [35, 65], [20, 80], [20, 52], [27, 45], [35, 45]],
  ['Loam', '#9a9a5b', [18, 40], [27, 45], [20, 52], [7, 52], [7, 43], [27, 23]],
  ['Silt loam', '#6fa3a0', [15, 20], [27, 23], [0, 50], [0, 20], [12, 8], [12, 0], [27, 0]],
  ['Silt', '#8cc0c4', [5, 6], [12, 8], [0, 20], [0, 0], [12, 0]],
  ['Sandy loam', '#e3cc7f', [10, 63], [20, 80], [15, 85], [0, 70], [0, 50], [7, 43], [7, 52], [20, 52]],
  ['Loamy<br>sand', '#ead9a0', [6, 82], [15, 85], [10, 90], [0, 85], [0, 70]],
  ['Sand', '#f2e6c4', [3, 92], [10, 90], [0, 100], [0, 85]],
];

/** Soil samples around three sites. */
function samples(): { a: number[]; b: number[]; c: number[] } {
  const normal = gaussian(rng(11));
  const out = { a: [] as number[], b: [] as number[], c: [] as number[] };
  for (const [clay, sand] of [
    [18, 62],
    [24, 34],
    [48, 18],
  ] as const) {
    for (let i = 0; i < 14; i++) {
      const a = Math.round((clay + normal() * 4) * 10) / 10;
      const b = Math.round((sand + normal() * 5) * 10) / 10;
      out.a.push(a);
      out.b.push(b);
      out.c.push(Math.round((100 - a - b) * 10) / 10);
    }
  }
  return out;
}

export function run(el: HTMLElement): ExampleHandle {
  const classes = CLASSES.map(([name, color, , ...corners]) => ({
    type: 'scatterternary' as const,
    name: name.replace('<br>', ' '),
    mode: 'lines' as const,
    // `c` (silt) is left out: it is the rest of `sum`.
    a: [...corners, corners[0]!].map(([clay]) => clay!),
    b: [...corners, corners[0]!].map(([, sand]) => sand!),
    fill: 'toself' as const,
    fillcolor: `${color}59`,
    line: { color, width: 1.25 },
    hoveron: 'fills' as const,
    showlegend: false,
  }));
  const axis = (text: string) => ({
    title: { text },
    ticksuffix: '%',
    dtick: 10,
    layer: 'below traces' as const,
  });
  const chart = createChart(el, {
    data: [
      ...classes,
      {
        type: 'scatterternary',
        mode: 'text',
        a: CLASSES.map(([, , at]) => at[0]!),
        b: CLASSES.map(([, , at]) => at[1]!),
        text: CLASSES.map(([name]) => name),
        textfont: { size: 10, color: '#e6e6ee' },
        hoverinfo: 'skip',
        showlegend: false,
      },
      {
        type: 'scatterternary',
        name: 'Samples',
        mode: 'markers',
        ...samples(),
        marker: { size: 7, color: '#ffffff', line: { color: '#15151d', width: 1 } },
        hovertemplate: 'Clay %{a}<br>Sand %{b}<br>Silt %{c}<extra></extra>',
      },
    ],
    layout: {
      title: { text: 'Soil texture by clay, sand and silt' },
      ternary: { sum: 100, aaxis: axis('Clay'), baxis: axis('Sand'), caxis: axis('Silt') },
    },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}
