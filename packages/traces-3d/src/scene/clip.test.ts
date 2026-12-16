import { createResourceManager, type PrimitiveContext } from '@mk7s/holochart-render';
import {
  ShaderMaterial,
  ShaderLib,
  Vector3,
  type BufferAttribute,
  type WebGLRenderer,
} from 'three';
import { describe, expect, it } from 'vitest';
import { ConeSetPrimitive } from '../cone/primitive.ts';
import { Bar3DPrimitive } from '../bar3d/primitive.ts';
import { applySceneClip, sceneClip, setSceneClipDefine } from './clip.ts';
import type { SceneLayout } from './layout.ts';

const context = (): PrimitiveContext => ({ resources: createResourceManager(), invalidate() {} });

describe('scene axis clipping', () => {
  it('normalizes reversed linear axis ranges without changing their values', () => {
    const layout = {
      axes: [{ range: [9, 2] }, { range: [-3, 4] }, { range: [1, -1] }],
    } as unknown as SceneLayout;
    expect(sceneClip(layout)).toEqual({ min: [2, -3, -1], max: [9, 4, 1] });
    expect(layout.axes[0].range).toEqual([9, 2]);
  });

  it('subtracts the RTC origin before the shader receives large data coordinates', () => {
    const uniforms = { uClipMin: { value: new Vector3() }, uClipMax: { value: new Vector3() } };
    applySceneClip({ min: [1e12, 7, -4], max: [1e12 + 1, 9, 2] }, [1e12 + 0.5, 8, -1], uniforms);
    expect(uniforms.uClipMin.value.toArray()).toEqual([-0.5, -1, -3]);
    expect(uniforms.uClipMax.value.toArray()).toEqual([0.5, 1, 3]);
    applySceneClip(null, [0, 0, 0], uniforms);
    applySceneClip(undefined, [0, 0, 0], uniforms);
    expect(uniforms.uClipMin.value.toArray()).toEqual([-0.5, -1, -3]);
  });

  it('recompiles only when clipping is enabled or disabled', () => {
    const material = new ShaderMaterial();
    setSceneClipDefine(material, false);
    expect(material.version).toBe(0);
    setSceneClipDefine(material, true);
    const version = material.version;
    setSceneClipDefine(material, true);
    expect(material.version).toBe(version);
    expect(material.defines).toMatchObject({ HC_CLIP: '' });
    setSceneClipDefine(material, false);
    expect(material.defines).not.toHaveProperty('HC_CLIP');
    setSceneClipDefine(material, false);
    expect(material.version).toBe(version + 1);
    material.dispose();
  });

  for (const family of ['cone', 'bar3d'] as const) {
    it(`${family} keeps visible/pick clipping in sync through range and RTC-origin updates`, async () => {
      const data = { x: [1e12, 1e12 + 1], y: [0, 0], z: [0, 0], count: 2 };
      const primitive =
        family === 'cone'
          ? new ConeSetPrimitive(context(), {
              ...data,
              u: [1, 1],
              v: [0, 0],
              w: [0, 0],
              values: [1, 1],
            })
          : new Bar3DPrimitive(context(), { ...data, dx: [0, 0], dy: [1, 1], dz: [1, 1] });
      await primitive.ready;
      const pick = primitive.createPickMaterial();
      const prepare = () => pick.prepare({ base: 10 } as Parameters<typeof pick.prepare>[0]);
      prepare();
      expect((pick.material as ShaderMaterial).defines).not.toHaveProperty('HC_CLIP');
      const attribute = primitive.object.geometry.getAttribute('aPos') as BufferAttribute;
      const version = attribute.version;
      primitive.update({ clip: { min: [1e12, -1, -1], max: [1e12 + 1, 1, 1] } });
      prepare();
      const visible = primitive.object.material as ShaderMaterial;
      const picked = pick.material as ShaderMaterial;
      expect(visible.defines).toHaveProperty('HC_CLIP');
      expect(picked.defines).toHaveProperty('HC_CLIP');
      expect(picked.uniforms['uClipMin']).toBe(visible.uniforms['uClipMin']);
      expect(picked.uniforms['uClipMin']!.value.x).toBe(-0.5);
      expect(attribute.version).toBe(version);
      primitive.update({ x: [1e12 + 2, 1e12 + 3] });
      expect(picked.uniforms['uClipMin']!.value.x).toBe(-2.5);
      expect(picked.uniforms['uClipMax']!.value.x).toBe(-1.5);
      primitive.update({ clip: null });
      prepare();
      expect((primitive.object.material as ShaderMaterial).defines).not.toHaveProperty('HC_CLIP');
      expect(picked.defines).not.toHaveProperty('HC_CLIP');
      pick.dispose();
      primitive.dispose();
    });
  }

  it('clips three.js bars at their instanced position, rather than the unit template position', async () => {
    const bars = new Bar3DPrimitive(context(), {
      x: [10],
      y: [0],
      z: [0],
      dx: [2],
      dy: [1],
      dz: [1],
      count: 1,
      clip: { min: [10, -1, -1], max: [11, 1, 1] },
      material: { type: 'standard' },
    });
    await bars.ready;
    const shader = {
      uniforms: {},
      vertexShader: ShaderLib.standard.vertexShader,
      fragmentShader: ShaderLib.standard.fragmentShader,
    };
    bars.material!.onBeforeCompile(
      shader as Parameters<NonNullable<typeof bars.material>['onBeforeCompile']>[0],
      {} as WebGLRenderer,
    );
    expect(shader.vertexShader).toContain('vHcLocal = transformed;');
    expect(shader.vertexShader).not.toContain('vHcLocal = position;');
    expect(shader.fragmentShader).toContain('lessThan(vHcLocal, uClipMin)');
    bars.dispose();
  });
});
