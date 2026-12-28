import { componentsReady, createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/** A coordinate system without labels, bent around a circle, under a scatter trace (CHART-11). */
export const meta: ExampleMeta = {
  title: 'Carpet: a grid around a cylinder',
  description: 'Rings and rays around a cylinder, with sensors placed on top.',
  tags: ['carpet', 'coordinates', 'overlay', 'scatter'],
  size: { width: 640, height: 460 },
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  const angles = Array.from({ length: 25 }, (_, i) => i * 15);
  const radii = [1, 1.3, 1.7, 2.2, 2.8, 3.5];
  const place = (r: number, deg: number): [number, number] => {
    const t = (deg * Math.PI) / 180;
    // Rings get wider toward the right, behind the cylinder.
    return [r * Math.cos(t) + 0.35 * (r - 1) ** 1.5, r * Math.sin(t)];
  };
  const quiet = { showticklabels: 'none' as const };
  const sensors = [
    [1.3, 180],
    [1.7, 60],
    [2.2, 0],
    [1.7, 300],
  ] as const;
  const chart = createChart(el, {
    data: [
      {
        type: 'carpet',
        a: angles,
        b: radii,
        x: radii.map((r) => angles.map((t) => place(r, t)[0])),
        y: radii.map((r) => angles.map((t) => place(r, t)[1])),
        aaxis: { ...quiet, startline: false, endline: false },
        baxis: { ...quiet, startlinewidth: 3, minorgridcount: 1 },
      },
      {
        type: 'scatter',
        mode: 'markers+text',
        x: sensors.map(([r, t]) => place(r, t)[0]),
        y: sensors.map(([r, t]) => place(r, t)[1]),
        text: ['Front', 'Top', 'Wake', 'Bottom'],
        textposition: ['middle left', 'top center', 'top center', 'bottom center'],
        marker: { size: 11 },
      },
    ],
    layout: {
      title: { text: 'Sensors around a cylinder' },
      showlegend: false,
      xaxis: { visible: false },
      yaxis: { visible: false, scaleanchor: 'x' },
    },
  });
  return {
    ready: componentsReady(chart),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}
