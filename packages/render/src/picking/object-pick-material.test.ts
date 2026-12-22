import {
  BufferGeometry,
  Float32BufferAttribute,
  Line,
  LineBasicMaterial,
  LineLoop,
  LineSegments,
  Points,
  PointsMaterial,
} from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ObjectPickMaterial, objectPickElement, objectPickProxy } from './object-pick-material.ts';

const geometry = () =>
  new BufferGeometry().setAttribute(
    'position',
    new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0], 3),
  );
const state = { base: 42, windowWidth: 3, windowHeight: 3, pixelRatio: 2 };

describe('native object pick materials', () => {
  it('preserves topology and shares geometry for points and each line mode', () => {
    for (const source of [
      new Points(geometry()),
      new Line(geometry()),
      new LineLoop(geometry()),
      new LineSegments(geometry()),
    ]) {
      const Class = source.constructor;
      const pick = new ObjectPickMaterial(source, null, () => 600);
      const proxy = objectPickProxy(source, pick.material);
      expect(proxy.constructor).toBe(Class);
      expect(proxy.geometry).toBe(source.geometry);
      expect(proxy.material).toBe(pick.material);
      expect(objectPickElement(source, 'triangle')).toBe('vertex');
      expect(objectPickElement(source, 'instance')).toBe('object');
      expect(objectPickElement(source, null)).toBe(Class === Points ? 'vertex' : 'object');
      pick.dispose();
    }
  });
  it('uses full renderer height for attenuated points and updates native size and depth state', () => {
    const material = new PointsMaterial({
      size: 12,
      sizeAttenuation: true,
      transparent: true,
      depthWrite: false,
    });
    const source = new Points(geometry(), material);
    const pick = new ObjectPickMaterial(source, null, () => 600);
    pick.prepare(state);
    expect(pick.material.uniforms.uPointSize!.value).toBe(24);
    expect(pick.material.uniforms.uPointScale!.value).toBe(300);
    expect(pick.material.uniforms.uAttenuate!.value).toBe(true);
    expect(pick.material.uniforms.uPickBase!.value).toBe(42);
    // The window in device px: 3 CSS px at a pixel ratio of 2.
    expect(pick.material.uniforms.uPickWindow!.value).toBe(6);
    expect(pick.material.transparent).toBe(true);
    expect(pick.material.depthWrite).toBe(false);
    material.size = 4;
    material.sizeAttenuation = false;
    material.visible = false;
    pick.prepare(state);
    expect(pick.material.uniforms.uPointSize!.value).toBe(8);
    expect(pick.material.uniforms.uAttenuate!.value).toBe(false);
    expect(pick.material.visible).toBe(false);
    const disposed = vi.fn();
    pick.material.addEventListener('dispose', disposed);
    pick.dispose();
    expect(disposed).toHaveBeenCalledOnce();
  });
  it('mirrors line width and supports depth-only occluders and empty material arrays', () => {
    const source = new Line(geometry(), new LineBasicMaterial({ linewidth: 3, depthTest: false }));
    const pick = new ObjectPickMaterial(source, 'object', () => 600, true);
    pick.prepare(state);
    expect(pick.material.linewidth).toBe(6);
    expect(pick.material.depthTest).toBe(false);
    expect(pick.material.colorWrite).toBe(true);
    expect(pick.material.defines).toHaveProperty('PICK_OCCLUDER');
    (source as Line<BufferGeometry, LineBasicMaterial | LineBasicMaterial[]>).material = [];
    expect(() => pick.prepare(state)).not.toThrow();
    pick.dispose();
  });
});
