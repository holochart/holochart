/**
 * Scale implementations (plan E3.1): `linear`, `log`, `date`, `category`, `multicategory` and registered numeric mappings.
 *
 * Every type is affine from linear space to pixels; the types differ only in how data and range
 * values reach linear space (see `types.ts`). Conversions follow Plotly's `set_convert`:
 *
 * - linear/log accept numbers and numeric strings, ignoring the junk Plotly ignores (`'$1,000'`);
 * - date accepts ms numbers, `Date`s, ISO strings, bare years (`'2024'`) and numeric strings (ms).
 *   Unlike Plotly, a *number* on a date axis is always ms (Plotly reads numbers below 10000 as
 *   years) — the same convention as data ingestion (E1.6);
 * - category/multicategory look values up in a fixed category list; unknown values are NaN.
 *
 * With `breaks` (date/linear or registered numeric mappings), linear space is the compressed space of `breaks.ts`: `d2l`
 * masks values inside a break to NaN (Plotly's `maskBreaks`), `r2l` compresses without masking,
 * and `l2d` / `l2r` expand back to raw values.
 */
import { isArrayLike as isArrayLikeValue } from '../data/array-like.ts';
import { formatDate, isValidDate, parseDate } from '../data/dates.ts';
import type { NumericScaleModule } from './registry.ts';
import type { BreakMap } from './breaks.ts';
import type { AxisType, Scale, ScaleOptions } from './types.ts';

