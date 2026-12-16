import { createChart, type FigureInput } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * A circle that turns out to be a helix (V3-D1): seen from above, a path through 3D space draws
 * a circle on a 2D chart. `react` with a `layout.transition` swaps in a `scatter3d` of the same
 * path with its height. The scene starts looking straight down, so the circle stays put, then
 * the camera orbits down to the side while the path rises into a helix. Back is the same in
 * reverse.
 */
export const meta: ExampleMeta = {
  title: 'From flat to deep: a circle that is a helix',
  description:
    'A 2D line that morphs into a 3D line of the same points: seen from above it was a circle, from the side it is a helix.',
  tags: [
    'scatter',
    'scatter3d',
    'line',
    'animation',
    'transitions',
    '3d-native',
    'from-flat-to-deep',
  ],
  testTolerance: 0.01,
};

const TRANSITION = { duration: 1600, easing: 'cubic-in-out' } as const;

export function run(el: HTMLElement): ExampleHandle {
  const x: number[] = [];
  const y: number[] = [];
  const z: number[] = [];
  for (let i = 0; i <= 600; i++) {
    const t = (i / 600) * 6 * Math.PI;
    x.push(Math.cos(t));
    y.push(Math.sin(t));
    z.push(t / (2 * Math.PI));
  }
  const line = { width: 3, color: '#f5a524' };
  const menu = {
    type: 'buttons',
    direction: 'right',
    x: 0,
    xanchor: 'left',
    y: 1.12,
    buttons: [
      { label: 'Above', method: 'skip', args: [] },
      { label: 'Side', method: 'skip', args: [] },
    ],
  };
  const flat: FigureInput = {
    data: [{ type: 'scatter', mode: 'lines', x, y, line }],
    layout: {
      title: { text: 'Seen from above' },
      xaxis: { range: [-1.3, 1.3], scaleanchor: 'y', title: { text: 'x' } },
      yaxis: { range: [-1.3, 1.3], title: { text: 'y' } },
      showlegend: false,
      updatemenus: [menu],
      transition: TRANSITION,
    },
  };
  const deep: FigureInput = {
    data: [{ type: 'scatter3d', mode: 'lines', x, y, z, line }],
    layout: {
      title: { text: 'Seen from the side: three turns' },
      scene: {
        xaxis: { title: { text: 'x' } },
        yaxis: { title: { text: 'y' } },
        zaxis: { title: { text: 'turns' } },
        aspectmode: 'manual',
        aspectratio: { x: 1, y: 1, z: 1.4 },
        camera: { eye: { x: 1.9, y: -0.9, z: 0.5 } },
      },
      showlegend: false,
      updatemenus: [menu],
      transition: TRANSITION,
    },
  };
  const chart = createChart(el, flat);
  const off = chart.on('buttonclicked', ({ button }) => {
    void chart.react(button.label === 'Side' ? deep : flat).catch(() => undefined);
  });
  // `react` with a transition resolves once it has finished: shown (and tested) from the side.
  const ready = chart.ready.then(() => chart.react(deep));
  return {
    ready: ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => {
      off();
      chart.destroy();
    },
  };
}
