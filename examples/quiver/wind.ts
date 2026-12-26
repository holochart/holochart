import { createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/** A wind map (CHART-7): the length of each vector also sets its color, with a colorbar. */
export const meta: ExampleMeta = {
  title: 'Quiver: wind speed by color',
  description: 'Wind around a low, colored by speed because the trace has a colorscale.',
  tags: ['quiver', 'vector field', 'wind', 'colorscale', 'colorbar'],
  size: { width: 720, height: 480 },
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  const x: number[] = [];
  const y: number[] = [];
  const u: number[] = [];
  const v: number[] = [];
  for (let lat = 44; lat <= 60; lat += 1.6) {
    for (let lon = -24; lon <= 4; lon += 2) {
      // Counterclockwise wind around a low at 10° W, 52° N, strongest some way out, over a westerly.
      const dx = (lon + 10) / 7;
      const dy = (lat - 52) / 4.5;
      const swirl = 24 * Math.exp((1 - dx * dx - dy * dy) / 2);
      x.push(lon);
      y.push(+lat.toFixed(1));
      u.push(+(5 - swirl * dy).toFixed(1));
      v.push(+(swirl * dx).toFixed(1));
    }
  }
  const chart = createChart(el, {
    data: [
      {
        type: 'quiver',
        x,
        y,
        u,
        v,
        anchor: 'center',
        arrowref: 'paper',
        lengthfactor: 1.4,
        marker: {
          colorscale: 'Viridis',
          colorbar: { title: { text: 'Wind (m/s)' } },
        },
        hovertemplate: '%{y}° N, %{x}°<br>u %{u}, v %{v} m/s<extra></extra>',
      },
    ],
    layout: {
      title: { text: 'Wind around a low west of Ireland' },
      xaxis: { title: { text: 'Longitude' }, ticksuffix: '°', zeroline: false },
      yaxis: { title: { text: 'Latitude' }, ticksuffix: '°' },
    },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}
