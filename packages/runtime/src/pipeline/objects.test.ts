// @vitest-environment jsdom
/**
 * `chart.addObject` (backlogv3 V3-D2). The container is 640×400 with margins l 40, r 20, t 30,
 * b 50: the 'xy' plot area is x 40–620, y 30–350 (580 × 320 px). The axes are fixed at x 0–10
 * and y 0–100, so one x unit is 58 px and one y unit 3.2 px, from the plot area's bottom-left.
 */
import type { FigureInput } from '@mk7s/holochart-core';
import {
  BufferGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  Vector3,
} from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createChart, type Chart } from '../chart.ts';
import { setup, type TestSetup } from '../__testing__/fakes.ts';
import { loadObjects, type AddObjectOptions } from './objects.ts';

const MARGIN = { l: 40, r: 20, t: 30, b: 50 };
let t: TestSetup;
const charts: Chart[] = [];

beforeEach(() => {
  t = setup({ width: 640, height: 400 });
});
afterEach(() => {
  for (const c of charts.splice(0)) c.destroy();
  t.container.remove();
});

async function chart(layout: Record<string, unknown> = {}): Promise<Chart> {
  const c = createChart(
    t.container,
    {
      data: [{ type: 'dots', x: [0, 10], y: [0, 100] }],
      layout: {
        margin: MARGIN,
        xaxis: { range: [0, 10], autorange: false },
        yaxis: { range: [0, 100], autorange: false },
        ...layout,
      },
    } as FigureInput,
    t.options,
  );
  charts.push(c);
  await c.ready;
  await loadObjects(); // the placement chunk, which the first addObject loads otherwise
  return c;
}

/** World position of `local` in `object`, after a frame. */
function world(c: Chart, object: Object3D, local = new Vector3()): number[] {
  c.three.root.renderNow();
  object.updateWorldMatrix(true, false);
  const p = local.clone().applyMatrix4(object.matrixWorld);
  return [p.x, p.y].map((v) => Math.round(v * 1000) / 1000);
}

describe('chart.addObject (V3-D2)', () => {
  it("anchors an object in data units on 'xy', and follows a relayout", async () => {
    const c = await chart();
    const object = new Object3D();
    object.position.set(5, 50, 0);
    const handle = c.addObject(object);
    expect(handle.subplot).toBe('xy');
    expect(object.parent?.parent).toBe(c.three.subplot('xy')!.scene);
    // Data units: one unit to the right is 58 px.
    expect(world(c, object)).toEqual([290, 160]);
    expect(world(c, object, new Vector3(1, 0, 0))).toEqual([348, 160]);

    await c.relayout({ 'xaxis.range': [0, 20] });
    expect(world(c, object)).toEqual([145, 160]);
  });

  it("keeps an object's own size in px with scale: 'pixels'", async () => {
    const c = await chart();
    const object = new Object3D();
    object.position.set(5, 50, 0);
    c.addObject(object, { scale: 'pixels' });
    expect(world(c, object)).toEqual([290, 160]);
    // Ten local units are ten px, whatever the zoom.
    expect(world(c, object, new Vector3(10, 0, 0))).toEqual([300, 160]);
    await c.relayout({ 'xaxis.range': [0, 20] });
    expect(world(c, object, new Vector3(10, 0, 0))).toEqual([155, 160]);
    // Moving the object moves it in data.
    object.position.x = 10;
    expect(world(c, object)).toEqual([290, 160]);
  });

  it("puts 'paper' objects on the overlay, in px from the chart's bottom-left", async () => {
    const c = await chart();
    const object = new Object3D();
    object.position.set(12, 34, 0);
    c.addObject(object, { subplot: 'paper' });
    expect(object.parent?.parent).toBe(c.three.scene);
    expect(world(c, object)).toEqual([12, 34]);
  });

  it('waits for a subplot the chart does not have yet', async () => {
    const c = await chart();
    const object = new Object3D();
    c.addObject(object, { subplot: 'x2y2' });
    c.three.root.renderNow();
    expect(object.parent?.parent ?? null).toBeNull();
  });

  it('remove() and destroy() never dispose the caller’s geometry or material', async () => {
    const c = await chart();
    const geometry = new BufferGeometry();
    const material = new MeshBasicMaterial();
    const disposed = vi.fn();
    geometry.addEventListener('dispose', disposed);
    material.addEventListener('dispose', disposed);
    const kept = new Mesh(geometry, material);
    const removed = new Mesh(geometry, material);
    c.addObject(kept);
    const handle = c.addObject(removed);
    handle.remove();
    expect(removed.parent).toBeNull();
    c.destroy();
    expect(disposed).not.toHaveBeenCalled();
    expect(() => c.addObject(new Group())).toThrow();
  });

  it('rejects an invalid scale before parenting the caller’s object', async () => {
    const c = await chart();
    const object = new Object3D();
    const parent = new Group();
    parent.add(object);
    const options = { scale: 'screen' } as unknown as AddObjectOptions;
    expect(() => c.addObject(object, options)).toThrow(/scale must be 'data' or 'pixels'/);
    expect(object.parent).toBe(parent);
    expect(c.objectsAt(330, 190)).toEqual([]);
  });

  it('does not detach a reused object when its already-removed handle is called again', async () => {
    const c = await chart();
    const object = new Object3D();
    const old = c.addObject(object);
    old.remove();
    const current = c.addObject(object, { subplot: 'paper' });
    old.remove();
    expect(object.parent?.parent).toBe(c.three.scene);
    current.remove();
    expect(object.parent).toBeNull();
  });

  it('rejects an unknown scale, and a second remove() does nothing', async () => {
    const c = await chart();
    expect(() => c.addObject(new Group(), { scale: 'world' as 'data' })).toThrow(
      "addObject: scale must be 'data' or 'pixels' (got world)",
    );
    const object = new Group();
    const handle = c.addObject(object);
    const other = c.addObject(new Group());
    handle.remove();
    handle.remove();
    expect(object.parent).toBeNull();
    // The second call did not take another object with it.
    expect(other.object.parent?.parent).toBe(c.three.subplot('xy')!.scene);
  });

  it('objectsAt returns the objects under a point, with the data coordinates', async () => {
    const c = await chart();
    // A 2 × 20 data-unit square centred on (5, 50).
    const square = new Mesh(new PlaneGeometry(2, 20), new MeshBasicMaterial());
    square.position.set(5, 50, 0);
    c.addObject(square);
    // (5, 50) is at container x 40 + 290, y 30 + (320 − 160).
    const hits = c.objectsAt(330, 190);
    expect(hits).toHaveLength(1);
    expect(hits[0]!.object).toBe(square);
    expect(hits[0]!.data[0]).toBeCloseTo(5, 6);
    expect(hits[0]!.data[1]).toBeCloseTo(50, 6);
    // Outside the square, and outside the plot area.
    expect(c.objectsAt(400, 190)).toEqual([]);
    expect(c.objectsAt(10, 10)).toEqual([]);
  });
});
