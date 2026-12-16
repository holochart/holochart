import {
  createLazyMeshPrimitive,
  createRenderRoot,
  type MeshMaterialType,
} from '@mk7s/holochart-render';
import { AmbientLight, DirectionalLight, PointLight } from 'three';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

export const meta: ExampleMeta = {
  title: 'Interaction: clipped mesh shadows',
  description:
    'Compare clipped casters with pre-trimmed geometry under directional and point lights.',
  tags: ['dev', '3d', 'interaction', 'no-visual-test'],
  size: { width: 500, height: 500 },
};

const rectangle = (lo: number, hi: number, y: number, z: number) =>
  Float32Array.from([lo, -y, z, hi, -y, z, hi, y, z, lo, y, z]);
const indices = new Uint32Array([0, 1, 2, 0, 2, 3]);

export function run(el: HTMLElement): ExampleHandle {
  const root = createRenderRoot(el, { background: [1, 1, 1, 1] });
  const viewport = root.addViewport({
    kind: '3d',
    fit: true,
    projection: 'orthographic',
    orthoHalfHeight: 1.5,
  });
  viewport.camera.position.set(0, -2, 4);
  viewport.camera.up.set(0, 0, 1);
  viewport.camera.lookAt(0, 0, 0);
  viewport.camera.updateMatrixWorld();
  root.three.renderer.shadowMap.enabled = true;
  viewport.scene.add(new AmbientLight(0xffffff, 0.3));
  const directional = new DirectionalLight(0xffffff, 1.5);
  directional.position.set(-2, 0, 4);
  directional.castShadow = true;
  directional.shadow.mapSize.set(512, 512);
  Object.assign(directional.shadow.camera, {
    left: -2,
    right: 2,
    top: 2,
    bottom: -2,
    near: 0.1,
    far: 10,
  });
  const point = new PointLight(0xffffff, 40);
  point.position.set(-2, 0, 4);
  point.castShadow = true;
  point.shadow.mapSize.set(256, 256);
  point.shadow.camera.near = 0.1;
  point.shadow.camera.far = 10;
  viewport.scene.add(directional, directional.target, point);
  const ground = createLazyMeshPrimitive(root.context, {
    positions: rectangle(-1.4, 1.4, 1.4, 0),
    indices,
    material: { type: 'standard', roughness: 1 },
    color: [1, 1, 1, 1],
    receiveShadow: true,
  });
  const caster = createLazyMeshPrimitive(root.context, {
    positions: rectangle(-1, 1, 0.35, 0.6),
    indices,
    material: { type: 'flat' },
    color: [1, 0.2, 0.2, 1],
    castShadow: true,
  });
  viewport.add(ground);
  viewport.add(caster);
  const ready = Promise.all([ground.ready, caster.ready]).then(() => root.renderNow());
  const hook = {
    async mode(
      light: 'directional' | 'point',
      mode: 'full' | 'clipped' | 'unclipped-shadow' | 'reference',
      origin = 0,
      material: MeshMaterialType = 'flat',
    ) {
      await ready;
      directional.visible = light === 'directional';
      point.visible = light === 'point';
      const lo = origin - 0.2;
      const hi = origin + 0.2;
      caster.update({
        positions: rectangle(
          mode === 'reference' ? lo - origin : -1,
          mode === 'reference' ? hi - origin : 1,
          0.35,
          0.6,
        ),
        origin: [origin, 0, 0],
        clip:
          mode === 'clipped' || mode === 'unclipped-shadow'
            ? { min: [lo, -1, -1], max: [hi, 1, 1] }
            : null,
        material: { type: material },
      });
      caster.setTransform({ scaleX: 1, scaleY: 1, offsetX: -origin, offsetY: 0 });
      if (mode === 'unclipped-shadow') {
        // Reproduce the old defect: the visible pass clips, while Three uses its default shadow shaders.
        caster.object.customDepthMaterial = caster.object.customDistanceMaterial = undefined;
      }
      root.renderNow();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      root.renderNow();
      return {
        shadow: Boolean(light === 'directional' ? directional.shadow.map : point.shadow.map),
        depth: Boolean(caster.object.customDepthMaterial),
        distance: Boolean(caster.object.customDistanceMaterial),
      };
    },
  };
  Object.assign(window, { __shadowClip: hook });
  return {
    renderer: root.three.renderer,
    ready,
    dispose() {
      directional.shadow.dispose();
      point.shadow.dispose();
      root.destroy();
      delete (window as unknown as { __shadowClip?: unknown }).__shadowClip;
    },
  };
}