// Leading/trailing quotes, %, $, # and whitespace, and embedded commas/spaces (Plotly's `JUNK`).
// Trimmed with loops, not one alternation: a trailing `[…]+$` retried at every position of a long
// run of whitespace that does not reach the end takes quadratic time.
const JUNK_EDGE = /['"%,$#\s]/;
const JUNK_INNER = /[, ]/g;

function stripJunk(v: string): string {
  let start = 0;
  let end = v.length;
  while (start < end && JUNK_EDGE.test(v.charAt(start))) start++;
  while (end > start && JUNK_EDGE.test(v.charAt(end - 1))) end--;
  return v.slice(start, end).replace(JUNK_INNER, '');
}
const YEAR_ONLY = /^\s*(-?\d{4})\s*$/;

/**
 * Plotly's `cleanNumber`: a finite number from a number or a numeric string (ignoring currency
 * and thousands junk such as `'$1,200'`), else NaN.
 * @internal
 */
export function cleanNumber(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  if (typeof v !== 'string') return NaN;
  const s = stripJunk(v);
  if (s === '') return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

/**
 * A date value (ms, `Date`, ISO string, bare year, numeric string) → ms since epoch, or NaN.
 * @internal
 */
export function dateToMs(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  if (isValidDate(v)) return v.getTime();
  if (typeof v !== 'string') return NaN;
  const ms = parseDate(v);
  if (ms !== undefined) return ms;
  const year = YEAR_ONLY.exec(v);
  if (year) return parseDate(`${year[1]}-01`) ?? NaN;
  return cleanNumber(v);
}

// A non-enumerable marker works across the script and its optional ESM calc client. Copies and
// custom mappings cannot inherit the factory identity through object spread.
const BUILTIN_MAPPING = Symbol.for('@mk7s/holochart/builtin-scale');
type BuiltinMapping = Pick<Scale, 'type' | 'd2l' | 'd2lArray' | 'l2d' | 'r2l' | 'l2r'>;

/** Whether this scale still uses the mappings installed by createScale. @internal */
export function isBuiltinScale(scale: Scale): boolean {
  const source = Object.getOwnPropertyDescriptor(scale, BUILTIN_MAPPING)?.value as
    BuiltinMapping | undefined;
  return (
    !!source &&
    source.type === scale.type &&
    source.d2l === scale.d2l &&
    source.d2lArray === scale.d2lArray &&
    source.l2d === scale.l2d &&
    source.r2l === scale.r2l &&
    source.l2r === scale.l2r
  );
}

const warned = new Set<string>();

/** Process-wide warn-once, so a log axis re-created on every relayout warns a single time. */
function defaultWarn(message: string): void {
  if (warned.has(message)) return;
  warned.add(message);
  console.warn(`[holochart] ${message}`);
}

/** Key of a multicategory pair in the lookup map (NUL cannot appear in user category text). */
function pairKey(group: unknown, item: unknown): string {
  return `${String(group)}\u0000${String(item)}`;
}

function isValidCategory(v: unknown): boolean {
  return v !== null && v !== undefined && v !== '';
}

/** True for multicategory data given as two rows `[[groups], [items]]`. @internal */
export function isTwoLevel(
  values: unknown,
): values is readonly [ArrayLike<unknown>, ArrayLike<unknown>] {
  return (
    isArrayLikeValue(values) &&
    values.length === 2 &&
    isArrayLikeValue(values[0]) &&
    isArrayLikeValue(values[1])
  );
}

type Converter = (v: unknown) => number;

/**
 * Create a scale.
 *
 * @example
 * ```ts
 * const s = createScale({ type: 'log', range: [0, 3], length: 300 });
 * s.d2l(100);  // 2
 * s.d2p(100);  // 200
 * ```
 * @internal
 */
export function buildScale(
  options: ScaleOptions,
  definition?: Readonly<NumericScaleModule>,
): Scale {
  const type: AxisType = options.type;
  let r0 = options.range?.[0] ?? 0;
  let r1 = options.range?.[1] ?? 1;
  let length = options.length ?? 1;
  const breaks: BreakMap | undefined =
    type === 'date' || type === 'linear' || definition ? options.breaks : undefined;
  const warnFn = options.onWarning;
  const seenWarnings = new Set<string>();
  const warn = (message: string): void => {
    if (!warnFn) return defaultWarn(message);
    if (seenWarnings.has(message)) return;
    seenWarnings.add(message);
    warnFn(message);
  };

  const categories: readonly string[] =
    type === 'category' ? (options.categories ?? []).map(String) : [];
  const multicategories: readonly (readonly [string, string])[] =
    type === 'multicategory'
      ? (
          options.multicategories ??
          // Plain `categories` on a multicategory axis: one group per category.
          (options.categories ?? []).map((c): readonly [string, string] => ['', String(c)])
        ).map(([g, i]): readonly [string, string] => [String(g), String(i)])
      : [];
  const catIndex = new Map<string, number>();
  categories.forEach((c, i) => {
    if (!catIndex.has(c)) catIndex.set(c, i);
  });
  multicategories.forEach(([g, it], i) => {
    const key = pairKey(g, it);
    if (!catIndex.has(key)) catIndex.set(key, i);
  });

  const categoryD2l: Converter = (v) => {
    if (!isValidCategory(v)) return NaN;
    return catIndex.get(String(v)) ?? NaN;
  };
  const pairD2l = (group: unknown, item: unknown): number => {
    if (!isValidCategory(group) || !isValidCategory(item)) return NaN;
    return catIndex.get(pairKey(group, item)) ?? NaN;
  };
  const multiD2l: Converter = (v) =>
    isArrayLikeValue(v) && v.length >= 2 ? pairD2l(v[0], v[1]) : NaN;
  const logD2l: Converter = (v) => {
    const n = cleanNumber(v);
    return n > 0 ? Math.log10(n) : NaN;
  };

  let d2l: Converter;
  let r2l: Converter;
  let l2d: (l: number) => number | string;
  let l2r: (l: number) => number | string;
  switch (type) {
    case 'log':
      d2l = logD2l;
      // Plotly: log ranges (and tick0) are already exponents.
      r2l = cleanNumber;
      l2d = (l) => 10 ** l;
      l2r = (l) => l;
      break;
    case 'date':
      d2l = dateToMs;
      r2l = dateToMs;
      l2d = (l) => l;
      l2r = (l) => formatDate(l) ?? l;
      break;
    case 'category':
    case 'multicategory': {
      d2l = type === 'category' ? categoryD2l : multiD2l;
      // Ranges may be fractional indices (`[-0.5, 3.5]`) or category names.
      r2l = (v) => {
        const idx = type === 'category' ? categoryD2l(v) : multiD2l(v);
        return Number.isNaN(idx) ? cleanNumber(v) : idx;
      };
      const count = type === 'category' ? categories.length : multicategories.length;
      l2d = (l) => {
        const i = Math.round(l);
        if (i < 0 || i >= count) return l;
        return type === 'category' ? (categories[i] as string) : (multicategories[i]?.[1] ?? l);
      };
      l2r = (l) => l;
      break;
    }
    default:
      if (definition) {
        d2l = (v) => {
          const n = cleanNumber(v);
          const l = Number.isFinite(n) ? definition.forward(n) : NaN;
          return Number.isFinite(l) ? l : NaN;
        };
        r2l = d2l;
        l2d = l2r = (l) => definition.inverse(l);
        break;
      }
      d2l = cleanNumber;
      r2l = cleanNumber;
      l2d = (l) => l;
      l2r = (l) => l;
  }
  if (breaks !== undefined) {
    const rawD2l = d2l;
    const rawR2l = r2l;
    const rawL2d = l2d;
    const rawL2r = l2r;
    d2l = (v) => mask(breaks, rawD2l(v));
    r2l = (v) => breaks.toLinear(rawR2l(v));
    l2d = (l) => rawL2d(breaks.toRaw(l));
    l2r = (l) => rawL2r(breaks.toRaw(l));
  }

  const slope = (): number => length / (r1 - r0 || 1);

  function d2lArray(values: ArrayLike<unknown>, out?: Float64Array): Float64Array {
    if (type === 'multicategory' && isTwoLevel(values)) {
      const [groups, items] = values;
      const n = Math.min(groups.length, items.length);
      const o = target(out, n);
      for (let i = 0; i < n; i++) o[i] = pairD2l(groups[i], items[i]);
      return o;
    }
    const n = values.length;
    const o = target(out, n);
    if (definition?.linearize) {
      const input = new Float64Array(n);
      for (let i = 0; i < n; i++) input[i] = cleanNumber(values[i]);
      definition.linearize(input, o.length === n ? o : o.subarray(0, n));
      for (let i = 0; i < n; i++) {
        if (!Number.isFinite(o[i])) o[i] = NaN;
        else if (breaks) o[i] = mask(breaks, o[i]!);
      }
      return o;
    }
    const typed = ArrayBuffer.isView(values);
    if (typed && (type === 'linear' || type === 'date')) {
      // Typed arrays hold numbers only: one native copy, no per-element dispatch.
      o.set(values as unknown as ArrayLike<number>);
      if (breaks !== undefined) {
        for (let i = 0; i < n; i++) o[i] = mask(breaks, o[i] as number);
      }
      return o;
    }
    if (type === 'log') {
      let bad = 0;
      for (let i = 0; i < n; i++) {
        const v = values[i];
        // Same rules as `d2l` (via cleanNumber): ±Infinity is not a plottable value.
        const x = typeof v === 'number' ? (Number.isFinite(v) ? v : NaN) : cleanNumber(v);
        if (x > 0) o[i] = Math.log10(x);
        else {
          o[i] = NaN;
          if (x <= 0) bad++;
        }
      }
      if (bad > 0) {
        warn('Non-positive values cannot be shown on a log axis and were left out.');
      }
      return o;
    }
    if (type === 'linear') {
      for (let i = 0; i < n; i++) {
        const v = values[i];
        const x = typeof v === 'number' ? (Number.isFinite(v) ? v : NaN) : cleanNumber(v);
        o[i] = breaks === undefined ? x : mask(breaks, x);
      }
      return o;
    }
    for (let i = 0; i < n; i++) o[i] = d2l(values[i]);
    return o;
  }

  const scale: Scale = {
    type,
    ...(definition ? { definition } : {}),
    d2l: (v) => d2l(v),
    d2lArray,
    l2d: (l) => l2d(l),
    r2l: (v) => r2l(v),
    l2r: (l) => l2r(l),
    get range() {
      return [r0, r1] as const;
    },
    setRange(a, b) {
      r0 = a;
      r1 = b;
    },
    get length() {
      return length;
    },
    setLength(px) {
      length = px;
    },
    l2p: (l) => (l - r0) * slope(),
    p2l: (p) => r0 + p / slope(),
    d2p: (v) => (d2l(v) - r0) * slope(),
    p2d: (p) => l2d(r0 + p / slope()),
    affine() {
      const m = slope();
      return { m, b: -r0 * m };
    },
    categories,
    multicategories,
    breaks,
  };
  if (!definition)
    Object.defineProperty(scale, BUILTIN_MAPPING, {
      value: {
        type: scale.type,
        d2l: scale.d2l,
        d2lArray: scale.d2lArray,
        l2d: scale.l2d,
        r2l: scale.r2l,
        l2r: scale.l2r,
      },
    });
  return scale;
}

/** Plotly's `maskBreaks`, then compression: NaN inside a break, else the compressed value. */
function mask(breaks: BreakMap, raw: number): number {
  return breaks.inBreak(raw) ? NaN : breaks.toLinear(raw);
}

function target(out: Float64Array | undefined, n: number): Float64Array {
  if (out === undefined) return new Float64Array(n);
  if (out.length < n) {
    throw new RangeError(`d2lArray: output has ${out.length} slots but ${n} values were given`);
  }
  return out;
}
