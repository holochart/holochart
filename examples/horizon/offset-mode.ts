import { createChart } from '@mk7s/holochart';
import '@mk7s/holochart/distributions';
import { gaussian, rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * `mode: 'offset'`: negative values hang from the top of their row instead of growing up from the
 * bottom, so positive and negative parts never sit in the same place.
 */
export const meta: ExampleMeta = {
  title: 'Horizon: negative values from the top',
  description:
    "`mode: 'offset'` hangs negative bands from the top of each row; positive ones grow from the bottom.",
  tags: ['horizon', 'timeseries', 'mode'],
};

export function run(el: HTMLElement): ExampleHandle {
  const normal = gaussian(rng(7));
  const z = Array.from({ length: 8 }, () => {
    let v = 0;
    return Array.from({ length: 240 }, () => (v = v * 0.97 + normal()));
  });
  const chart = createChart(el, {
    data: [
      {
        type: 'horizon',
        name: 'walks',
        z,
        mode: 'offset',
        bands: 4,
        positive: { color: '#1a9850' },
        negative: { color: '#d73027' },
      },
    ],
    layout: { title: { text: "Random walks, mode: 'offset'" }, showlegend: false },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}
