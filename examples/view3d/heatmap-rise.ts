import { createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Heatmap cells rising into columns (V3-D1): one `animate` call moves the trace's `depth` from 0
 * to 70 px while `layout.view3d` tilts the plot plane back, so a flat heatmap becomes a city of
 * columns as tall as their values. `depth` animates like any number (or percentage). The
 * buttons go back and forth. Reduced motion snaps.
 */
export const meta: ExampleMeta = {
  title: 'From flat to deep: heatmap cells rise into columns',
  description:
    'A heatmap whose cells rise into columns as the plot tilts back, in one animated transition.',
  tags: [
    'heatmap',
    'depth',
    'view3d',
    '2.5d',
    'animation',
    'transitions',
    '3d-native',
    'holochart-extension',
    'from-flat-to-deep',
  ],
  // Perspective rendering: SwiftShader rasterizes slightly differently on Linux (CI).
  testTolerance: 0.006,
};

const ANIMATION = {
  mode: 'immediate',
  frame: { duration: 1200, redraw: false },
  transition: { duration: 1200, easing: 'cubic-in-out' },
} as const;

const HOURS = ['6h', '9h', '12h', '15h', '18h', '21h'];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function run(el: HTMLElement): ExampleHandle {
  // Visits per hour and weekday: a lunch peak on weekdays, an afternoon one at the weekend.
  const z = DAYS.map((_, d) =>
    HOURS.map((_, h) => {
      const weekend = d >= 5;
      const peak = weekend ? 3 : 2;
      return Math.round(20 + 80 * Math.exp(-((h - peak) ** 2) / 1.6) * (weekend ? 1.3 : 1));
    }),
  );
  const chart = createChart(el, {
    data: [
      {
        type: 'heatmap',
        x: HOURS,
        y: DAYS,
        z,
        colorscale: 'Viridis',
        xgap: 3,
        ygap: 3,
        depth: 0,
        colorbar: { title: { text: 'Visits' } },
      },
    ],
    layout: {
      title: { text: 'Visits by hour and day' },
      updatemenus: [
        {
          type: 'buttons',
          direction: 'right',
          x: 0,
          xanchor: 'left',
          y: 1.14,
          buttons: [
            { label: 'Flat', method: 'animate', args: [['flat'], ANIMATION] },
            { label: 'Deep', method: 'animate', args: [['deep'], ANIMATION] },
          ],
        },
      ],
    },
    frames: [
      { name: 'flat', data: [{ depth: 0 }], layout: { view3d: { enabled: false } } },
      {
        name: 'deep',
        data: [{ depth: 70 }],
        layout: { view3d: { enabled: true, tilt: 35, rotation: -20 } },
      },
    ],
  });
  // `animate` resolves once the transition has finished: shown (and tested) deep.
  const ready = chart.ready.then(() => chart.animate(['deep'], ANIMATION));
  return {
    ready: ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}
