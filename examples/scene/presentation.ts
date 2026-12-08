import { createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Presentation rendering (V3-D3): `layout.effects.preset: 'presentation'` gives a 3D chart soft
 * contact shadows on the floor of its axis box, ambient occlusion where columns meet, and a
 * studio light rig. The buttons switch between no effects, `presentation` and `print` with a
 * `relayout`.
 */
export const meta: ExampleMeta = {
  title: 'Presentation rendering: shadows and ambient occlusion',
  description:
    'A 3D column chart with the presentation preset: contact shadows, ambient occlusion and studio lighting, with buttons for the print preset and none.',
  tags: [
    'bar3d',
    '3d',
    'effects',
    'shadows',
    'ambient-occlusion',
    'presentation',
    'holochart-extension',
  ],
  // Screen-space effects: SwiftShader rasterizes slightly differently on Linux (CI).
  testTolerance: 0.01,
};

const PRODUCTS = ['Atlas', 'Beacon', 'Cirrus', 'Delta', 'Echo'];
const REGIONS = ['North', 'South', 'East', 'West'];
const REVENUE = [
  [42, 31, 18, 27, 12],
  [35, 44, 22, 19, 16],
  [28, 26, 39, 33, 21],
  [19, 23, 30, 41, 36],
];

export function run(el: HTMLElement): ExampleHandle {
  const preset = (name: string) => ({
    method: 'relayout' as const,
    label: name,
    args: [{ 'effects.preset': name }],
  });
  const chart = createChart(el, {
    data: REGIONS.map((region, r) => ({
      type: 'bar3d',
      name: region,
      x: PRODUCTS,
      y: PRODUCTS.map(() => region),
      z: REVENUE[r]!,
      // Slim columns leave floor between them for the shadows.
      width: 0.55,
      depth: 0.55,
    })),
    layout: {
      // Shadows darken the floor, so they show on a light one.
      template: 'plotly-classic',
      title: { text: 'Revenue by product and region (k$)' },
      effects: { preset: 'presentation' },
      scene: {
        camera: { eye: { x: 1.45, y: -1.35, z: 1.25 } },
        zaxis: { title: { text: 'revenue' } },
      },
      updatemenus: [
        {
          type: 'buttons',
          direction: 'right',
          x: 0,
          xanchor: 'left',
          y: 1.12,
          active: 1,
          buttons: [preset('none'), preset('presentation'), preset('print')],
        },
      ],
    },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}
