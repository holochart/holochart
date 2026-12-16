// @vitest-environment jsdom
import { Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import { expect, it } from 'vitest';
import { setup } from '../__testing__/fakes.ts';
import { createChart } from '../chart.ts';
import { loadObjects } from './objects.ts';

it('picks the first object only after the lazy placement chunk has loaded and drawn it', async () => {
  const { container, options } = setup({ width: 640, height: 400 });
  const chart = createChart(
    container,
    {
      data: [{ type: 'dots', x: [0, 10], y: [0, 100] }],
      layout: {
        margin: { l: 40, r: 20, t: 30, b: 50 },
        xaxis: { range: [0, 10], autorange: false },
        yaxis: { range: [0, 100], autorange: false },
      },
    },
    options,
  );
  const object = new Mesh(new PlaneGeometry(2, 20), new MeshBasicMaterial());
  object.position.set(5, 50, 0);
  try {
    await chart.ready;
    chart.addObject(object);
    expect(chart.objectsAt(330, 190)).toEqual([]);
    const placement = loadObjects();
    expect(loadObjects()).toBe(placement);
    await placement;
    chart.three.root.renderNow();
    expect(chart.objectsAt(330, 190)).toMatchObject([{ object }]);
  } finally {
    chart.destroy();
    object.geometry.dispose();
    object.material.dispose();
    container.remove();
  }
});
