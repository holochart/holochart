import { createChart, type Figure } from '@mk7s/holochart';
import { gaussian, rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * A space-time cube (backlog V3-C2): a city map on the floor of a 3D scene, extruded upward along
 * time. Each courier's day is a path through the cube: across the map as they drive, straight up
 * while they wait, so stops read as vertical posts and fast legs as long slants. Their shadows on
 * the floor show where they went without when. Depots are pillars through the whole day.
 *
 * Built from stock `scatter3d` (lines with NaN gaps, markers, text) and a flat `mesh3d` for the
 * river: every path is one line, so a few hundred couriers stay a few draw calls. Seeded, not
 * real data.
 */
export const meta: ExampleMeta = {
  title: 'Scene: a space-time cube of a courier fleet',
  description:
    'Six couriers’ day in a seeded city: paths rise with time over a street-map floor, stops stand as vertical posts, shadows on the floor.',
  tags: ['scene', '3d', 'scatter3d', 'space-time cube', 'trajectories', 'map', 'time'],
  size: { width: 960, height: 720 },
  testTolerance: 0.006,
};

/** The day runs from 08:00 to 18:00; z is hours since 08:00. */
const START = 8;
const HOURS = 10;

const DEPOTS: [string, number, number][] = [
  ['North depot', 1.5, 7.2],
  ['Harbour depot', -5.2, -3.8],
  ['East depot', 6.4, -1.2],
];

/** Places couriers deliver to, km east and north of the center. */
function stops(random: () => number, normal: () => number): [number, number][] {
  const hubs: [number, number, number][] = [
    [0, 0, 1.4],
    [-2.5, 3.5, 1],
    [3.5, 3, 1.2],
    [2, -4, 1.1],
    [-4, -1, 0.9],
  ];
  return Array.from({ length: 60 }, () => {
    const h = hubs[Math.floor(random() * hubs.length)]!;
    return [h[0] + normal() * h[2], h[1] + normal() * h[2]];
  });
}

/** One courier's day: [x, y, hours] points from depot, through stops, back to depot. */
function courierDay(depot: [number, number], places: [number, number][], seed: number) {
  const random = rng(seed);
  const x = [depot[0]];
  const y = [depot[1]];
  const t = [random() * 0.6];
  // Loading at the depot first.
  x.push(depot[0]);
  y.push(depot[1]);
  t.push(t[0]! + 0.3 + random() * 0.4);
  let now = t[1]!;
  let px = depot[0];
  let py = depot[1];
  // Each leg: drive at ~22 km/h along the street grid (Manhattan distance), then wait.
  while (now < HOURS - 1.2) {
    // The nearest of three random places: a courier works a neighborhood.
    let [nx, ny] = places[Math.floor(random() * places.length)]!;
    for (let a = 0; a < 2; a++) {
      const [qx, qy] = places[Math.floor(random() * places.length)]!;
      if (Math.abs(qx - px) + Math.abs(qy - py) < Math.abs(nx - px) + Math.abs(ny - py)) {
        nx = qx;
        ny = qy;
      }
    }
    const drive = (Math.abs(nx - px) + Math.abs(ny - py)) / (14 + random() * 6);
    // Drive one block direction, then the other (a corner on the map).
    const cornerT =
      now + (drive * Math.abs(nx - px)) / (Math.abs(nx - px) + Math.abs(ny - py) || 1);
    x.push(nx, nx);
    y.push(py, ny);
    t.push(cornerT, now + drive);
    now += drive;
    const wait = 0.25 + random() * 0.6;
    x.push(nx);
    y.push(ny);
    t.push((now += wait));
    px = nx;
    py = ny;
  }
  const back = (Math.abs(depot[0] - px) + Math.abs(depot[1] - py)) / 22;
  x.push(depot[0]);
  y.push(depot[1]);
  t.push(Math.min(HOURS, now + back));
  return { x, y, t };
}

/** The street grid: lines every 1 km, as one NaN-separated line. */
function streets() {
  const x: number[] = [];
  const y: number[] = [];
  for (let k = -8; k <= 8; k++) {
    x.push(k, k, NaN, -8, 8, NaN);
    y.push(-8, 8, NaN, k, k, NaN);
  }
  return { x, y, z: x.map((v) => (Number.isNaN(v) ? NaN : 0)) };
}

/** A river winding across the map, as a flat strip of triangles. */
function river() {
  const x: number[] = [];
  const y: number[] = [];
  const i: number[] = [];
  const j: number[] = [];
  const k: number[] = [];
  const steps = 40;
  for (let s = 0; s <= steps; s++) {
    const cx = -8 + (16 * s) / steps;
    const cy = -6.5 + 1.2 * Math.sin(cx / 2.2) + cx * 0.15;
    x.push(cx, cx);
    y.push(cy - 0.35, cy + 0.35);
    if (s > 0) {
      const a = 2 * (s - 1);
      i.push(a, a + 1);
      j.push(a + 1, a + 3);
      k.push(a + 2, a + 2);
    }
  }
  return { x, y, z: x.map(() => 0.01), i, j, k };
}

/** The land: one plate under the map. */
function land() {
  return {
    x: [-8, 8, 8, -8],
    y: [-8, -8, 8, 8],
    z: [0, 0, 0, 0],
    i: [0, 0],
    j: [1, 2],
    k: [2, 3],
  };
}

const COLORS = ['#ff595e', '#ffca3a', '#8ac926', '#36a9f2', '#c77dff', '#ff924c'];

export function run(el: HTMLElement): ExampleHandle {
  const random = rng(3);
  const normal = gaussian(rng(4));
  const places = stops(random, normal);
  const couriers = COLORS.map((color, c) => {
    const depot = DEPOTS[c % DEPOTS.length]!;
    return { color, depot: depot[0], ...courierDay([depot[1], depot[2]], places, 100 + c) };
  });
  const tickvals = Array.from({ length: HOURS / 2 + 1 }, (_, h) => h * 2);

  const data: Figure['data'] = [
    {
      type: 'mesh3d',
      name: 'land',
      ...land(),
      color: '#1a2233',
      hoverinfo: 'skip',
      showlegend: false,
    },
    {
      type: 'mesh3d',
      name: 'river',
      ...river(),
      color: '#2b6cb0',
      opacity: 0.9,
      hoverinfo: 'skip',
      showlegend: false,
    },
    {
      type: 'scatter3d',
      mode: 'lines',
      name: 'streets',
      ...streets(),
      line: { color: '#3a4256', width: 1 },
      hoverinfo: 'skip',
      showlegend: false,
    },
    // The couriers' shadows on the floor: where, without when.
    {
      type: 'scatter3d',
      mode: 'lines',
      name: 'shadows',
      x: couriers.flatMap((c) => [...c.x, NaN]),
      y: couriers.flatMap((c) => [...c.y, NaN]),
      z: couriers.flatMap((c) => [...c.x.map(() => 0.03), NaN]),
      line: { color: 'rgba(200, 210, 230, 0.35)', width: 2 },
      hoverinfo: 'skip',
      showlegend: false,
    },
    // Depots: pillars through the whole day.
    {
      type: 'scatter3d',
      mode: 'lines+text',
      name: 'depots',
      x: DEPOTS.flatMap(([, x]) => [x, x, NaN]),
      y: DEPOTS.flatMap(([, , y]) => [y, y, NaN]),
      z: DEPOTS.flatMap(() => [0, HOURS, NaN]),
      text: DEPOTS.flatMap(([name]) => ['', name, '']),
      textposition: 'top center',
      textfont: { color: '#c8d0e0', size: 11 },
      line: { color: 'rgba(255, 255, 255, 0.25)', width: 6 },
      hoverinfo: 'skip',
      showlegend: false,
    },
    ...couriers.map((c, n) => ({
      type: 'scatter3d' as const,
      mode: 'lines' as const,
      name: `Courier ${n + 1}`,
      x: c.x,
      y: c.y,
      z: c.t,
      customdata: c.t.map((h) => {
        const minutes = Math.round((START + h) * 60);
        return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
      }),
      line: { color: c.color, width: 4 },
      hovertemplate: `Courier ${n + 1} (from ${c.depot})<br>%{customdata}<extra></extra>`,
    })),
  ];

  const chart = createChart(el, {
    data,
    layout: {
      title: { text: 'A courier fleet’s day: space × time' },
      paper_bgcolor: '#0d111a',
      font: { color: '#c8d0e0' },
      legend: { x: 0.01, y: 0.98, bgcolor: 'rgba(0,0,0,0)' },
      scene: {
        aspectmode: 'manual',
        aspectratio: { x: 1, y: 1, z: 1.1 },
        camera: { eye: { x: 1.55, y: -1.45, z: 0.75 }, center: { x: 0, y: 0, z: -0.12 } },
        bgcolor: '#0d111a',
        xaxis: {
          title: { text: 'km east' },
          range: [-8, 8],
          showbackground: false,
          gridcolor: '#252b3a',
        },
        yaxis: {
          title: { text: 'km north' },
          range: [-8, 8],
          showbackground: false,
          gridcolor: '#252b3a',
        },
        zaxis: {
          title: { text: 'time of day' },
          range: [0, HOURS],
          tickvals,
          ticktext: tickvals.map((h) => `${String(START + h).padStart(2, '0')}:00`),
          gridcolor: '#252b3a',
          showbackground: false,
        },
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
