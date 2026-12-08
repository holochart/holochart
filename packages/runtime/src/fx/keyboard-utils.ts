import {
  type FullLayout,
  localize,
  type FullTrace,
  isArrayLike,
  getIn,
} from '@mk7s/holochart-core';
import type { AxisInfo, KeyboardStops } from '../contracts.ts';
import { type LinearRange, limitRange, zoomAround, panBy } from './geometry.ts';
import type { HoverEntry } from './hover.ts';

/** What a key does (see the module comment). */
export type KeyAction =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'prevTrace'
  | 'nextTrace'
  | 'first'
  | 'last'
  | 'click'
  | 'clear'
  | 'zoomIn'
  | 'zoomOut'
  | 'panLeft'
  | 'panRight'
  | 'panUp'
  | 'panDown'
  | 'reset';

/** The zoom factor of `+` (`-` zooms by its inverse). */
export const ZOOM_STEP = 0.8;

/** The share of the range Shift + arrow pans by. */
export const PAN_STEP = 0.1;

/**
 * The English announcements; each is also its own key in a locale dictionary (a translation keeps
 * the `{placeholders}`).
 */
export const KEYBOARD_TEMPLATES = {
  point: '{name}: {text}, point {n} of {count}.',
  empty: 'No data points to explore.',
  zoomIn: 'Zoomed in.',
  zoomOut: 'Zoomed out.',
  pan: 'Panned.',
  rotate: 'View rotated.',
  reset: 'View reset.',
} as const;

/** The arrows and Home / End, in the order of `KeyboardPoint.nav`. */
export const NAV: readonly KeyAction[] = ['left', 'right', 'up', 'down', 'first', 'last'];

export const ARROWS: Readonly<Record<string, KeyAction>> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
};

export const PANS: Readonly<Record<string, KeyAction>> = {
  ArrowLeft: 'panLeft',
  ArrowRight: 'panRight',
  ArrowUp: 'panUp',
  ArrowDown: 'panDown',
};

export const KEYS: Readonly<Record<string, KeyAction>> = {
  PageUp: 'prevTrace',
  PageDown: 'nextTrace',
  Home: 'first',
  End: 'last',
  Enter: 'click',
  ' ': 'click',
  Escape: 'clear',
  '+': 'zoomIn',
  '=': 'zoomIn',
  '-': 'zoomOut',
  _: 'zoomOut',
  '0': 'reset',
};

/** The action of a key press, or `undefined` for keys navigation leaves alone. */
export function keyAction(e: {
  readonly key: string;
  readonly shiftKey?: boolean;
  readonly ctrlKey?: boolean;
  readonly altKey?: boolean;
  readonly metaKey?: boolean;
}): KeyAction | undefined {
  if (e.ctrlKey || e.altKey || e.metaKey) return undefined;
  const arrow = e.shiftKey ? PANS[e.key] : ARROWS[e.key];
  return arrow ?? KEYS[e.key];
}

/** Indices of the finite values in ascending order (ties in index order). */
export function sortedOrder(values: ArrayLike<number>): number[] {
  const order: number[] = [];
  for (let i = 0; i < values.length; i++) if (Number.isFinite(values[i])) order.push(i);
  return order.sort((a, b) => (values[a] as number) - (values[b] as number) || a - b);
}

/**
 * The next item of `order` from position `at` in direction `dir` (±1) whose `ok` holds, or `at`
 * itself when there is none (the cursor stops at the ends).
 */
export function stepIndex(
  order: readonly number[],
  at: number,
  dir: 1 | -1,
  ok: (item: number) => boolean,
): number {
  for (let k = at + dir; k >= 0 && k < order.length; k += dir) {
    if (ok(order[k] as number)) return k;
  }
  return at;
}

/** The position in `order` of the item whose value is nearest to `target` (`order` ascending). */
export function nearestIndex(
  order: readonly number[],
  values: ArrayLike<number>,
  target: number,
  ok: (item: number) => boolean,
): number {
  let best = -1;
  let bestD = Infinity;
  for (let k = 0; k < order.length; k++) {
    const item = order[k] as number;
    if (!ok(item)) continue;
    const d = Math.abs((values[item] as number) - target);
    if (d < bestD) {
      bestD = d;
      best = k;
    }
  }
  return best;
}

/**
 * A template of {@link KEYBOARD_TEMPLATES} (by key), or a stop's own English sentence, in the
 * chart's language, filled in.
 */
export function announce(
  fullLayout: FullLayout | undefined,
  template: string,
  values: Readonly<Record<string, string>> = {},
): string {
  const known = (KEYBOARD_TEMPLATES as Readonly<Record<string, string>>)[template];
  return localize(fullLayout, known ?? template).replace(
    /\{(\w+)\}/g,
    (match, key: string) => values[key] ?? match,
  );
}

