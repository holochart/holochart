import {
  Mesh,
  MeshDepthMaterial,
  MeshDistanceMaterial,
  MeshStandardMaterial,
  RGBADepthPacking,
  ShaderLib,
  Vector3,
  type Material,
  type WebGLRenderer,
} from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createResourceManager } from '../resources.ts';
import { MeshPrimitive } from './mesh.ts';
import { MeshShadows } from './mesh-shadows.ts';

const uniforms = () => ({
  uClipMin: { value: new Vector3(-1, -1, -1) },
  uClipMax: { value: new Vector3(1, 1, 1) },
});

function compile(material: Material, source: typeof ShaderLib.depth) {
  const shader = {
    uniforms: {},
    vertexShader: source.vertexShader,
    fragmentShader: source.fragmentShader,
  };
  material.onBeforeCompile(
    shader as Parameters<typeof material.onBeforeCompile>[0],
    {} as WebGLRenderer,
  );
  return shader;
}

describe('clipped mesh shadows', () => {
  it('uses RGBA directional depth and point-light distance shaders with shared clip uniforms', () => {
    const object = new Mesh();
    const clip = uniforms();
    const owner = new MeshShadows(object, clip);
    owner.sync(false);
    expect(object.customDepthMaterial).toBeUndefined();
    owner.sync(true);
    expect(object.customDepthMaterial).toBeInstanceOf(MeshDepthMaterial);
    expect(object.customDistanceMaterial).toBeInstanceOf(MeshDistanceMaterial);
    expect((object.customDepthMaterial as MeshDepthMaterial).depthPacking).toBe(RGBADepthPacking);
    // Three 0.180 registers MeshDistanceMaterial as distanceRGBA, renamed to distance later.
    const distance = ShaderLib['distance'] ?? ShaderLib['distanceRGBA']!;
    for (const [material, source] of [
      [object.customDepthMaterial!, ShaderLib.depth],
      [object.customDistanceMaterial!, distance],
    ] as const) {
      const shader = compile(material, source);
      expect(shader.uniforms).toMatchObject(clip);
      expect(shader.vertexShader).toContain('vHcLocal = position;');
      expect(shader.fragmentShader).toContain('lessThan(vHcLocal, uClipMin)');
      expect((material as Material & { defines: object }).defines).toHaveProperty('HC_CLIP');
    }
    owner.dispose();
  });

  it('reuses owned materials after bounds changes and temporary detach, then disposes once', () => {
    const object = new Mesh();
    const owner = new MeshShadows(object, uniforms());
    owner.sync(true);
    const depth = object.customDepthMaterial!;
    const distance = object.customDistanceMaterial!;
    const disposeDepth = vi.spyOn(depth, 'dispose');
    const disposeDistance = vi.spyOn(distance, 'dispose');
    owner.clip.uClipMin.value.set(0, 0, 0);
    owner.sync(true);
    expect(object.customDepthMaterial).toBe(depth);
    expect(object.customDistanceMaterial).toBe(distance);
    object.customDepthMaterial = undefined;
    object.customDistanceMaterial = undefined;
    owner.sync(true);
    expect(object.customDepthMaterial).toBe(depth);
    expect(object.customDistanceMaterial).toBe(distance);
    owner.sync(false);
    owner.dispose();
    expect(disposeDepth).toHaveBeenCalledTimes(1);
    expect(disposeDistance).toHaveBeenCalledTimes(1);
    expect(object.customDepthMaterial).toBeUndefined();
    expect(object.customDistanceMaterial).toBeUndefined();
  });

  it('preserves and never disposes caller-supplied or replacement shadow materials', () => {
    const object = new Mesh();
    const foreignDepth = new MeshDepthMaterial();
    const foreignDistance = new MeshDistanceMaterial();
    object.customDepthMaterial = foreignDepth;
    object.customDistanceMaterial = foreignDistance;
    const disposeDepth = vi.spyOn(foreignDepth, 'dispose');
    const disposeDistance = vi.spyOn(foreignDistance, 'dispose');
    const owner = new MeshShadows(object, uniforms());
    owner.sync(true);
    owner.dispose();
    expect(object.customDepthMaterial).toBe(foreignDepth);
    expect(object.customDistanceMaterial).toBe(foreignDistance);
    expect(disposeDepth).not.toHaveBeenCalled();
    expect(disposeDistance).not.toHaveBeenCalled();
    object.customDepthMaterial = object.customDistanceMaterial = undefined;
    owner.sync(true);
    object.customDepthMaterial = foreignDepth;
    object.customDistanceMaterial = foreignDistance;
    owner.dispose();
    expect(object.customDepthMaterial).toBe(foreignDepth);
    expect(object.customDistanceMaterial).toBe(foreignDistance);
    expect(disposeDepth).not.toHaveBeenCalled();
    expect(disposeDistance).not.toHaveBeenCalled();
    foreignDepth.dispose();
    foreignDistance.dispose();
  });

  it('mesh range/RTC updates and material changes share bounds with both shadow passes', () => {
    const primitive = new MeshPrimitive(
      { resources: createResourceManager(), invalidate() {} },
      {
        positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
        origin: [1e12, 0, 0],
        clip: { min: [1e12, -1, -1], max: [1e12 + 1, 1, 1] },
        castShadow: true,
      },
    );
    const depth = primitive.object.customDepthMaterial!;
    const distance = primitive.object.customDistanceMaterial!;
    const shader = compile(depth, ShaderLib.depth);
    primitive.update({
      clip: { min: [1e12 + 0.25, -1, -1], max: [1e12 + 0.75, 1, 1] },
      material: { type: 'standard' },
    });
    expect(primitive.material).toBeInstanceOf(MeshStandardMaterial);
    expect(primitive.object.customDepthMaterial).toBe(depth);
    expect(primitive.object.customDistanceMaterial).toBe(distance);
    expect((shader.uniforms as ReturnType<typeof uniforms>).uClipMin.value.x).toBe(0.25);
    expect((shader.uniforms as ReturnType<typeof uniforms>).uClipMax.value.x).toBe(0.75);
    primitive.update({ castShadow: false });
    expect(primitive.object.customDepthMaterial).toBeUndefined();
    primitive.update({ castShadow: true, clip: null });
    expect(primitive.object.customDepthMaterial).toBeUndefined();
    primitive.update({ clip: { min: [1e12, -1, -1], max: [1e12 + 1, 1, 1] } });
    const nextDepth = primitive.object.customDepthMaterial!;
    const dispose = vi.spyOn(nextDepth, 'dispose');
    primitive.dispose();
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(primitive.object.customDepthMaterial).toBeUndefined();
  });

  it('releases the other shadow pass and mesh resources when a disposal listener fails', () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const primitive = new MeshPrimitive(
      { resources: createResourceManager(), invalidate() {} },
      {
        positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
        clip: { min: [-1, -1, -1], max: [1, 1, 1] },
        castShadow: true,
      },
    );
    primitive.object.customDepthMaterial!.addEventListener('dispose', () => {
      throw new Error('listener failed');
    });
    const distance = vi.spyOn(primitive.object.customDistanceMaterial!, 'dispose');
    const geometry = vi.spyOn(primitive.object.geometry, 'dispose');
    const material = vi.spyOn(primitive.material, 'dispose');
    primitive.dispose();
    expect(distance).toHaveBeenCalledTimes(1);
    expect(geometry).toHaveBeenCalledTimes(1);
    expect(material).toHaveBeenCalledTimes(1);
    expect(primitive.object.customDepthMaterial).toBeUndefined();
    expect(primitive.object.customDistanceMaterial).toBeUndefined();
    expect(warning).toHaveBeenCalledOnce();
    warning.mockRestore();
  });
});
