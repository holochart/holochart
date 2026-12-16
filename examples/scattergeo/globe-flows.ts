import { createChart } from '@mk7s/holochart';
import '@mk7s/holochart/geo';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * A flow map on the 3D globe (backlog V3-C2): air freight between twelve hubs, one trace of
 * origin–destination pairs. `line.lift` raises each route into an arc; `line.flow` streams
 * particles with fading trails along each arc from origin to destination, at a constant speed in
 * degrees per second, so long hauls take longer. Particles pass behind the globe with their arcs
 * and hold still under `prefers-reduced-motion`. Drag to turn the globe.
 *
 * Automated captures (visual tests, gallery thumbnails) get a still frame: `line.flow.time`.
 */
export const meta: ExampleMeta = {
  title: 'Map: freight flows on a 3D globe',
  description:
    'Air freight between twelve hubs as arcs over a 3D globe, with particles streaming from origin to destination.',
  tags: ['geo', 'scattergeo', 'globe3d', '3d', 'arcs', 'flow', 'animation', 'map'],
  size: { width: 900, height: 640 },
  testTolerance: 0.004,
};

const HUBS: Record<string, [number, number]> = {
  Memphis: [-89.98, 35.04],
  Louisville: [-85.74, 38.17],
  Anchorage: [-149.99, 61.17],
  'Los Angeles': [-118.41, 33.94],
  Miami: [-80.29, 25.79],
  'São Paulo': [-46.47, -23.43],
  Leipzig: [12.24, 51.42],
  Liège: [5.44, 50.64],
  Dubai: [55.36, 25.25],
  'Hong Kong': [113.91, 22.31],
  Shanghai: [121.81, 31.14],
  Incheon: [126.45, 37.46],
};

/** Daily freighter departures, origin → destination. */
const ROUTES: [string, string, number][] = [
  ['Hong Kong', 'Anchorage', 14],
  ['Shanghai', 'Anchorage', 11],
  ['Incheon', 'Anchorage', 9],
  ['Anchorage', 'Memphis', 12],
  ['Anchorage', 'Louisville', 10],
  ['Anchorage', 'Los Angeles', 6],
  ['Hong Kong', 'Leipzig', 7],
  ['Shanghai', 'Liège', 5],
  ['Hong Kong', 'Dubai', 8],
  ['Dubai', 'Leipzig', 6],
  ['Dubai', 'Liège', 4],
  ['Leipzig', 'Louisville', 5],
  ['Liège', 'Memphis', 4],
  ['Leipzig', 'Memphis', 3],
  ['Miami', 'São Paulo', 6],
  ['Memphis', 'Miami', 5],
  ['Louisville', 'Miami', 3],
  ['Los Angeles', 'Incheon', 4],
  ['Memphis', 'Los Angeles', 4],
  ['Dubai', 'São Paulo', 2],
];

export function run(el: HTMLElement): ExampleHandle {
  // Heavier lanes get more particles: one trace per weight class keeps a single draw each.
  const classes = [
    { min: 9, count: 6, width: 2.4, color: '#ffb000' },
    { min: 5, count: 4, width: 1.6, color: '#ff6a3d' },
    { min: 0, count: 2, width: 1, color: '#e43f6f' },
  ];
  const still = typeof navigator !== 'undefined' && navigator.webdriver;
  const traces = classes.map((c, k) => {
    const routes = ROUTES.filter(([, , n]) => n >= c.min && (k === 0 || n < classes[k - 1]!.min));
    const lon: number[] = [];
    const lat: number[] = [];
    for (const [from, to] of routes) {
      lon.push(HUBS[from]![0], HUBS[to]![0], NaN);
      lat.push(HUBS[from]![1], HUBS[to]![1], NaN);
    }
    return {
      type: 'scattergeo' as const,
      mode: 'lines' as const,
      name: `${c.min === 0 ? 'under 5' : `${c.min}+`} flights a day`,
      lon,
      lat,
      line: {
        width: c.width,
        color: `${c.color}55`,
        lift: 0.22,
        flow: {
          count: c.count,
          speed: 28,
          size: 2 + c.width * 1.5,
          trail: 7,
          color: c.color,
          ...(still ? { time: 1.5 } : {}),
        },
      },
      hoverinfo: 'skip' as const,
    };
  });
  const chart = createChart(el, {
    data: [
      ...traces,
      {
        type: 'scattergeo',
        mode: 'markers+text',
        name: 'hubs',
        lon: Object.values(HUBS).map((h) => h[0]),
        lat: Object.values(HUBS).map((h) => h[1]),
        text: Object.keys(HUBS),
        textposition: 'top center',
        textfont: { color: '#d8dee9', size: 10 },
        marker: { size: 6, color: '#ffffff', line: { color: '#0b1020', width: 1 } },
        showlegend: false,
      },
    ],
    layout: {
      title: { text: 'Daily air freight between twelve hubs' },
      paper_bgcolor: '#0b1020',
      font: { color: '#d8dee9' },
      legend: { x: 0.01, y: 0.02, bgcolor: 'rgba(0,0,0,0)' },
      geo: {
        fitbounds: false,
        projection: { type: 'globe3d', rotation: { lon: 20, lat: 35 }, scale: 0.85 },
        bgcolor: '#0b1020',
        showocean: true,
        oceancolor: '#111a33',
        landcolor: '#1f2b4a',
        showlakes: false,
        showcountries: true,
        countrycolor: '#2f3d63',
        showcoastlines: true,
        coastlinecolor: '#3b4b78',
      },
    },
    config: { responsive: true },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}
