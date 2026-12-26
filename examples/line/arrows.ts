import { createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Arrows along a line (CHART-4): `marker.angleref: 'previous'` turns each marker away from the
 * point before it, and `line.backoff` (`'auto'` by default) ends the line at the back of the arrow.
 * The second trace leaves room around its points with `marker.standoff`.
 */
export const meta: ExampleMeta = {
  title: 'Line: arrows along a path',
  description:
    'A predator and prey cycle and a planned path, drawn as arrows that follow the line with marker.angleref.',
  tags: ['scatter', 'line', 'arrow', 'markers'],
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  // One Lotka–Volterra cycle, sampled every 80 steps.
  const hares: number[] = [];
  const lynx: number[] = [];
  let h = 30;
  let l = 8;
  for (let step = 0; step <= 960; step++) {
    if (step % 80 === 0) {
      hares.push(h);
      lynx.push(l);
    }
    const dh = 0.5 * h - 0.025 * h * l;
    const dl = 0.018 * h * l - 0.6 * l;
    h += dh * 0.012;
    l += dl * 0.012;
  }

  const chart = createChart(el, {
    data: [
      {
        type: 'scatter',
        mode: 'lines+markers',
        name: 'One cycle',
        x: hares,
        y: lynx,
        line: { width: 2, color: '#5e74d5' },
        marker: { symbol: 'arrow', size: 14, angleref: 'previous' },
      },
      {
        type: 'scatter',
        mode: 'markers+lines',
        name: 'Planned path',
        x: [18, 26, 33.3],
        y: [34, 26, 20],
        line: { width: 1.5, color: '#cc540a', dash: 'dot' },
        marker: { symbol: 'arrow-wide', size: 12, angleref: 'previous', standoff: 8 },
      },
    ],
    layout: {
      title: { text: 'Hares and lynx over one cycle' },
      xaxis: { title: { text: 'Hares (thousands)' } },
      yaxis: { title: { text: 'Lynx (thousands)' } },
    },
  });

  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}
