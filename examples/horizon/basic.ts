import { createChart } from '@mk7s/holochart';
import '@mk7s/holochart/distributions';
import { rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/** The smallest horizon chart: five seeded waves, three bands, positive blue and negative red. */
export const meta: ExampleMeta = {
  title: 'Horizon: basic',
  description: 'Five seeded series folded into three bands around zero, blue above and red below.',
  tags: ['horizon', 'timeseries', 'basic'],
};

export function run(el: HTMLElement): ExampleHandle {
  const random = rng(6);
  const z = Array.from({ length: 5 }, (_, s) => {
    const phase = random() * 6;
    const amp = 1 + s * 0.6;
    return Array.from(
      { length: 200 },
      (_, t) => amp * Math.sin(t / 18 + phase) + 0.4 * Math.sin(t / 5),
    );
  });
  const chart = createChart(el, {
    data: [{ type: 'horizon', name: 'waves', z, y: ['a', 'b', 'c', 'd', 'e'] }],
    layout: { title: { text: 'Five series, three bands' }, showlegend: false },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}
