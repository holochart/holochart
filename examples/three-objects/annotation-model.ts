import { createChart } from '@mk7s/holochart';
import {
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  DoubleSide,
} from 'three';
import { gaussian, rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * An annotation model (V3-D2): a 3D pin, built from three.js primitives, stands on the densest
 * cluster of a `scatter3d`. It is anchored at the cluster's centre in data coordinates with
 * `scale: 'pixels'`, so its own size is in scene units: it keeps its shape when the axes'
 * ranges differ by orders of magnitude, and turns with the camera like the data.
 */
export const meta: ExampleMeta = {
  title: 'three.js objects: an annotation model',
  description:
    'A 3D pin made of three.js meshes, anchored at a cluster centre of a scatter3d, sized in scene units.',
  tags: ['three-objects', 'addObject', 'scatter3d', '3d', 'annotations', 'escape-hatch'],
  testTolerance: 0.01,
};

export function run(el: HTMLElement): ExampleHandle {
  const normal = gaussian(rng(3));
  const clusters = [
    { x: 20, y: 3000, z: 0.2, n: 260, s: 1 },
    { x: 60, y: 7000, z: 0.7, n: 120, s: 2.5 },
    { x: 80, y: 2000, z: 0.5, n: 120, s: 2.5 },
  ];
  const x: number[] = [];
  const y: number[] = [];
  const z: number[] = [];
  for (const k of clusters) {
    for (let i = 0; i < k.n; i++) {
      x.push(k.x + normal() * 4 * k.s);
      y.push(k.y + normal() * 300 * k.s);
      z.push(k.z + normal() * 0.03 * k.s);
    }
  }
  const chart = createChart(el, {
    data: [
      {
        type: 'scatter3d',
        mode: 'markers',
        x,
        y,
        z,
        marker: { size: 2.5, color: '#7aa2f7', opacity: 0.8 },
      },
    ],
    layout: {
      title: { text: 'The densest cluster, pinned' },
      showlegend: false,
      scene: {
        xaxis: { title: { text: 'Age' } },
        yaxis: { title: { text: 'Income' } },
        zaxis: { title: { text: 'Score' } },
        camera: { eye: { x: 1.6, y: -1.4, z: 0.9 } },
      },
    },
  });

  // The pin, in scene units (the scene's box is 1 unit across per aspect-ratio unit): a cone on a stem, a ring
  // on the ground. Scene z is up.
  const red = new MeshBasicMaterial({ color: '#e5484d' });
  const pin = new Group();
  // Cone and cylinder are built along +y: turn them onto z (the cone's point down).
  const head = new Mesh(new ConeGeometry(0.06, 0.16, 24), red);
  head.rotation.x = -Math.PI / 2;
  head.position.z = 0.36;
  const stem = new Mesh(new CylinderGeometry(0.008, 0.008, 0.28, 8), red);
  stem.rotation.x = Math.PI / 2;
  stem.position.z = 0.14;
  const ring = new Mesh(
    new RingGeometry(0.07, 0.09, 40),
    new MeshBasicMaterial({ color: '#e5484d', side: DoubleSide, transparent: true, opacity: 0.6 }),
  );
  pin.add(head, stem, ring);
  const densest = clusters[0]!;
  pin.position.set(densest.x, densest.y, densest.z);
  chart.addObject(pin, { subplot: 'scene', scale: 'pixels' });

  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => {
      chart.destroy();
      pin.traverse((o) => (o as Mesh).geometry?.dispose());
      red.dispose();
      (ring.material as MeshBasicMaterial).dispose();
    },
  };
}
