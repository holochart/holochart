import type { ScaleTickContext } from './registry.ts';

/** Nice data-space ticks for numeric mappings; independent of date and text formatters. */
export function numericScaleTicks({ range, count }: ScaleTickContext): number[] {
  const min = Math.min(...range);
  const max = Math.max(...range);
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [];
  if (min === max) return [min];
  const n = Math.min(1000, Math.max(2, Math.floor(count) || 5));
  const rough = max / n - min / n;
  const power = 10 ** Math.floor(Math.log10(rough));
  const error = rough / power;
  const factor =
    error >= Math.sqrt(50) ? 10 : error >= Math.sqrt(10) ? 5 : error >= Math.sqrt(2) ? 2 : 1;
  const step = power * factor;
  if (!Number.isFinite(step) || step <= 0) return [min, max];
  const first = Math.ceil(min / step);
  const values: number[] = [];
  for (let i = 0; i < 1000; i++) {
    const value = Number(((first + i) * step).toPrecision(15));
    if (value > max || !Number.isFinite(value) || value === values.at(-1)) break;
    if (value >= min) values.push(value);
  }
  return values;
}
