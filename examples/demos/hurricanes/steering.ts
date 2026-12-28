import type { ExampleHandle, ExampleMeta } from '../../_lib/types.ts';
import { COAST, motion } from './analysis.mts';
import { LOOK, mountViews } from './ui.mts';

/**
 * Where storms go: the mean motion of every storm that crossed each 5° cell, as a `quiver` over the
 * coastlines. An arrow's length and color are its speed; `cmin` and `cmax` keep the colors the same
 * in all views. The toggle picks the part of the season.
 */
export const meta: ExampleMeta = {
  title: 'Hurricanes: how storms move',
  description:
    'Average direction and speed of Atlantic storms in each five-degree cell as arrows on a map, for three parts of the season.',
  tags: ['demo', 'quiver', 'vector field', 'map', 'weather', 'hurricanes', 'react'],
  size: { width: 960, height: 600 },
  testTolerance: 0.004,
};

const VIEWS = {
  all: { text: 'Whole season', months: [4, 5, 6, 7, 8, 9, 10, 11] },
  early: { text: 'June–July', months: [5, 6] },
  peak: { text: 'August–September', months: [7, 8] },
  late: { text: 'October–November', months: [9, 10] },
};
type View = keyof typeof VIEWS;

const SPEEDS: [number, string][] = [
  [0, '#5b84d8'],
  [0.33, '#36b3a8'],
  [0.66, '#d8c24a'],
  [1, '#ea4b4b'],
];

export function run(el: HTMLElement): ExampleHandle {
  const views = (Object.keys(VIEWS) as View[]).map((value) => ({ value, text: VIEWS[value].text }));
  return mountViews(el, 'Months', views, (view, narrow) => {
    const cells = motion(VIEWS[view].months).filter((c) => c.lon > -100);
    return {
      data: [
        {
          type: 'scatter',
          mode: 'lines',
          x: COAST.lon,
          y: COAST.lat,
          line: { color: '#4a4b5a', width: 1 },
          hoverinfo: 'skip',
          showlegend: false,
        },
        {
          type: 'quiver',
          x: cells.map((c) => c.lon),
          y: cells.map((c) => c.lat),
          u: cells.map((c) => c.u),
          v: cells.map((c) => c.v),
          customdata: cells.map((c) => [Math.hypot(c.u, c.v), c.n]),
          anchor: 'center',
          arrowref: 'paper',
          lengthfactor: 1.5,
          marker: {
            colorscale: SPEEDS,
            cmin: 10,
            cmax: 55,
            line: { width: 2 },
            colorbar: { title: { text: 'km/h' }, thickness: 12, len: 0.7 },
            showscale: !narrow,
          },
          hovertemplate:
            '%{customdata[0]:.0f} km/h, mean of %{customdata[1]} readings<extra></extra>',
          showlegend: false,
        },
      ],
      layout: {
        title: { text: narrow ? '' : 'West on the trade winds, then north and back east' },
        margin: { l: 44, r: 16, t: narrow ? 24 : 56, b: 36 },
        plot_bgcolor: LOOK.bg,
        xaxis: { range: [-102, 0], ticksuffix: '°', zeroline: false, showgrid: false },
        yaxis: { range: [5, 58], ticksuffix: '°', zeroline: false, showgrid: false },
      },
    };
  });
}
