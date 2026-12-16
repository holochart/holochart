import { OrthographicCamera, type BufferAttribute, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { DensityPages } from './density-pages.ts';

function camera(left: number, right: number) {
  const view = new OrthographicCamera(left, right, 1, -1, 0.1, 10);
  view.position.z = 1;
  view.updateMatrixWorld();
  return view;
}

describe('density map pages', () => {
  it('culls offscreen blocks and packs weighted samples and their radii together', () => {
    const pages = new DensityPages(3);
    const sites = {
      x: Float64Array.of(NaN, 0.25, 0.5, 0.6, 0.75, 0.8),
      y: Float64Array.of(NaN, 0.125, 0.25, 0.2, 0.75, 0.75),
      weight: Float64Array.of(1, 0.5, 2, 0, 1, 2),
    };
    const view = camera(0, 0.55);
    const radii = [70, 120, 0.5, 10, 20, 5];
    pages.update(sites, radii);
    const result: { geometry: BufferGeometry; x: number; y: number }[] = [];
    const record = (geometry: BufferGeometry, x: number, y: number) =>
      result.push({ geometry, x, y });
    pages.draw(view, 1, 1, record);
    expect(result).toHaveLength(1);
    const { geometry, x, y } = result[0]!;
    expect([x, y]).toEqual([0.25, 0.125]);
    expect(geometry.drawRange.count).toBe(2);
    const positions = geometry.getAttribute('position') as BufferAttribute;
    expect([...positions.array.slice(0, 6)]).toEqual([0, 0, 0.5, 0.25, 0.125, 2]);
    expect([...geometry.getAttribute('pointRadius').array.slice(0, 2)]).toEqual([100, 1]);
    const version = positions.version;
    pages.draw(view, 1, 1, record);
    expect(result[1]?.geometry).toBe(geometry);
    expect(positions.version).toBe(version);

    pages.update(sites, [70, 30, 3, 10, 20, 5]);
    pages.draw(view, 1, 1, record);
    expect([...result[2]!.geometry.getAttribute('pointRadius').array.slice(0, 2)]).toEqual([30, 3]);

    result.length = 0;
    pages.draw(camera(0.7, 0.9), 1, 1, record);
    expect(result).toHaveLength(1);
    expect(result[0]?.x).toBe(0.75);
    expect(result[0]?.geometry.drawRange.count).toBe(2);
    pages.dispose();
  });

  it('reuses four slots even when every block is visible and disposes all four', () => {
    const pages = new DensityPages(1);
    const sites = {
      x: Float64Array.of(0, 1, 2, 3, 4, 5),
      y: new Float64Array(6),
      weight: Float64Array.of(1, 2, 3, 4, 5, 6),
    };
    pages.update(sites, [1, 1, 1, 1, 1, 1]);
    const seen = new Set<BufferGeometry>();
    const draws: number[][] = [];
    pages.draw(camera(-1, 6), 1, 1, (geometry, x) => {
      seen.add(geometry);
      draws.push([x, geometry.getAttribute('position').getZ(0)]);
    });
    expect(draws).toEqual([
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
    ]);
    expect(seen.size).toBe(4);
    let disposed = 0;
    for (const geometry of seen) geometry.addEventListener('dispose', () => disposed++);
    pages.dispose();
    expect(disposed).toBe(4);
  });

  it('streams unit-weight markers without a per-sample weight array', () => {
    const pages = new DensityPages(2);
    pages.update({ x: Float64Array.of(0, NaN, 4), y: new Float64Array(3), weight: undefined }, 4);
    const draws: number[][] = [];
    pages.draw(camera(-1, 6), 1, 1, (geometry, x) => {
      draws.push([x, geometry.drawRange.count, geometry.getAttribute('position').getZ(0)]);
    });
    expect(draws).toEqual([
      [0, 1, 1],
      [4, 1, 1],
    ]);
    pages.dispose();
  });
});
