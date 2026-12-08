import { getColorscale, toRGBA } from '@mk7s/holochart-core';
import { buildColorscaleLUT, type Colorscale } from '@mk7s/holochart-render';

export function palette(name: unknown, reverse = false) {
  const input = Array.isArray(name)
    ? name
    : (getColorscale(typeof name === 'string' ? name : 'Viridis') ?? [
        [0, '#440154'],
        [1, '#fde725'],
      ]);
  const scale: Colorscale = input.flatMap((row) => {
    if (!Array.isArray(row) || typeof row[0] !== 'number' || typeof row[1] !== 'string') return [];
    const color = toRGBA(row[1]);
    return color ? [[reverse ? 1 - row[0] : row[0], color] as const] : [];
  });
  return buildColorscaleLUT(scale.length ? scale : [[0, [0.12, 0.36, 0.72, 1]]]);
}
