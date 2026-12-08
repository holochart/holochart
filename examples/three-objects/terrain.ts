import { createChart } from '@mk7s/holochart';
import {
  BufferAttribute,
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  WireframeGeometry,
  LineSegments,
  LineBasicMaterial,
  Group,
} from 'three';
import { rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * A terrain under a `scatter3d` (V3-D2): weather stations float above a hilly landscape that is
 * a plain three.js mesh, built in data units (x and y in km, height in m) and anchored to the
 * scene with `chart.addObject(terrain, { subplot: 'scene' })`. The scene's aspect ratio and
 * camera apply to it as to the traces, so the stations sit on the ground at any camera angle.
 */
export const meta: ExampleMeta = {
  title: 'three.js objects: a terrain under a scatter3d',
  description:
    'A three.js height-field mesh in data units under a scatter3d of weather stations, anchored to the 3D scene.',
  tags: ['three-objects', 'addObject', 'scatter3d', '3d', 'escape-hatch'],
  testTolerance: 0.01,
};

/** Ground height in m at (x, y) km. */
function height(x: number, y: number): number {
  return (
    420 +
    260 * Math.exp(-((x - 6) ** 2 + (y - 7) ** 2) / 8) +
    140 * Math.exp(-((x - 13) ** 2 + (y - 4) ** 2) / 5) +
    40 * Math.sin(x * 0.9) * Math.cos(y * 0.7)
  );
}

export function run(el: HTMLElement): ExampleHandle {
  // Stations: 40 random points, 30 m above the ground.
  const random = rng(5);
  const sx: number[] = [];
  const sy: number[] = [];
  const sz: number[] = [];
  for (let i = 0; i < 40; i++) {
    const x = random() * 20;
    const y = random() * 12;
    sx.push(x);
    sy.push(y);
    sz.push(height(x, y) + 30);
  }
  const chart = createChart(el, {
    data: [
      {
        type: 'scatter3d',
        mode: 'markers',
        name: 'Stations',
        x: sx,
        y: sy,
        z: sz,
        marker: { size: 4, color: '#ffffff', line: { color: '#1f2937', width: 1 } },
      },
    ],
    layout: {
      title: { text: 'Weather stations over the terrain' },
      showlegend: false,
      scene: {
        xaxis: { title: { text: 'East (km)' }, range: [0, 20] },
        yaxis: { title: { text: 'North (km)' }, range: [0, 12] },
        zaxis: { title: { text: 'Height (m)' }, range: [300, 800] },
        aspectmode: 'manual',
        aspectratio: { x: 1.6, y: 1, z: 0.5 },
        camera: { eye: { x: -1.3, y: -1.6, z: 1.1 } },
      },
    },
  });

  // The terrain, in data units: a 20 × 12 km plane displaced by `height`, coloured by height.
  const plane = new PlaneGeometry(20, 12, 80, 48);
  plane.translate(10, 6, 0);
  const position = plane.getAttribute('position') as BufferAttribute;
  const colors = new Float32Array(position.count * 3);
  const low = new Color('#2f6b3a');
  const high = new Color('#c9b27c');
  const c = new Color();
  for (let i = 0; i < position.count; i++) {
    const z = height(position.getX(i), position.getY(i));
    position.setZ(i, z);
    c.copy(low).lerp(high, Math.min(1, Math.max(0, (z - 400) / 300)));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  plane.setAttribute('color', new BufferAttribute(colors, 3));
  const terrain = new Group();
  const surface = new Mesh(
    plane,
    new MeshBasicMaterial({
      vertexColors: true,
      side: DoubleSide,
      transparent: true,
      opacity: 0.9,
    }),
  );
  const wire = new LineSegments(
    new WireframeGeometry(plane),
    new LineBasicMaterial({ color: '#0b1d10', transparent: true, opacity: 0.15 }),
  );
  terrain.add(surface, wire);
  chart.addObject(terrain, { subplot: 'scene' });

  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => {
      chart.destroy();
      plane.dispose();
      wire.geometry.dispose();
      surface.material.dispose();
      wire.material.dispose();
    },
  };
}
