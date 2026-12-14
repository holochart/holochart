import type { LegendScene } from './legend.ts';

export function inBox(b: LegendScene['box'], x: number, y: number): boolean {
  return (
    b !== undefined && x >= b.left && x <= b.left + b.width && y >= b.top && y <= b.top + b.height
  );
}

/**
 * The item (or clickable group title) under a container point: only inside the legend box, and
 * with the content scrolled up by `offset` px (hit regions are unscrolled).
 */
export function legendHitAt(
  scene: Pick<LegendScene, 'box' | 'hits'>,
  x: number,
  y: number,
  offset = 0,
): LegendScene['hits'][number] | undefined {
  if (!inBox(scene.box, x, y)) return undefined;
  const cy = y + offset;
  return scene.hits.find(
    (h) => x >= h.left && x <= h.left + h.width && cy >= h.top && cy <= h.top + h.height,
  );
}
