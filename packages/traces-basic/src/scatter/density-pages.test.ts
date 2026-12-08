import { OrthographicCamera, Vector3, type BufferGeometry } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { DensityPages } from './density-pages.ts';

const xy = Float32Array.of(-3, 0, -2, 0, 0, 0, 0.5, 0, 3, 0);
const unit = new Vector3(1, 1, 1);
const zero = new Vector3();

function draw(pages: DensityPages, x0: number, x1: number, scale = unit) {
  const camera = new OrthographicCamera(x0, x1, 1, -1, -1, 1);
  camera.updateMatrixWorld();
  const draws: { data: number[]; geometry: BufferGeometry; version: number }[] = [];
  pages.draw(camera, scale, zero, 1, 1, (geometry) => {
    expect(geometry.boundingSphere?.center.toArray()).toEqual([0, 0, 0]);
    const attribute = geometry.getAttribute('position');
    draws.push({
      data: Array.from(attribute.array.slice(0, geometry.drawRange.count * 2)),
      geometry,
      version: 'version' in attribute ? attribute.version : 0,
    });
  });
  return draws;
}

describe('density position pages', () => {
  it('never has to upload disjoint pages and reuses still-visible pages without uploading', () => {
    const pages = new DensityPages(xy, 2, 2);
    const [a] = draw(pages, -1, 1);
    expect(a?.data).toEqual([0, 0, 0.5, 0]);
    const [b, c] = draw(pages, -1, 4);
    expect(b).toEqual(a);
    expect(c?.data).toEqual([3, 0]); // The partial last page stops before unused slot entries.
    expect(draw(pages, 1, 4, new Vector3(-1, 1, 1)).map((d) => d.data)).toEqual([[-3, 0, -2, 0]]);
    pages.dispose();
  });

  it('draws all visible points while reusing its fixed number of buffers', () => {
    const pages = new DensityPages(xy, 2, 2);
    const drawn = draw(pages, -4, 4);
    expect(drawn.flatMap((d) => d.data)).toEqual(Array.from(xy));
    const geometries = new Set(drawn.map((d) => d.geometry));
    expect(geometries.size).toBe(2);
    const disposed = vi.fn();
    for (const geometry of geometries) geometry.addEventListener('dispose', disposed);
    pages.dispose();
    expect(disposed).toHaveBeenCalledTimes(2);
  });
});
