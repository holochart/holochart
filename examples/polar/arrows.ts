import { createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Paths with a direction on polar and ternary subplots: `marker.angleref: 'previous'` turns each
 * arrow away from the point before it, `marker.standoff` stops it before a second trace's points,
 * and the line ends at the back of the arrow. The data is made up.
 */
export const meta: ExampleMeta = {
  title: 'Arrows along a polar and a ternary path',
  description:
    'The drift of a buoy around its mooring and the change of a melt’s composition, with arrows from point to point (marker.angleref, marker.standoff).',
  tags: ['polar', 'ternary', 'arrows', 'line', 'markers'],
  size: { width: 760, height: 400 },
};

const arrows = {
  mode: 'lines+markers' as const,
  line: { width: 2, color: '#8b93a7' },
  marker: {
    symbol: 'arrow',
    size: 14,
    color: '#8b93a7',
    angleref: 'previous' as const,
    standoff: 7,
  },
  hoverinfo: 'skip' as const,
  showlegend: false,
};

const drift = {
  r: [12, 25, 38, 44, 36, 28, 18],
  theta: [20, 45, 85, 130, 165, 215, 280],
};

const melt = { a: [0.7, 0.55, 0.42, 0.3, 0.22], b: [0.2, 0.22, 0.3, 0.42, 0.6] };

export function run(el: HTMLElement): ExampleHandle {
  const chart = createChart(el, {
    data: [
      { type: 'scatterpolar', ...drift, ...arrows },
      {
        type: 'scatterpolar',
        name: 'Buoy, every hour',
        ...drift,
        mode: 'markers',
        marker: { size: 12, color: '#2f9e8f' },
      },
      { type: 'scatterternary', ...melt, ...arrows },
      {
        type: 'scatterternary',
        name: 'Melt, every 5 minutes',
        ...melt,
        mode: 'markers',
        marker: { size: 12, color: '#e8743b' },
      },
    ],
    layout: {
      polar: {
        domain: { x: [0, 0.46] },
        angularaxis: { direction: 'clockwise', rotation: 90 },
        radialaxis: { range: [0, 50], ticksuffix: ' m', angle: 45, nticks: 4 },
      },
      ternary: {
        domain: { x: [0.56, 1] },
        aaxis: { title: { text: 'Fe' } },
        baxis: { title: { text: 'Ni' } },
        caxis: { title: { text: 'Cr' } },
      },
      legend: { orientation: 'h', y: -0.18 },
      margin: { t: 40, b: 60, l: 40, r: 40 },
    },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}
