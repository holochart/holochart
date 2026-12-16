import { BufferAttribute, BufferGeometry } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { releaseReplacedTextBuffers } from './text-buffers.ts';

describe('text GPU buffer ownership (C8 / L2)', () => {
  it('exposes the uploaded attribute to cleanup before replacing it', () => {
    const geometry = new BufferGeometry();
    const old = new BufferAttribute(new Float32Array(3), 1);
    const next = new BufferAttribute(new Float32Array(6), 1);
    geometry.setAttribute('glyphs', old);
    releaseReplacedTextBuffers(geometry);
    // WebGLGeometries frees the attributes it can find when disposal is dispatched.
    const released: unknown[] = [];
    geometry.addEventListener('dispose', () => released.push(geometry.getAttribute('glyphs')));
    expect(geometry.setAttribute('glyphs', next)).toBe(geometry);
    expect(released).toEqual([old]);
    expect(geometry.getAttribute('glyphs')).toBe(next);
    geometry.dispose();
    expect(released).toEqual([old, next]);
  });

  it('keeps initial allocations and in-place updates alive', () => {
    const geometry = new BufferGeometry();
    releaseReplacedTextBuffers(geometry);
    const dispose = vi.spyOn(geometry, 'dispose');
    const attribute = new BufferAttribute(new Float32Array(3), 1);
    geometry.setAttribute('glyphs', attribute);
    attribute.array.set([1, 2, 3]);
    attribute.needsUpdate = true;
    geometry.setAttribute('glyphs', attribute);
    expect(dispose).not.toHaveBeenCalled();
    expect(geometry.getAttribute('glyphs')).toBe(attribute);
  });

  it('frees uploaded glyphs when an empty batch removes its attributes', () => {
    const geometry = new BufferGeometry();
    const old = new BufferAttribute(new Float32Array(3), 1);
    geometry.setAttribute('glyphs', old);
    releaseReplacedTextBuffers(geometry);
    const released: unknown[] = [];
    geometry.addEventListener('dispose', () => released.push(geometry.getAttribute('glyphs')));
    geometry.deleteAttribute('glyphs');
    expect(released).toEqual([old]);
    expect(geometry.getAttribute('glyphs')).toBeUndefined();
    geometry.deleteAttribute('missing');
    expect(released).toEqual([old]);
  });

  it('isolates cleanup to the geometry whose attributes change', () => {
    const first = new BufferGeometry();
    const second = new BufferGeometry();
    releaseReplacedTextBuffers(first);
    releaseReplacedTextBuffers(second);
    first.setAttribute('glyphs', new BufferAttribute(new Float32Array(2), 1));
    second.setAttribute('glyphs', new BufferAttribute(new Float32Array(2), 1));
    const disposed = vi.spyOn(second, 'dispose');
    first.setAttribute('glyphs', new BufferAttribute(new Float32Array(4), 1));
    expect(disposed).not.toHaveBeenCalled();
  });
});
