import { createChart } from '@mk7s/holochart';
import '@mk7s/holochart/distributions';
import { gaussian, rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * A baseline other than zero: daily mean temperatures against 18 °C. Above it is cooling weather
 * (red), below heating (blue); `bandsize: 4` makes each band 4 °C, so the darkest red is 30 °C+.
 */
export const meta: ExampleMeta = {
  title: 'Horizon: temperatures around 18 °C',
  description:
    'Seeded daily means for six cities folded around `origin: 18`, 4 °C a band, with dates on x.',
  tags: ['horizon', 'timeseries', 'origin', 'dates'],
};

export function run(el: HTMLElement): ExampleHandle {
  const normal = gaussian(rng(8));
  const cities: [string, number, number][] = [
    ['Oslo', 6, 9],
    ['Berlin', 10, 9],
    ['Madrid', 15, 9],
    ['Cairo', 22, 7],
    ['Singapore', 27.5, 1],
    ['Sydney', 18, -5],
  ];
  const days = 365;
  const x = Array.from({ length: days }, (_, d) =>
    new Date(Date.UTC(2025, 0, 1 + d)).toISOString().slice(0, 10),
  );
  const z = cities.map(([, mean, swing]) =>
    Array.from(
      { length: days },
      (_, d) => mean - swing * Math.cos(((d - 15) / 365) * 2 * Math.PI) + normal() * 1.8,
    ),
  );
  const chart = createChart(el, {
    data: [
      {
        type: 'horizon',
        name: 'temperature',
        x,
        y: cities.map((c) => c[0]),
        z,
        origin: 18,
        bandsize: 4,
        positive: { color: '#b2182b' },
        negative: { color: '#2166ac' },
        hovertemplate: '%{y} %{x}: %{z:.1f} °C<extra></extra>',
      },
    ],
    layout: { title: { text: 'Daily mean temperature vs 18 °C, 2025' }, showlegend: false },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}
