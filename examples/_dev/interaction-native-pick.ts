import {
  BufferGeometry,
  Float32BufferAttribute,
  Line,
  LineBasicMaterial,
  LineLoop,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Vector3,
} from 'three';
import { createPicker, createRenderRoot } from '@mk7s/holochart-render';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

export const meta: ExampleMeta = {
  title: 'Interaction: native object picking',
  description: 'Points and native line topologies share geometry with cropped GPU pick proxies.',
  tags: ['dev', 'interaction', '3d', 'no-visual-test'],
  size: { width: 500, height: 500 },
};

export function run(el: HTMLElement): ExampleHandle {
  const root = createRenderRoot(el, { background: [1, 1, 1, 1] });
  const viewport = root.addViewport({
    kind: '3d',
    rect: { x: 0, y: 0, width: 500, height: 500 },
    fov: 45,
  });
  viewport.camera.position.set(0, 0, 3);
  viewport.camera.lookAt(0, 0, 0);
  viewport.camera.updateMatrixWorld();
  const picker = createPicker(root);
  const geometry = new BufferGeometry().setAttribute(
    'position',
    new Float32BufferAttribute([-0.6, 0, 0, 0.6, 0, 0, 0.6, 0.6, 0], 3),
  );
  const points = new Points(
    geometry,
    new PointsMaterial({ size: 30, sizeAttenuation: false, color: 0xd62728 }),
  );
  const single = new BufferGeometry().setAttribute(
    'position',
    new Float32BufferAttribute([-0.6, 0, 0], 3),
  );
  const lines = [
    new Line(geometry, new LineBasicMaterial({ color: 0xd62728 })),
    new LineSegments(geometry, new LineBasicMaterial({ color: 0xd62728 })),
    new LineLoop(geometry, new LineBasicMaterial({ color: 0xd62728 })),
  ];
  const occluder = new Mesh(
    new PlaneGeometry(0.5, 0.5),
    new MeshBasicMaterial({ color: 0x222222 }),
  );
  occluder.position.set(-0.6, 0, 0.2);
  viewport.scene.add(points, ...lines, occluder);
  picker.add(viewport, points, { traceIndex: 1 });
  lines.forEach((line, index) =>
    picker.add(viewport, line, { traceIndex: index + 2, element: 'vertex' }),
  );
  picker.add(viewport, occluder, { occludeOnly: true });
  const settle = async () => {
    root.invalidate();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  };
  const hook = {
    async indexedPoint() {
      geometry.setIndex([1]);
      points.geometry = geometry;
      await settle();
    },
    async objectLine() {
      geometry.setIndex(null);
      picker.add(viewport, lines[0]!, { traceIndex: 2, element: 'object' });
      await settle();
    },
    async singlePoint() {
      points.geometry = single;
      await settle();
    },
    async camera(orthographic: boolean, dpr: number) {
      viewport.setProjection(orthographic ? 'orthographic' : 'perspective');
      viewport.camera.position.set(0, 0, 3);
      viewport.camera.lookAt(0, 0, 0);
      viewport.camera.updateMatrixWorld();
      root.setPixelRatio(dpr);
      await settle();
    },
    async mode(mode: number, attenuated = false, cover = false) {
      points.visible = mode === 0;
      lines.forEach((line, index) => (line.visible = mode === index + 1));
      occluder.visible = cover;
      points.material.sizeAttenuation = attenuated;
      points.material.needsUpdate = true;
      points.material.size = attenuated ? 0.18 : 30;
      await settle();
    },
    project(x: number, y: number, z = 0) {
      const p = new Vector3(x, y, z).project(viewport.camera);
      const rect = root.canvas.getBoundingClientRect();
      return { x: rect.left + (p.x + 1) * 250, y: rect.top + (1 - p.y) * 250 };
    },
    async pick(x: number, y: number) {
      const rect = root.canvas.getBoundingClientRect();
      return (await picker.pick(x - rect.left, y - rect.top, { radius: 0 })).map((h) => ({
        traceIndex: h.traceIndex,
        pointIndex: h.pointIndex,
        kind: h.kind,
      }));
    },
  };
  Object.assign(window, { __nativePick: hook });
  return {
    ready: hook.mode(0),
    dispose() {
      picker.dispose();
      geometry.dispose();
      single.dispose();
      points.material.dispose();
      lines.forEach((l) => l.material.dispose());
      occluder.geometry.dispose();
      occluder.material.dispose();
      root.destroy();
      delete (window as unknown as { __nativePick?: unknown }).__nativePick;
    },
  };
}
