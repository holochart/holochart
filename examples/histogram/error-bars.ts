import { createChart } from '@mk7s/holochart';
import { gaussian, rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Error bars on bins: `error_y.type: 'sqrt'` draws the square root of each bar's value, which is
 * the usual uncertainty of a count. The bins hold particle energies: a flat background with a peak
 * on it, and the bars show which bumps are larger than chance would make them.
 */
export const meta: ExampleMeta = {
  title: 'Histogram: counting errors',
  description:
    'Detector counts per energy bin with square-root error bars, so a real peak stands out from the noise of the background.',
  tags: ['histogram', 'chart', 'error-bars', 'uncertainty', 'statistical'],
};

export function run(el: HTMLElement): ExampleHandle {
  const random = rng(29);
  const normal = gaussian(random);
  const background = Array.from({ length: 900 }, () => 100 + 60 * random());
  const peak = Array.from({ length: 160 }, () => 125 + 2.5 * normal());
  const chart = createChart(el, {
    data: [
      {
        type: 'histogram',
        name: 'Events',
        x: [...background, ...peak],
        xbins: { start: 100, end: 160, size: 2 },
        // The color has to stand out from the bars and from the background.
        error_y: { type: 'sqrt', color: '#e8a33d', thickness: 1.5, width: 3 },
        hovertemplate: '%{x} GeV<br>%{y} events<extra></extra>',
      },
    ],
    layout: {
      title: { text: 'Events per 2 GeV, with counting errors' },
      bargap: 0.08,
      xaxis: { title: { text: 'Energy (GeV)' } },
      yaxis: { title: { text: 'Events' } },
    },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}
