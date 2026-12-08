// @vitest-environment jsdom
import type { DataTransform, Viewport } from '@mk7s/holochart-render';
import { Group, Mesh, MeshBasicMaterial, OrthographicCamera, PlaneGeometry } from 'three';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { pipeline } from '../__testing__/pipeline.ts';
import { pickObjects, placeObject } from './objects-place.ts';
import type { Anchored } from './objects.ts';

const geometry = new PlaneGeometry(1, 1);
const material = new MeshBasicMaterial();

function entry(subplot: string, z = 0): Anchored {
  const object = new Mesh(geometry, material);
  object.position.set(5, -2, z);
  const anchor = new Group();
  anchor.matrixAutoUpdate = false;
  anchor.add(object);
  const options = { subplot, scale: 'data' as const };
  return { ...options, options, object, anchor, invalidate() {}, remove() {} };
}

function viewport(dataTransform?: DataTransform): Viewport {
  const camera = new OrthographicCamera(-50, 50, 50, -50, 0.1, 100);
  camera.position.z = 30;
  return {
    kind: '3d',
    camera,
    scene: new Group(),
    rect: { x: 0, y: 0, width: 100, height: 100 },
    dataTransform,
  } as unknown as Viewport;
}

afterEach(() => document.body.replaceChildren());
afterAll(() => {
  geometry.dispose();
  material.dispose();
});

describe('object placement and picking in a 3D viewport', () => {
  it.each([
    { name: 'explicit depth scale and offset', depth: { scaleZ: 2, offsetZ: 4 } },
    { name: 'default depth scale and offset', depth: {} },
  ])('sorts by hit distance and inverts $name', ({ depth }) => {
    const { state } = pipeline();
    const scene = viewport({ scaleX: 2, scaleY: 3, offsetX: 0, offsetY: 0, ...depth });
    state.keyed.set('scene', { viewport: scene, used: true });
    const far = entry('scene', 1);
    const near = entry('scene', 4);
    // Sample off the diagonal shared by the planes' two triangles.
    const hits = pickObjects(state, [far, near], 60.5, 56);
    expect(hits.map((hit) => hit.object)).toEqual([near.object, far.object]);
    expect(hits[0]?.data).toEqual([expect.closeTo(5.25), expect.closeTo(-2), expect.closeTo(4)]);
    expect(hits[1]?.data).toEqual([expect.closeTo(5.25), expect.closeTo(-2), expect.closeTo(1)]);
    expect(near.anchor.parent).toBe(scene.scene);
  });

  it('detaches objects whose scene has a viewport but no data transform yet', () => {
    const { state } = pipeline();
    const scene = viewport();
    state.keyed.set('scene', { viewport: scene, used: true });
    const pending = entry('scene');
    scene.scene.add(pending.anchor);
    expect(pickObjects(state, [pending], 60, 56)).toEqual([]);
    expect(pending.anchor.parent).toBeNull();
  });

  it('detaches paper objects when the overlay or render root is missing', () => {
    const { state } = pipeline();
    const mounted = new Group();
    const paper = entry('paper');
    mounted.add(paper.anchor);
    placeObject(state, paper);
    expect(paper.anchor.parent).toBeNull();
    mounted.add(paper.anchor);
    state.root = undefined;
    expect(pickObjects(state, [paper], 10, 10)).toEqual([]);
    expect(paper.anchor.parent).toBeNull();
  });
});
