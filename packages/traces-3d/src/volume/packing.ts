import type { IsoGrid } from '../isosurface/grid.ts';
const PACKED = new WeakMap<IsoGrid, { data: Uint8Array; domain: readonly [number, number] }>();
export function recordPackedVolume(grid: IsoGrid, data: Uint8Array): void {
  PACKED.set(grid, {
    data,
    domain: grid.valueMin <= grid.valueMax ? [grid.valueMin, grid.valueMax] : [0, 1],
  });
}
export function packedVolume(
  grid: IsoGrid,
  domain: readonly [number, number],
): Uint8Array | undefined {
  const hit = PACKED.get(grid);
  return hit && Object.is(hit.domain[0], domain[0]) && Object.is(hit.domain[1], domain[1])
    ? hit.data
    : undefined;
}
