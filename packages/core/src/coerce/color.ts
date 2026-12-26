/**
 * CSS color parsing for the defaults stage and the render boundary.
 *
 * Colors are stored in `fullData`/`fullLayout` as canonical `rgb(r, g, b)` / `rgba(r, g, b, a)`
 * strings so later stages (and equality checks in the diffing stage) never deal with the many CSS
 * spellings of one color. The renderer consumes sRGB 0–1 RGBA floats (see render `types.ts`), which
 * {@link toRGBA} produces.
 */
import { parseColor } from './parse-color.ts';

/** sRGB 0–1 RGBA, alpha not premultiplied — the render layer's color format. @experimental */
export type RGBAColor = readonly [r: number, g: number, b: number, a: number];

const CACHE_LIMIT = 1024;
const canonicalCache = new Map<string, string | null>();
const rgbaCache = new Map<string, RGBAColor | null>();

function remember<V>(cache: Map<string, V>, key: string, value: V): V {
  // Colors in real figures are a small set; a full reset is cheaper than LRU bookkeeping.
  if (cache.size >= CACHE_LIMIT) cache.clear();
  cache.set(key, value);
  return value;
}

function unit(v: number): number {
  return Math.min(1, Math.max(0, v));
}

/**
 * Parse any CSS color and return its canonical `rgb()`/`rgba()` string, or `null` if `value` is
 * not a valid color. `'transparent'` becomes `rgba(0, 0, 0, 0)`.
 * @experimental
 */
export function canonicalColor(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const hit = canonicalCache.get(value);
  if (hit !== undefined) return hit;
  const c = parseColor(value);
  if (!c) return remember(canonicalCache, value, null);
  const opacity = unit(c[3]);
  // A color you can't see at all has no color of its own, however it was written.
  const rgb = c.slice(0, 3).map((v) => (opacity > 0 ? Math.round(255 * unit(v / 255)) : 0));
  const text = rgb.join(', ');
  return remember(
    canonicalCache,
    value,
    opacity < 1 ? `rgba(${text}, ${opacity})` : `rgb(${text})`,
  );
}

/** True if `value` is a CSS color string Holochart can read. @experimental */
export function isValidColor(value: unknown): value is string {
  return canonicalColor(value) !== null;
}

/**
 * Convert a CSS color to sRGB 0–1 RGBA floats for the renderer, or `null` if invalid.
 * Results are cached and frozen, so callers must not mutate them.
 * @experimental
 */
export function toRGBA(value: string): RGBAColor | null {
  const hit = rgbaCache.get(value);
  if (hit !== undefined) return hit;
  const c = parseColor(value);
  if (!c) return remember(rgbaCache, value, null);
  const opacity = unit(c[3]);
  const channel = (v: number): number => (opacity > 0 ? unit(v / 255) : 0);
  const rgba: RGBAColor = Object.freeze([
    channel(c[0]),
    channel(c[1]),
    channel(c[2]),
    opacity,
  ] as const);
  return remember(rgbaCache, value, rgba);
}

/**
 * Pack a list of CSS colors into a `Float32Array` of `4 * n` sRGB 0–1 floats (the render layer's
 * per-item color format). Invalid entries use `fallback`.
 * @experimental
 */
export function toRGBAArray(
  colors: ArrayLike<unknown>,
  fallback: RGBAColor = [0, 0, 0, 1],
  out: Float32Array = new Float32Array(colors.length * 4),
): Float32Array {
  for (let i = 0; i < colors.length; i++) {
    const c = colors[i];
    const rgba = (typeof c === 'string' ? toRGBA(c) : null) ?? fallback;
    out.set(rgba, i * 4);
  }
  return out;
}
