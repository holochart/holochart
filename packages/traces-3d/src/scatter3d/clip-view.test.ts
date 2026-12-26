import {
  Camera,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  Vector4,
  type WebGLRenderer,
} from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ScatterClip, clippedFragment } from './clip-view.ts';

const fragment = 'precision highp float; void main() { if (true) return; }';
function compile(material: ShaderMaterial | MeshBasicMaterial) {
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: fragment };
  material.onBeforeCompile(shader as never, {} as WebGLRenderer);
  return shader as typeof shader & {
    uniforms: {
      uHcWorldFromWindow: { value: import('three').Matrix4 };
      uHcHalfExtent: { value: import('three').Vector3 };
    };
  };
}

describe('scatter3d fragment clipping', () => {
  it('wraps main so early returns cannot bypass clipping', () => {
    const wrapped = clippedFragment(fragment);
    expect(wrapped).toContain('void hcSceneUnclippedMain()');
    expect(wrapped).toContain('hcSceneUnclippedMain();');
    expect(wrapped).toContain('vec4(gl_FragCoord.xyz, 1.0)');
    expect(() => clippedFragment('missing main')).toThrow('fragment main');
    expect(clippedFragment(fragment, 2)).toContain('p[2] = 0.0;');
    expect(wrapped).not.toContain('p[2] = 0.0;');
  });

  for (const cropped of [false, true]) {
    it(`reconstructs world positions from ${cropped ? 'a cropped pick target' : 'the full GL viewport'}`, () => {
      const clip = new ScatterClip();
      const material = new ShaderMaterial();
      clip.material(material);
      const shader = compile(material);
      const camera = new PerspectiveCamera(55, 4 / 3, 0.1, 100);
      camera.position.set(1, 2, 3);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      if (cropped) camera.setViewOffset(800, 600, 250, 200, 200, 150);
      const viewport = cropped ? new Vector4(0, 0, 200, 150) : new Vector4(100, 50, 800, 600);
      const renderer = { getCurrentViewport: (v: Vector4) => v.copy(viewport) } as WebGLRenderer;
      material.onBeforeRender(
        renderer,
        new Scene(),
        camera,
        new Mesh().geometry,
        new Mesh(),
        null as never,
      );
      const point = new Vector4(0.2, -0.1, 0.05, 1);
      const projected = point
        .clone()
        .applyMatrix4(camera.matrixWorldInverse)
        .applyMatrix4(camera.projectionMatrix);
      projected.divideScalar(projected.w);
      const window = new Vector4(
        viewport.x + ((projected.x + 1) * viewport.z) / 2,
        viewport.y + ((projected.y + 1) * viewport.w) / 2,
        (projected.z + 1) / 2,
        1,
      );
      const world = window.applyMatrix4(shader.uniforms.uHcWorldFromWindow.value);
      world.divideScalar(world.w);
      for (const key of ['x', 'y', 'z'] as const) expect(world[key]).toBeCloseTo(point[key], 10);
      expect(material.uniformsNeedUpdate).toBe(true);
      clip.update([2, 4, 6]);
      expect(shader.uniforms.uHcHalfExtent.value.toArray()).toEqual([1, 2, 3]);
    });
  }

  it('binds tree material arrays and picks, preserves callbacks, once', () => {
    const clip = new ScatterClip();
    const material = new MeshBasicMaterial();
    const shader = new ShaderMaterial();
    const object = new Mesh(undefined, [material, shader]);
    const before = vi.fn();
    const compileBefore = vi.fn();
    material.onBeforeRender = before;
    material.onBeforeCompile = compileBefore;
    const create = () => ({ material: new ShaderMaterial(), prepare() {}, dispose() {} });
    const primitive = {
      object,
      pickCount: 1,
      pickKind: 'point' as const,
      createPickMaterial: create,
    };
    clip.primitive(primitive);
    clip.primitive(primitive);
    compile(material);
    expect(compileBefore).toHaveBeenCalledOnce();
    material.onBeforeRender(
      { getCurrentViewport: (v: Vector4) => v.set(0, 0, 10, 10) } as WebGLRenderer,
      new Scene(),
      new Camera(),
      object.geometry,
      object,
      null as never,
    );
    expect(before).toHaveBeenCalledOnce();
    expect(compile(primitive.createPickMaterial().material).fragmentShader).toContain(
      'hcSceneUnclippedMain',
    );
  });

  it("runs after the material's own compiler hook", () => {
    const material = new ShaderMaterial();
    const user = vi.fn();
    material.onBeforeCompile = user;
    const clip = new ScatterClip();
    clip.material(material);
    expect(compile(material).fragmentShader).toContain('hcSceneUnclippedMain');
    expect(user).toHaveBeenCalledOnce();
  });

  it('separates wall projection programs while clipping both axes along each wall', () => {
    const clip = new ScatterClip();
    for (const axis of [0, 1, 2]) {
      const material = new ShaderMaterial();
      clip.material(material, axis);
      expect(material.defines['HC_SCENE_CLIP']).toBe(axis);
      expect(compile(material).fragmentShader).toContain(`p[${axis}] = 0.0;`);
    }
  });
});
