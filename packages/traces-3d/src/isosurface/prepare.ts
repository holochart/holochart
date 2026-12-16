import { isArrayLike, type Scale } from '@mk7s/holochart-core/worker';
import type { IsoMeshOptions } from './extract.ts';
type Container = Record<string, unknown>;
function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

/** A column in linear coordinates: numeric typed arrays on plain linear axes are used as given. */
export function linearColumn(scale: Scale, raw: unknown): ArrayLike<number> {
  const values = isArrayLike(raw) ? (raw as ArrayLike<unknown>) : [];
  if (ArrayBuffer.isView(values) && scale.type === 'linear' && !scale.breaks) {
    return values as unknown as ArrayLike<number>;
  }
  return scale.d2lArray(values);
}

/** The values as numbers: numeric typed arrays as given, else converted (non-numbers → NaN). */
export function valueColumn(raw: unknown): ArrayLike<number> {
  if (ArrayBuffer.isView(raw) && !(raw instanceof DataView)) {
    return raw as unknown as ArrayLike<number>;
  }
  const values = isArrayLike(raw) ? raw : [];
  const out = new Float64Array(values.length);
  for (let i = 0; i < out.length; i++) {
    const v = values[i];
    out[i] = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? +v : NaN;
  }
  return out;
}

/** The extraction options of a defaulted trace (hidden parts: `show: false`). */
export function isoMeshOptions(
  trace: Readonly<Container>,
  isomin: number,
  isomax: number,
  scales: { x: Scale; y: Scale; z: Scale },
  preparedLocations?: Readonly<Record<string, readonly number[]>>,
): IsoMeshOptions {
  const part = (k: string): Container => (trace[k] ?? {}) as Container;
  const axis = (k: string, a: string): Container => (part(k)[a] ?? {}) as Container;
  const surface = part('surface');
  const spaceframe = part('spaceframe');
  const cap = (a: string) => ({
    show: axis('caps', a)['show'] === true,
    fill: num(axis('caps', a)['fill'], 1),
  });
  const slice = (a: string, s: Scale) => {
    const o = axis('slices', a);
    const locations =
      preparedLocations?.[a] ??
      (isArrayLike(o['locations'])
        ? Array.from(s.d2lArray(o['locations'] as ArrayLike<unknown>)).filter(Number.isFinite)
        : []);
    return { show: o['show'] === true, fill: num(o['fill'], 1), locations };
  };
  return {
    isomin,
    isomax,
    surface: {
      show: surface['show'] === true,
      count: num(surface['count'], 2),
      fill: num(surface['fill'], 1),
      pattern: typeof surface['pattern'] === 'string' ? surface['pattern'] : 'all',
    },
    spaceframe: { show: spaceframe['show'] === true, fill: num(spaceframe['fill'], 0.15) },
    caps: { x: cap('x'), y: cap('y'), z: cap('z') },
    slices: { x: slice('x', scales.x), y: slice('y', scales.y), z: slice('z', scales.z) },
  };
}
