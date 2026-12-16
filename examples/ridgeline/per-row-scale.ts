import { createChart } from '@mk7s/holochart';
import '@mk7s/holochart/distributions';
import { gaussian, rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * `normalize: 'row'`: every row's peak is `overlap` rows tall, so a narrow distribution and a wide
 * one have the same height; with the default `'all'` the narrow one would tower over the wide.
 */
export const meta: ExampleMeta = {
  title: 'Ridgeline: each row scaled on its own',
  description:
    "`normalize: 'row'` gives every row's peak the same height, for comparing shapes rather than densities.",
  tags: ['ridgeline', 'distribution', 'kde', 'normalize'],
};

export function run(el: HTMLElement): ExampleHandle {
  const normal = gaussian(rng(2));
  const x: number[] = [];
  const y: string[] = [];
  const widths = [0.3, 0.6, 1, 1.6, 2.5];
  widths.forEach((sd) => {
    for (let i = 0; i < 400; i++) {
      x.push(normal() * sd);
      y.push(`sd ${sd}`);
    }
  });
  const chart = createChart(el, {
    data: [
      {
        type: 'ridgeline',
        name: 'spread',
        x,
        y,
        normalize: 'row',
        overlap: 1.2,
        fillcolor: '#4c78a8',
      },
    ],
    layout: { title: { text: "Same peak height per row (normalize: 'row')" }, showlegend: false },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}
