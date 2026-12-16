import { createChart, type ChartObject } from '@mk7s/holochart';
import { Mesh, MeshBasicMaterial, Shape, ShapeGeometry } from 'three';
import { gaussian, rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * A custom glyph (V3-D2): a five-pointed star, a three.js mesh, marks each monthly high of a
 * daily series. `chart.addObject(star, { scale: 'pixels' })` places it at a data point (a date
 * and a value) and keeps it 18 px across at any zoom. `chart.objectsAt` picks the stars under the
 * pointer: hovering one turns it from amber to red.
 */
export const meta: ExampleMeta = {
  title: 'three.js objects: a custom glyph',
  description:
    'Star meshes anchored at the monthly highs of a time series, a constant size in pixels at any zoom, picked with objectsAt.',
  tags: ['three-objects', 'addObject', 'line', 'timeseries', 'escape-hatch'],
};

/** A five-pointed star, `radius` px from its centre to a point. */
function starGeometry(radius: number): ShapeGeometry {
  const shape = new Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? radius : radius * 0.45;
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    if (i === 0) shape.moveTo(r * Math.cos(a), r * Math.sin(a));
    else shape.lineTo(r * Math.cos(a), r * Math.sin(a));
  }
  return new ShapeGeometry(shape);
}

export function run(el: HTMLElement): ExampleHandle {
  const normal = gaussian(rng(12));
  const start = Date.UTC(2025, 0, 1);
  const day = 86_400_000;
  const x: number[] = [];
  const y: number[] = [];
  let level = 100;
  for (let i = 0; i < 365; i++) {
    level += normal() * 1.6 + 0.05;
    x.push(start + i * day);
    y.push(level);
  }
  const chart = createChart(el, {
    data: [
      {
        type: 'scatter',
        mode: 'lines',
        x,
        y,
        xaxis: 'x',
        name: 'Index',
        line: { width: 1.5, color: '#5b8def' },
      },
    ],
    layout: {
      title: { text: 'Monthly highs, marked with three.js stars' },
      xaxis: { type: 'date' },
      yaxis: { title: { text: 'Index' } },
      dragmode: 'pan',
      showlegend: false,
    },
    config: { scrollZoom: true },
  });

  // The high of each month: a date in ms (the date axis' linear value) and a value.
  const geometry = starGeometry(9);
  const amber = new MeshBasicMaterial({ color: '#f5b301' });
  const red = new MeshBasicMaterial({ color: '#e5484d' });
  const stars: Mesh[] = [];
  const handles: ChartObject[] = [];
  for (let m = 0; m < 12; m++) {
    let best = -1;
    for (let i = 0; i < x.length; i++) {
      if (new Date(x[i]!).getUTCMonth() !== m) continue;
      if (best < 0 || y[i]! > y[best]!) best = i;
    }
    const star = new Mesh(geometry, amber);
    star.position.set(x[best]!, y[best]!, 0);
    star.renderOrder = 10; // over the line
    handles.push(chart.addObject(star, { scale: 'pixels' }));
    stars.push(star);
  }

  let hovered: Mesh | undefined;
  const onMove = (event: PointerEvent): void => {
    const box = el.getBoundingClientRect();
    const hit = chart.objectsAt(event.clientX - box.left, event.clientY - box.top)[0];
    const star = stars.find((s) => s === hit?.object);
    if (star === hovered) return;
    if (hovered) hovered.material = amber;
    if (star) star.material = red;
    hovered = star;
    handles[0]!.invalidate(); // one frame redraws every object
  };
  el.addEventListener('pointermove', onMove);

  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => {
      el.removeEventListener('pointermove', onMove);
      chart.destroy();
      geometry.dispose();
      amber.dispose();
      red.dispose();
    },
  };
}
