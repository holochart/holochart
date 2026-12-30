import { createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * A matching network on a Smith chart (CHART-11): a series inductor moves the load along a circle of
 * constant resistance, then a shunt capacitor brings it to the center.
 */
export const meta: ExampleMeta = {
  title: 'Smith: matching a load in two steps',
  description: 'A series inductor and a shunt capacitor bring a load of 20 − 30i Ω to 50 Ω.',
  tags: ['smith', 'scattersmith', 'lines', 'annotated'],
  size: { width: 640, height: 540 },
  testTolerance: 0.004,
};

/** `n + 1` values from `a` to `b`. */
const steps = (a: number, b: number, n = 40): number[] =>
  Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

export function run(el: HTMLElement): ExampleHandle {
  const load = { real: 0.4, imag: -0.6 };
  // Where the circle of constant resistance meets a conductance of 1.
  const x = Math.sqrt(load.real - load.real ** 2);
  const series = steps(load.imag, x);
  // Along a conductance of 1: the impedance is 1 / (1 + ib).
  const shunt = steps(-x / load.real, 0);
  const chart = createChart(el, {
    data: [
      {
        type: 'scattersmith',
        name: 'Series inductor',
        mode: 'lines',
        real: series.map(() => load.real),
        imag: series,
        line: { width: 3 },
      },
      {
        type: 'scattersmith',
        name: 'Shunt capacitor',
        mode: 'lines',
        real: shunt.map((b) => 1 / (1 + b * b)),
        imag: shunt.map((b) => -b / (1 + b * b)),
        line: { width: 3 },
      },
      {
        type: 'scattersmith',
        name: 'Impedance',
        mode: 'markers+text',
        real: [load.real, load.real, 1],
        imag: [load.imag, x, 0],
        text: ['Load', 'After the inductor', 'Matched'],
        textposition: ['bottom center', 'top center', 'bottom right'],
        marker: { size: 10, symbol: ['circle', 'circle', 'star'] },
      },
    ],
    layout: {
      title: { text: 'Matching 20 − 30i Ω to 50 Ω' },
      legend: { orientation: 'h', x: 0.5, xanchor: 'center', y: -0.08 },
    },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}
