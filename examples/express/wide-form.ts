import { createChart } from '@mk7s/holochart';
import hx from '@mk7s/holochart-express';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

export const meta: ExampleMeta = {
  title: 'Express: wide-form bars',
  description: 'Plot three value columns as separate medal series without reshaping the table.',
  tags: ['express', 'bar', 'wide-form', 'grouped'],
  size: { width: 640, height: 400 },
};

export function run(el: HTMLElement): ExampleHandle {
  const medals = {
    nation: ['South Korea', 'China', 'Canada'],
    gold: [24, 10, 9],
    silver: [13, 15, 12],
    bronze: [11, 8, 12],
  };
  const chart = createChart(
    el,
    hx.bar(medals, {
      x: 'nation',
      y: ['gold', 'silver', 'bronze'],
      barmode: 'group',
      labels: { nation: 'Nation', variable: 'Medal', value: 'Medals' },
      colorDiscreteMap: { gold: '#d4a937', silver: '#aeb8ca', bronze: '#be8265' },
    }),
  );
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}
