import { createChart, type FigureInput } from '@mk7s/holochart';
import { gaussian, rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * From flat to deep (V3-D1): a 2D scatter of two measurements turns into a `scatter3d` of the
 * same points with a third. `react` with a `layout.transition` swaps the figure; Holochart
 * morphs it. The scene starts as a straight-down view that matches the 2D plot, then the
 * camera orbits to its own view while the points rise to their z. The buttons go back and
 * forth. Reduced motion snaps.
 */
export const meta: ExampleMeta = {
  title: 'From flat to deep: a 2D scatter that turns into 3D',
  description:
    'A 2D scatter morphs into a scatter3d of the same points: the camera orbits up from a top-down view while the points rise to their third value.',
  tags: [
    'view3d',
    'animation',
    'transitions',
    'scatter',
    'scatter3d',
    '3d-native',
    'from-flat-to-deep',
  ],
  testTolerance: 0.01,
};

const TRANSITION = { duration: 1200, easing: 'cubic-in-out' } as const;

export function run(el: HTMLElement): ExampleHandle {
  const normal = gaussian(rng(21));
  const x: number[] = [];
  const y: number[] = [];
  const z: number[] = [];
  const color: number[] = [];
  for (const [cx, cy, cz] of [
    [2, 3, 1],
    [6, 4, 7],
    [4, 8, 4],
  ] as const) {
    for (let i = 0; i < 150; i++) {
      x.push(cx + normal() * 0.8);
      y.push(cy + normal() * 0.8);
      z.push(cz + normal() * 0.8);
      color.push(cz);
    }
  }
  const marker = { size: 5, color, colorscale: 'Viridis', opacity: 0.85 };
  const buttons = {
    type: 'buttons',
    direction: 'right',
    x: 0,
    xanchor: 'left',
    y: 1.12,
    buttons: [
      { label: 'Flat', method: 'skip', args: [] },
      { label: 'Deep', method: 'skip', args: [] },
    ],
  };
  const flat: FigureInput = {
    data: [{ type: 'scatter', mode: 'markers', x, y, marker }],
    layout: {
      title: { text: 'Two measurements… and a third' },
      xaxis: { title: { text: 'Length' } },
      yaxis: { title: { text: 'Width' } },
      showlegend: false,
      updatemenus: [buttons],
      transition: TRANSITION,
    },
  };
  const deep: FigureInput = {
    data: [{ type: 'scatter3d', mode: 'markers', x, y, z, marker: { ...marker, size: 3 } }],
    layout: {
      title: { text: 'Two measurements… and a third' },
      scene: {
        xaxis: { title: { text: 'Length' } },
        yaxis: { title: { text: 'Width' } },
        zaxis: { title: { text: 'Depth' } },
        camera: { eye: { x: 1.5, y: -1.5, z: 0.9 } },
      },
      showlegend: false,
      updatemenus: [buttons],
      transition: TRANSITION,
    },
  };
  const chart = createChart(el, flat);
  const off = chart.on('buttonclicked', ({ button }) => {
    void chart.react(button.label === 'Deep' ? deep : flat).catch(() => undefined);
  });
  // `react` with a transition resolves once it has finished: shown (and tested) in 3D.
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