/** The ranges of zooming `axes` by `factor` around container point `(cx, cy)`. */
export function zoomRanges(
  axes: readonly AxisInfo[],
  rect: { readonly x: number; readonly y: number; readonly height: number },
  cx: number,
  cy: number,
  factor: number,
  limits: (axis: AxisInfo) => readonly [number | undefined, number | undefined],
): Map<string, LinearRange> {
  const out = new Map<string, LinearRange>();
  for (const a of axes) {
    const p = a.letter === 'x' ? cx - rect.x : rect.y + rect.height - cy;
    const [lo, hi] = limits(a);
    const r = a.scale.range;
    out.set(a.id, limitRange(zoomAround([r[0], r[1]], a.scale.p2l(p), factor), lo, hi, false));
  }
  return out;
}

/**
 * The ranges of panning `axes` by `share` of their span: positive shows what lies right (x) or
 * above (y), whatever the axis direction.
 */
export function panRanges(
  axes: readonly AxisInfo[],
  share: number,
  limits: (axis: AxisInfo) => readonly [number | undefined, number | undefined],
): Map<string, LinearRange> {
  const out = new Map<string, LinearRange>();
  for (const a of axes) {
    const [r0, r1] = a.scale.range;
    const [lo, hi] = limits(a);
    out.set(a.id, limitRange(panBy([r0, r1], (r1 - r0) * share), lo, hi, true));
  }
  return out;
}

/** One navigable trace. */
export interface NavTrace {
  readonly entry: HoverEntry;
  /** Position axis letter of a cartesian trace; `undefined` for domain traces. */
  readonly letter: 'x' | 'y' | undefined;
  /**
   * Items along the position axis (cartesian): data indices, or indices into `stops`. `undefined`
   * for stops visited in their own order (or through their `nav`).
   */
  readonly order: readonly number[] | undefined;
  /** Linear position per item of `order`. */
  readonly pos: Float64Array;
  /** The module's stops (`keyboardPoints`). */
  readonly stops: KeyboardStops | undefined;
  /** Items the cursor can be on. */
  readonly count: number;
}

/** The cursor: a trace and a position in its {@link NavTrace.order}, or the index of a stop. */
export interface Cursor {
  trace: number;
  item: number;
}

/** Linear positions of a cartesian trace along `letter` (`x0` / `dx` when the array is absent). */
export function positions(trace: FullTrace, letter: 'x' | 'y', axis: AxisInfo): Float64Array {
  const data = trace[letter];
  const array = isArrayLike(data) ? data : undefined;
  const length = trace['_length'];
  const n = typeof length === 'number' ? length : (array?.length ?? 0);
  const out = new Float64Array(n);
  if (array) {
    for (let i = 0; i < n; i++) out[i] = axis.scale.d2l(array[i]);
    return out;
  }
  const v0 = axis.scale.d2l(trace[`${letter}0`] ?? 0);
  const d = Number(trace[`d${letter}`] ?? 1);
  for (let i = 0; i < n; i++) out[i] = v0 + i * d;
  return out;
}

/** Traces in legend order: `legendrank`, then index; reversed with a `reversed` traceorder. */
export function legendOrder(list: NavTrace[], fullLayout: FullLayout | undefined): NavTrace[] {
  const rank = (t: NavTrace): number => {
    const r = t.entry.trace['legendrank'];
    return typeof r === 'number' ? r : 1000;
  };
  list.sort((a, b) => rank(a) - rank(b) || a.entry.index - b.entry.index);
  const order = getIn(fullLayout, 'legend.traceorder');
  if (typeof order === 'string' && order.includes('reversed')) list.reverse();
  return list;
}

/** Categories whose traces are navigated only through their own stops (aggregated or grid hover). */
export const NOT_NAVIGATED = /\b(?:histogram|2dMap|box-violin)\b/;

/**
 * What an arrow does for a trace positioned along `letter`: a step `along` its points, or a move
 * `across` traces (+1 toward ↑ for x-positioned traces, → for y-positioned ones).
 */
export function directions(
  letter: 'x' | 'y' | undefined,
  action: KeyAction,
): { along: -1 | 0 | 1; across: -1 | 0 | 1 } {
  // ← → ↑ ↓ in the order of `NAV`: a list goes back with ← / ↑; on axes, ↑ is the way forward.
  const k = NAV.indexOf(action);
  if (k < 0 || k > 3) return { along: 0, across: 0 };
  const step = k % 2 > 0 !== (letter !== undefined && k > 1) ? 1 : -1;
  return !letter || (letter === 'x') === k < 2
    ? { along: step, across: 0 }
    : { along: 0, across: step };
}
