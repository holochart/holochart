import { createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/** The gradient of a function over its contours (CHART-7): arrows point uphill. */
export const meta: ExampleMeta = {
  title: 'Quiver: a gradient over contours',
  description: 'Arrows that point uphill, across the contour lines of the same function.',
  tags: ['quiver', 'gradient', 'contour', 'vector field'],
  size: { width: 640, height: 520 },
  testTolerance: 0.004,
};

/** Two hills: `[height, center x, center y]`. */
const HILLS = [
  [1, -0.9, -0.4],
  [0.7, 1.1, 0.7],
] as const;
const height = (x: number, y: number): number =>
  HILLS.reduce((sum, [h, cx, cy]) => sum + h * Math.exp(-((x - cx) ** 2) - (y - cy) ** 2), 0);

export function run(el: HTMLElement): ExampleHandle {
  const range = (n: number, half: number): number[] =>
    Array.from({ length: n }, (_, i) => half * ((2 * i) / (n - 1) - 1));
  const gx = range(45, 2.4);
  const gy = range(37, 2);
  const x: number[] = [];
  const y: number[] = [];
  const u: number[] = [];
  const v: number[] = [];
  for (const py of range(11, 1.8)) {
    for (const px of range(13, 2.2)) {
      const d = 1e-4;
      x.push(px);
      y.push(py);
      u.push((height(px + d, py) - height(px - d, py)) / (2 * d));
      v.push((height(px, py + d) - height(px, py - d)) / (2 * d));
    }
  }
  const chart = createChart(el, {
    data: [
      {
        type: 'contour',
        x: gx,
        y: gy,
        z: gy.map((b) => gx.map((a) => height(a, b))),
        colorscale: 'Blues',
        colorbar: { title: { text: 'Height' } },
      },
      {
        type: 'quiver',
        name: 'Slope',
        x,
        y,
        u,
        v,
        lengthfactor: 1.5,
        marker: { color: '#ff8a3d', line: { width: 1.5 } },
      },
    ],
    layout: { title: { text: 'The gradient points uphill' } },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}
