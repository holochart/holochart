import { createChart, type FigureInput } from '@mk7s/holochart';
import {
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  type Object3D,
} from 'three';
import { gaussian, rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Track D in four steps (backlogv3 V3-D1, V3-D2, V3-D3), on one chart of coffee shops in a city:
 *
 * 1. **Map**: a 2D scatter of where the shops are, coloured by daily sales.
 * 2. **Rise** (V3-D1): `react` to a `scatter3d` of the same shops with sales as z. The chart
 *    morphs: the scene starts looking straight down, matching the map, then orbits while the
 *    shops rise to their sales.
 * 3. **Pin** (V3-D2): two three.js objects in data space with `chart.addObject`: a translucent
 *    plane at the sales target (`scale: 'data'`, its size in km and sales), and a pin on the best
 *    shop (`scale: 'pixels'`, its size in scene units). Both turn with the camera.
 * 4. **Polish** (V3-D3): `effects.preset: 'presentation'` adds contact shadows on the floor,
 *    ambient occlusion and a light rig.
 *
 * It plays through once; the buttons jump to any step, forward or back. Reduced motion snaps.
 */
export const meta: ExampleMeta = {
  title: 'Track D in four steps: from a flat map to a finished 3D chart',
  description:
    'A 2D map of shops morphs into 3D, gets a three.js target plane and pin in data space, then the presentation preset adds shadows and ambient occlusion.',
  tags: [
    'demo',
    'view3d',
    'animation',
    'from-flat-to-deep',
    'three-objects',
    'addObject',
    'effects',
    'presentation',
    'scatter3d',
    'holochart-extension',
  ],
  size: { width: 900, height: 600 },
  testTolerance: 0.02,
};

const TRANSITION = { duration: 1400, easing: 'cubic-in-out' } as const;
/** Sales target, $k a day: the plane. */
const TARGET = 3;
const TITLES = [
  '1 · Map: where the shops are',
  '2 · Rise: the same shops, lifted by daily sales',
  '3 · Pin: a target plane and the best shop, in data space',
  '4 · Polish: contact shadows, ambient occlusion, studio light',
];
/** How long each step holds before the next one, ms. */
const HOLD = 1600;

export function run(el: HTMLElement): ExampleHandle {
  // Three neighbourhoods; downtown sells the most.
  const normal = gaussian(rng(7));
  const x: number[] = [];
  const y: number[] = [];
  const z: number[] = [];
  for (const k of [
    { x: 0, y: 0, s: 1.2, sales: 3.4, n: 70 },
    { x: 4.5, y: 2.5, s: 1.0, sales: 2.2, n: 50 },
    { x: -3.5, y: 3.5, s: 1.4, sales: 1.5, n: 60 },
  ]) {
    for (let i = 0; i < k.n; i++) {
      x.push(+(k.x + normal() * k.s).toFixed(2));
      y.push(+(k.y + normal() * k.s).toFixed(2));
      z.push(+Math.max(0.3, k.sales + normal() * 0.6).toFixed(2));
    }
  }
  const best = z.indexOf(Math.max(...z));
  const marker = {
    color: z,
    colorscale: 'Viridis',
    cmin: 0,
    cmax: 5,
    showscale: true,
    colorbar: { title: { text: '$k / day' }, len: 0.6 },
  };
  const buttons = {
    type: 'buttons',
    direction: 'right',
    x: 0,
    xanchor: 'left',
    y: 1.1,
    showactive: true,
    buttons: ['Map', 'Rise', 'Pin', 'Polish'].map((label) => ({ label, method: 'skip', args: [] })),
  };
  const common = {
    // Shadows darken the floor, so they show on a light one.
    template: 'plotly-classic',
    showlegend: false,
    margin: { t: 90 },
    transition: TRANSITION,
  };
  const flat = (step: number): FigureInput => ({
    data: [{ type: 'scatter', mode: 'markers', x, y, marker: { ...marker, size: 8 } }],
    layout: {
      ...common,
      title: { text: TITLES[step] },
      xaxis: { title: { text: 'East (km)' }, zeroline: false },
      yaxis: { title: { text: 'North (km)' }, zeroline: false, scaleanchor: 'x' },
      updatemenus: [{ ...buttons, active: step }],
    },
  });
  const deep = (step: number): FigureInput => ({
    data: [{ type: 'scatter3d', mode: 'markers', x, y, z, marker: { ...marker, size: 4 } }],
    layout: {
      ...common,
      title: { text: TITLES[step] },
      effects: { preset: step >= 3 ? 'presentation' : 'none' },
      scene: {
        xaxis: { title: { text: 'East (km)' } },
        yaxis: { title: { text: 'North (km)' } },
        zaxis: { title: { text: 'Sales ($k / day)' }, range: [0, 5.5] },
        aspectmode: 'manual',
        aspectratio: { x: 1.3, y: 1, z: 0.7 },
        camera: { eye: { x: 1.35, y: -1.55, z: 0.95 } },
      },
      updatemenus: [{ ...buttons, active: step }],
    },
  });

  // Step 3's objects. The plane is in data units (km by km, at the target's sales); the pin is
  // anchored at the best shop and sized in scene units (the box is 1 unit per aspect unit).
  const xs = [Math.min(...x), Math.max(...x)];
  const ys = [Math.min(...y), Math.max(...y)];
  const plane = new Mesh(
    new PlaneGeometry(xs[1]! - xs[0]!, ys[1]! - ys[0]!),
    new MeshBasicMaterial({
      color: '#e5484d',
      transparent: true,
      opacity: 0.12,
      side: DoubleSide,
      depthWrite: false,
    }),
  );
  plane.position.set((xs[0]! + xs[1]!) / 2, (ys[0]! + ys[1]!) / 2, TARGET);
  const red = new MeshBasicMaterial({ color: '#e5484d' });
  const pin = new Group();
  // Cone and cylinder are built along +y: turn them onto z, the cone's point down.
  const head = new Mesh(new ConeGeometry(0.035, 0.09, 24), red);
  head.rotation.x = -Math.PI / 2;
  head.position.z = 0.2;
  const stem = new Mesh(new CylinderGeometry(0.005, 0.005, 0.15, 8), red);
  stem.rotation.x = Math.PI / 2;
  stem.position.z = 0.08;
  pin.add(head, stem);
  pin.position.set(x[best]!, y[best]!, z[best]!);
  const objects: { remove(): void }[] = [];
  const pinObjects = (on: boolean): void => {
    if (!on) {
      for (const o of objects.splice(0)) o.remove();
    } else if (objects.length === 0) {
      objects.push(
        chart.addObject(plane, { subplot: 'scene' }),
        chart.addObject(pin, { subplot: 'scene', scale: 'pixels' }),
      );
    }
  };

  const chart = createChart(el, flat(0));
  let step = 0;
  /** Go to `to` (0–3) from wherever the chart is: one `react` (or `relayout`) per call. */
  const go = async (to: number): Promise<void> => {
    const from = step;
    step = to;
    if (to === 0) {
      // The scene goes away: take the objects out first.
      pinObjects(false);
      await chart.react(flat(0));
      return;
    }
    if (to < 2) pinObjects(false);
    if (from === 0) await chart.react(deep(to));
    else
      await chart.relayout({
        'title.text': TITLES[to],
        'effects.preset': to >= 3 ? 'presentation' : 'none',
        'updatemenus[0].active': to,
      });
    if (to >= 2 && step === to) pinObjects(true);
  };

  // Play through once, then hand over to the buttons.
  let stopped = false;
  const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
  const play = async (): Promise<void> => {
    await chart.ready;
    for (let s = 1; s < 4 && !stopped; s++) {
      await wait(s === 1 ? HOLD / 2 : HOLD);
      if (!stopped) await go(s);
    }
    await chart.ready;
  };
  const ready = play().catch(() => undefined);
  const off = chart.on('buttonclicked', ({ active }) => {
    stopped = true;
    if (active >= 0) void go(active).catch(() => undefined);
  });

  return {
    ready,
    renderer: chart.three.renderer,
    dispose: () => {
      stopped = true;
      off();
      chart.destroy();
      for (const o of [plane, pin] as Object3D[])
        o.traverse((m) => (m as Mesh).geometry?.dispose());
      plane.material.dispose();
      red.dispose();
    },
  };
}
