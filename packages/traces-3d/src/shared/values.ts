import { isArrayLike, toRGBA, type RGBAColor } from '@mk7s/holochart-core';

/** A finite number, else `dflt`. */
export function num(v: unknown, dflt: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : dflt;
}

/** Entry `i` of a list, or the value itself. */
export function at(v: unknown, i: number): unknown {
  return Array.isArray(v) || ArrayBuffer.isView(v) ? (v as ArrayLike<unknown>)[i] : v;
}

/** The flags of a point's `hoverinfo` (`'all'`, or none given: every one of `all`). */
export function hoverFlagsOf(
  info: unknown,
  all: readonly string[] = ['x', 'y', 'z', 'text', 'name'],
): Set<string> {
  return new Set(typeof info === 'string' && info !== '' && info !== 'all' ? info.split('+') : all);
}

/** A CSS color as sRGB RGBA, else `fallback` (black). */
export function rgba(css: unknown, fallback: RGBAColor = [0, 0, 0, 1]): RGBAColor {
  return (typeof css === 'string' ? toRGBA(css) : null) ?? fallback;
}

/** A data value as a number, NaN for a missing or non-numeric one. */
export function meshNumber(x: unknown): number {
  return typeof x === 'number' ? x : typeof x === 'string' && x.trim() !== '' ? +x : NaN;
}

/** Numbers of a data array (non-numbers → NaN), `n` of them. */
export function numbersOf(v: unknown, n = isArrayLike(v) ? v.length : 0): Float64Array {
  const out = new Float64Array(n);
  const a = isArrayLike(v) ? (v as ArrayLike<unknown>) : [];
  for (let i = 0; i < n; i++) out[i] = meshNumber(a[i]);
  return out;
}
