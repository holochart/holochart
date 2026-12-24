import type { RGBA } from '@mk7s/holochart-render';

// The same CSS pixels as the settled figure. Fractional positions matter for text and MSAA edges.
export const n = (value: number): string => String(Number(value.toFixed(4)));
export const unit = (value: number): number => Math.max(0, Math.min(1, value));

export function rgb(color: Readonly<ArrayLike<number>>): string {
  const values = [color[0]!, color[1]!, color[2]!].map((value) => Math.round(unit(value) * 255));
  return `rgb(${values.join(',')})`;
}

export function paint(key: string, c: Readonly<ArrayLike<number>>, opacity = 1): string {
  const alpha = unit(c[3]! * opacity);
  if (!(alpha > 0)) return `${key}="none"`;
  return `${key}="${rgb(c)}"${alpha < 1 ? ` ${key}-opacity="${n(alpha)}"` : ''}`;
}

export function gradientStop(
  offset: number,
  color: Readonly<ArrayLike<number>>,
  opacity: number,
): string {
  return `<stop offset="${offset}" stop-color="${rgb(color)}" stop-opacity="${n(unit(color[3]! * opacity))}"/>`;
}

/** The color whose four bytes start at `k`. */
export const rgbaAt = (bytes: Readonly<ArrayLike<number>>, k: number): RGBA => [
  bytes[k]! / 255,
  bytes[k + 1]! / 255,
  bytes[k + 2]! / 255,
  bytes[k + 3]! / 255,
];
