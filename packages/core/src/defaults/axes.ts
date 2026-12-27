/**
 * Cartesian subplot discovery and axis defaults (plan E1.4, E3).
 *
 * Traces referencing `xaxis: 'x2'` create `fullLayout.xaxis2`; axes declared in the layout are
 * kept even if unused. Each axis is coerced from its schema, with the defaults that depend on
 * other values filled in here, as Plotly's axis `supplyDefaults` does:
 *
 * - `type: '-'` → detected from the first trace with data on the axis ({@link autoType});
 * - `autorange` → `false` for a full `range`, `'min'`/`'max'` for a partial one (`[null, 5]`);
 * - `linecolor`, `tickcolor`, `zerolinecolor`, `dividercolor` → `color`;
 * - `tickfont` → `layout.font` (color → `color` when it was changed); `title.font` → 1.2× that;
 * - `tickmode` → `array` with `tickvals`, `linear` with `dtick`, else `auto` (same for `minor`);
 * - `categoryorder` → `array` with a `categoryarray`, else `trace`;
 * - `ticklabeloverflow` → by `ticklabelposition`; `minor.*` styles → the major ones;
 * - `dtick`/`tick0` of linear tick modes are validated per axis type;
 * - spikes (E3.10): `showspikes` → `true` when `hovermode` is this letter's unified mode or any
 *   other `spike*` attribute is set; in unified hover (either letter, as Plotly) `spikecolor` →
 *   `color`, `spikethickness` → 1.5, `spikedash` → `dot`, `spikemode` → `across`;
 * - `anchor` → `free` when the user gives a numeric `position` (and no grid places the axis);
 * - free y axes (`anchor: 'free'`, Plotly `position_defaults`): `autoshift` → `false`; with
 *   `autoshift`, `position` → the edge of the overlaid axis' anchor axis domain on this `side`,
 *   `automargin` → `true`, `shift` → ∓3; `shift` → 0 otherwise. `autoshift`/`shift` are unset
 *   on every other axis;
 * - linked axes and constraints (`matches`, `scaleanchor`, `constraintoward`, E3.9):
 *   `defaults/constraints.ts`;
 * - splom traces (E10.9) add their dimension axes and cell subplots, typed from the dimension
 *   values (`defaults/splom-axes.ts`);
 * - `image` traces (M4, Plotly `cartesian/layout_defaults`): their axes default to
 *   `constrain: 'domain'`, their y axis to `autorange: 'reversed'` (unless a non-image trace
 *   shares it or a `range` is given) and to `scaleanchor` = its anchor (square pixels).
 * - `funnel` traces (M4, Plotly `cartesian/layout_defaults`): their value axis defaults to
 *   `visible: false` and a horizontal funnel's y axis to `autorange: 'reversed'` (first stage on
 *   top), unless another trace type uses the axis (or a `range` is given).
 * - a trace module may ask for axis defaults (`axisHints`, ADR-029): `hide` makes its axes (or
 *   the one it names) default to `visible: false` unless a trace without the hint is on them,
 *   `equal` makes its y axis default to `scaleanchor` = its x axis, `reverse` makes one axis
 *   default to `autorange: 'reversed'`, and `x` / `y` are the data the axis is typed from when
 *   the trace keeps its positions somewhere else than in `x` / `y`.
 *
 * Every rule reads the resolved input the same way it writes it, so the output fed back in is a
 * fixed point (supply-defaults idempotence).
 */
import { canonicalColor, toRGBA } from '../coerce/color.ts';
import { coerceValue, isArrayLike } from '../coerce/coerce.ts';
import { formatDate, isDateString, isValidDate } from '../data/dates.ts';
import { scaledFontSize } from '../layout/font-attributes.ts';
import { getIn } from '../path/path.ts';
import { dateTick0, ONEDAY, ONEWEEK } from '../scales/date-math.ts';
import { cleanNumber, dateToMs } from '../scales/scale.ts';
import {
  getNodeAtPath,
  keyForSubplotId,
  splitSubplotKey,
  subplotIdForKey,
} from '../schema/walk.ts';
import type { AttrSpec, ObjectNode } from '../schema/types.ts';
import { isPlainObject } from '../util/objects.ts';
import { supplyAxisConstraints } from './constraints.ts';
import { coerceContainer, resolveWithTemplate } from './container.ts';
import { hasRangeslider, supplyRangeControls, supplyRangesliderSelf } from './rangeslider.ts';
import { getSplomStash, splomMatchDefaults } from './splom-axes.ts';
import type { FullAxis, FullLayout, FullTrace, Subplots } from './types.ts';

/** Axis types {@link autoType} can detect. */
export type DetectedAxisType = 'linear' | 'date' | 'category' | 'multicategory';

/** Options for {@link autoType}. */
export interface AutoTypeOptions {
  /** `strict`: only real numbers count as numbers (numeric strings are categories). */
  autotypenumbers?: 'convert types' | 'strict';
  /** Treat two-level arrays as flat data instead of `multicategory`. */
  noMultiCategory?: boolean;
}

/** Most values sampled per array: evenly spaced, like Plotly. */
const SAMPLE = 1000;

function isEmptyValue(v: unknown): boolean {
  return v === null || v === undefined || v === '';
}

/**
 * String form used to deduplicate samples. `String()` throws for objects without a prototype (no
 * `toString`), which malformed input can contain; key those by their type tag instead so type
 * detection never throws.
 */
function sampleKey(v: unknown): string {
  const noToString =
    typeof v === 'object' &&
    v !== null &&
    typeof (v as { toString?: unknown }).toString !== 'function';
  return noToString ? Object.prototype.toString.call(v) : String(v);
}

/** Distinct sampled values (by string form), skipping blanks. */
function sampleDistinct(a: ArrayLike<unknown>): unknown[] {
  const inc = Math.max(1, (a.length - 1) / SAMPLE);
  const seen = new Set<string>();
  const out: unknown[] = [];
  for (let f = 0; f < a.length; f += inc) {
    const v = a[Math.round(f)];
    if (isEmptyValue(v)) continue;
    const key = sampleKey(v);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(v);
  }
  return out;
}

/**
 * Detect an axis type from data with Plotly's `autoType` rules, on distinct values (at most 1000
 * sampled):
 *
 * - two-level arrays `[[groups], [items]]` → `multicategory`;
 * - more than twice as many dates (`Date`s, ISO strings) as numbers → `date`;
 * - more than twice as many categories (non-numeric strings, booleans) as numbers → `category`
 *   (with `autotypenumbers: 'strict'`, numeric strings are categories too);
 * - otherwise `linear` (typed arrays always are).
 * @internal
 */
export function autoType(values: unknown, opts: AutoTypeOptions = {}): DetectedAxisType {
  // Typed arrays can only hold numbers.
  if (!isArrayLike(values) || !Array.isArray(values) || values.length === 0) return 'linear';
  let a: ArrayLike<unknown> = values;
  if (isArrayLike(values[0])) {
    if (opts.noMultiCategory !== true && isArrayLike(values[1])) return 'multicategory';
    // Native typed rows contain only numbers. Avoid materializing a potentially huge matrix
    // just to sample its type; custom iterators and ordinary rows retain the existing rules.
    if (
      values.every(
        (row) =>
          !isArrayLike(row) ||
          (!Array.isArray(row) &&
            (row as ArrayLike<unknown> & Iterable<unknown>)[Symbol.iterator] ===
              Float64Array.prototype.values),
      )
    )
      return 'linear';
    a = values.flatMap((row) => (isArrayLike(row) ? Array.from(row) : []));
  }
  const distinct = sampleDistinct(a);
  const convert = opts.autotypenumbers !== 'strict';
  let dates = 0;
  let numeric = 0;
  for (const v of distinct) {
    if (isValidDate(v) || isDateString(v)) dates++;
    if (!Number.isNaN(cleanNumber(v))) numeric++;
  }
  if (dates > numeric * 2) return 'date';
  let nums = 0;
  let cats = 0;
  for (const v of distinct) {
    if (typeof v === 'boolean') cats++;
    else if (convert ? !Number.isNaN(cleanNumber(v)) : typeof v === 'number') nums++;
    else if (typeof v === 'string') cats++;
  }
  return cats > nums * 2 ? 'category' : 'linear';
}

function byId(a: string, b: string): number {
  const [, na] = splitSubplotKey(a);
  const [, nb] = splitSubplotKey(b);
  return na - nb || (a < b ? -1 : a > b ? 1 : 0);
}

function addUnique(list: string[], id: string): void {
  if (!list.includes(id)) list.push(id);
}

/**
 * Does this trace give the axis data to type from (Plotly's `getFirstNonEmptyTrace`)? `hinted` is
 * the data its module's `axisHints` names for the axis, read instead of `x` / `y`.
 */
function typingData(trace: FullTrace, letter: 'x' | 'y', hinted?: unknown): unknown {
  const v = hinted ?? trace[letter];
  if (isArrayLike(v) && v.length > 0) return v;
  const v0 = trace[`${letter}0`];
  // Plotly skips falsy `x0` (including the default 0), so an index-only trace does not type.
  if (v0 !== undefined && v0 !== null && v0 !== 0 && v0 !== '' && v0 !== false) return [v0];
  return undefined;
}

/** The type of an axis whose `type` is `'-'`, from the first trace with data on it. */
function detectType(
  first: { trace: FullTrace; data: unknown } | undefined,
  letter: 'x' | 'y',
  autotypenumbers: AutoTypeOptions['autotypenumbers'],
): DetectedAxisType {
  if (!first) return 'linear';
  const { trace } = first;
  // Histogram counts are numbers whatever the bins are.
  const orientation = trace['orientation'] === 'h' ? 'h' : 'v';
  if (trace.type === 'histogram' && letter === (orientation === 'h' ? 'x' : 'y')) return 'linear';
  const opts: AutoTypeOptions = {};
  if (autotypenumbers !== undefined) opts.autotypenumbers = autotypenumbers;
  // The rows of a box with given quartiles are its samples, not groups and items.
  if (trace.type === 'box' && 'q1' in trace && letter === (orientation === 'h' ? 'x' : 'y'))
    opts.noMultiCategory = true;
  return autoType(first.data, opts);
}

/** Blend two CSS colors: `t = 0` gives `a`, `t = 1` gives `b`. */
function mixColors(a: string, b: string, t: number): string {
  const ca = toRGBA(a);
  const cb = toRGBA(b);
  if (!ca || !cb) return a;
  // toRGBA gives 0–1 channels.
  const mix = (i: 0 | 1 | 2 | 3): number => ca[i] + (cb[i] - ca[i]) * t;
  const ch = (i: 0 | 1 | 2): number => Math.round(mix(i) * 255);
  return canonicalColor(`rgba(${ch(0)}, ${ch(1)}, ${ch(2)}, ${mix(3)})`) ?? a;
}

/** Plotly's `cleanTicks.dtick`: a valid tick step for the axis type, else the default. */
export function cleanDtick(dtick: unknown, type: string): number | string {
  const isDate = type === 'date';
  const dflt = isDate ? ONEDAY : 1;
  if (dtick === undefined || dtick === null || dtick === '' || dtick === 0) return dflt;
  const n = typeof dtick === 'number' || typeof dtick === 'string' ? cleanNumber(dtick) : NaN;
  if (!Number.isNaN(n)) {
    if (n <= 0) return dflt;
    if (type === 'category' || type === 'multicategory') return Math.max(1, Math.round(n));
    // Date precision is 0.1 ms.
    return isDate ? Math.max(0.1, n) : n;
  }
  if (typeof dtick !== 'string' || !(isDate || type === 'log')) return dflt;
  const prefix = dtick.charAt(0);
  const num = cleanNumber(dtick.slice(1));
  const ok =
    num > 0 &&
    ((isDate && prefix === 'M' && Number.isInteger(num)) ||
      (type === 'log' && prefix === 'L') ||
      (type === 'log' && prefix === 'D' && (num === 1 || num === 2)));
  return ok ? dtick : dflt;
}

/**
 * Plotly's `cleanTicks.tick0`: dates become ISO strings (default 2000-01-01, or the Sunday
 * 2000-01-02 for whole-week steps); `D1`/`D2` log steps ignore `tick0`; others are numbers
 * (default 0).
 */
export function cleanTick0(
  tick0: unknown,
  type: string,
  dtick: unknown,
): number | string | undefined {
  if (type === 'date') {
    const ms = dateToMs(tick0);
    const week = typeof dtick === 'number' && dtick % ONEWEEK === 0;
    // Values `formatDate` can't express (NaN, or outside its year range) count as invalid: a missing
    // tick0 would let a template value win on the next pass and break idempotence.
    const formatted = Number.isFinite(ms) ? formatDate(ms) : undefined;
    return (formatted ?? formatDate(dateTick0(week ? 1 : 0))) as string;
  }
  if (dtick === 'D1' || dtick === 'D2') return undefined;
  const n = cleanNumber(tick0);
  return Number.isNaN(n) ? 0 : n;
}

type Resolver = (path: string, dflt?: unknown) => unknown;

/**
 * The `autorange` a `range` implies: `true` without one, `false` for a full one, and the
 * partial modes when one end is `null` — the `null` end autoranges. On a reversed axis
 * (`reversed`) `range[0]` is the maximum.
 */
function rangeAutorange(range: unknown, reversed: boolean): unknown {
  const r = Array.isArray(range) ? range : [];
  const lo = r[0] ?? null;
  const hi = r[1] ?? null;
  if (lo !== null && hi !== null) return false;
  if (lo === null && hi !== null) return reversed ? 'max reversed' : 'min';
  if (lo !== null && hi === null) return reversed ? 'min reversed' : 'max';
  return true;
}

const SPIKE_STYLE = ['spikecolor', 'spikethickness', 'spikedash', 'spikemode', 'spikesnap'];

/**
 * Spike defaults (Plotly `layout_defaults`): unified hover restyles spikes on every axis, and
 * turns them on for its own letter; setting any spike style turns them on too.
 */
function spikeDefaults(
  resolve: Resolver,
  hovermode: unknown,
  letter: 'x' | 'y',
  color: string,
): Record<string, unknown> {
  const unified = hovermode === 'x unified' || hovermode === 'y unified';
  // `null` default: only a valid user or template value counts as set.
  const styled = SPIKE_STYLE.some((k) => resolve(k, null) !== undefined);
  return {
    showspikes: hovermode === `${letter} unified` || styled,
    ...(unified
      ? { spikecolor: color, spikethickness: 1.5, spikedash: 'dot', spikemode: 'across' }
      : {}),
  };
}

/** Whether lines follow Plotly's defaults: only Holochart's own templates set a gutter. */
const hasPlotlyLook = (fullLayout: FullLayout): boolean => fullLayout.margin.gutter === undefined;

/** The traces on an axis that change its defaults (Plotly's `outerTicks` and `noGrids`). */
interface AxisTraces {
  /** A heatmap, contour or image: tick marks are outside, where the cells don't cover them. */
  readonly map: boolean;
  /** The position axis of bars, boxes and the like: no grid lines. */
  readonly position: boolean;
}

/**
 * Lines and ticks an axis draws by default (Plotly's `line_grid_defaults` and
 * `tick_mark_defaults`): giving one a color, width or length shows it. A template's style does not.
 */
function lineDefaults(
  resolve: Resolver,
  axIn: unknown,
  { map, position }: AxisTraces,
): Record<string, unknown> {
  const styled = (prefix: string, ...keys: string[]): boolean =>
    keys.some((k) => {
      const path = prefix + k;
      return getIn(axIn, path) != null && Boolean(resolve(path, null));
    });
  const ticks = ['ticklen', 'tickwidth', 'tickcolor'];
  const grid = ['gridcolor', 'gridwidth', 'griddash'];
  return {
    showline: styled('', 'linecolor', 'linewidth'),
    ticks: map || styled('', ...ticks) ? 'outside' : '',
    showgrid: !position || styled('', ...grid),
    zeroline: !position || styled('', 'zerolinecolor', 'zerolinewidth'),
    'minor.ticks': styled('minor.', ...ticks) ? 'outside' : '',
    'minor.showgrid': styled('minor.', ...grid),
  };
}

/** A text color that shows on `background` (Plotly's `Color.contrast`). */
function contrastColor(background: string): string {
  const [r, g, b, a] = toRGBA(background) ?? [1, 1, 1, 1];
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  return luma * a + 1 - a < 0.5 ? '#fff' : canonicalColor('#444')!;
}

/** Defaults of one axis that depend on other attributes (see the module comment). */
function dependentDefaults(
  resolve: Resolver,
  fullLayout: FullLayout,
  letter: 'x' | 'y',
): Record<string, unknown> {
  const font = fullLayout.font;
  const color = resolve('color') as string;
  const baseColor = canonicalColor('#444');
  const fontColor = color !== baseColor ? color : font.color;

  const tickmode = (prefix: string): string => {
    if (isArrayLike(resolve(`${prefix}tickvals`))) return 'array';
    const dtick = resolve(`${prefix}dtick`);
    return dtick !== undefined && dtick !== null && dtick !== '' && dtick !== 0 ? 'linear' : 'auto';
  };
  const categoryarray = resolve('categoryarray');
  const ticklen = resolve('ticklen') as number;
  const tickcolor = resolve('tickcolor', color);
  // Plotly's `Color.lightFraction`: `#eee` for `#444` on white.
  const lightGrid = mixColors(color, fullLayout.plot_bgcolor, 10 / 11);
  const gridcolor = resolve('gridcolor', lightGrid) as string;
  const position = resolve('ticklabelposition') as string;

  const out: Record<string, unknown> = {
    autorange: rangeAutorange(resolve('range'), false),
    linecolor: color,
    tickcolor: color,
    zerolinecolor: color,
    dividercolor: color,
    gridcolor: lightGrid,
    tickmode: tickmode(''),
    categoryorder: isArrayLike(categoryarray) && categoryarray.length > 0 ? 'array' : 'trace',
    ticklabeloverflow: position.includes('inside') ? 'hide past domain' : 'hide past div',
    'minor.tickmode': tickmode('minor.'),
    'minor.ticklen': ticklen * 0.6,
    'minor.tickwidth': resolve('tickwidth'),
    'minor.tickcolor': tickcolor,
    'minor.gridcolor': mixColors(
      gridcolor,
      fullLayout.plot_bgcolor,
      hasPlotlyLook(fullLayout) ? 0.67 : 0.5,
    ),
    'minor.gridwidth': resolve('gridwidth'),
    'minor.griddash': resolve('griddash'),
    ...spikeDefaults(resolve, fullLayout.hovermode, letter, color),
  };
  for (const [prefix, scale] of [
    ['tickfont', 1],
    ['title.font', 1.2],
  ] as const) {
    out[`${prefix}.family`] = font.family;
    out[`${prefix}.size`] = scaledFontSize(font.size, scale);
    out[`${prefix}.color`] =
      scale === 1 && position.includes('inside')
        ? contrastColor(fullLayout.plot_bgcolor)
        : fontColor;
    out[`${prefix}.weight`] = font.weight;
    out[`${prefix}.style`] = font.style;
    out[`${prefix}.variant`] = font.variant;
    out[`${prefix}.textcase`] = font.textcase;
    out[`${prefix}.lineposition`] = font.lineposition;
    out[`${prefix}.shadow`] = font.shadow;
  }
  return out;
}

/**
 * Defaults of the axes of `image` traces (Plotly `cartesian/layout_defaults`): `constrain:
 * 'domain'`, and on a y axis (`reverse`), whatever else uses it, `autorange: 'reversed'` unless a
 * `range` sets it.
 */
function imageAxisDefaults(resolve: Resolver, reverse: boolean): Record<string, unknown> {
  const out: Record<string, unknown> = { constrain: 'domain' };
  if (reverse && rangeAutorange(resolve('range'), false) === true) out['autorange'] = 'reversed';
  return out;
}

/**
 * Range slider and selector defaults that are plain overrides (plan E5.9, `rangeslider.ts`): the
 * selector font inherits `layout.font`; a y axis anchored to an x axis with a visible range
 * slider is `fixedrange` by default (Plotly: the slider pans, the y axis stays put).
 */
function rangeControlDefaults(
  resolve: Resolver,
  fullLayout: FullLayout,
  letter: 'x' | 'y',
  anchorDflt: unknown,
): Record<string, unknown> {
  if (letter === 'y') {
    const anchor = resolve('anchor', anchorDflt);
    const x =
      typeof anchor === 'string' && anchor !== 'free'
        ? fullLayout[keyForSubplotId(anchor, 'xaxis', 'x')]
        : undefined;
    return hasRangeslider(x) ? { fixedrange: true } : {};
  }
  const font = fullLayout.font;
  const out: Record<string, unknown> = {};
  for (const k of ['family', 'size', 'color', 'weight', 'style', 'variant', 'textcase'] as const) {
    out[`rangeselector.font.${k}`] = font[k];
  }
  out['rangeselector.font.lineposition'] = font.lineposition;
  out['rangeselector.font.shadow'] = font.shadow;
  return out;
}

/** Validate `dtick`/`tick0` for linear tick modes now that the axis type is known. */
function cleanLinearTicks(ax: FullAxis): void {
  if (ax.tickmode === 'linear') {
    ax.dtick = cleanDtick(ax.dtick, ax.type);
    const tick0 = cleanTick0(ax.tick0, ax.type, ax.dtick);
    if (tick0 === undefined) delete (ax as { tick0?: unknown }).tick0;
    else ax.tick0 = tick0;
  }
  const minor = ax.minor;
  if (minor.tickmode === 'linear') {
    minor.dtick = cleanDtick(minor.dtick, ax.type);
    // An unset minor tick0 follows the major ticks (resolved when ticks are computed).
    if (minor.tick0 !== undefined) {
      const tick0 = cleanTick0(minor.tick0, ax.type, minor.dtick);
      if (tick0 === undefined) delete (minor as { tick0?: unknown }).tick0;
      else minor.tick0 = tick0;
    }
  }
}

/**
 * Per-axis default overrides from the subplots found, keyed by axis id (`'x2'`): the grid's
 * `domain` / `anchor` / `side` / `position` defaults (`defaults/grid.ts`).
 */
export type AxisOverrides = (
  subplots: Subplots,
) => ReadonlyMap<string, Readonly<Record<string, unknown>>>;

/**
 * `overlaying` (plan E3.9, Plotly's `position_defaults`): an axis may overlay an existing axis of
 * the same letter that does not overlay another axis itself, and then shares its `domain`
 * (Plotly copies it at draw time; copying it here keeps the full layout self-describing).
 * Anything else leaves the attribute unset, except an explicit `'free'`.
 *
 * Only the user's value counts, not the template's: an axis-family template value would make
 * every axis overlay the same one. Validity is decided from those user values alone, so the full
 * output fed back in gives the same result (idempotence).
 */
function supplyOverlaying(
  layoutIn: Readonly<Record<string, unknown>>,
  fullLayout: FullLayout,
  ids: readonly string[],
  family: 'xaxis' | 'yaxis',
  letter: 'x' | 'y',
  spec: AttrSpec | undefined,
): void {
  const requested = new Map<string, unknown>();
  for (const id of ids) {
    const axIn = layoutIn[keyForSubplotId(id, family, letter)];
    const raw = isPlainObject(axIn) ? axIn['overlaying'] : undefined;
    if (spec && raw !== undefined && raw !== null) {
      const r = coerceValue(spec, raw);
      if (r.ok) requested.set(id, r.value);
    }
  }
  const overlays = (id: string): boolean => {
    const target = requested.get(id);
    return typeof target === 'string' && target !== id && ids.includes(target);
  };
  for (const id of ids) {
    const ax = fullLayout[keyForSubplotId(id, family, letter)] as FullAxis;
    const target = requested.get(id) as string | undefined;
    if (overlays(id) && !overlays(target as string)) {
      const base = fullLayout[keyForSubplotId(target as string, family, letter)] as FullAxis;
      ax.overlaying = target as FullAxis['overlaying'];
      ax.domain = [...base.domain] as FullAxis['domain'];
      // In Plotly's look the axis shares the ticks, unless its own were set.
      const { tickmode } = (layoutIn[keyForSubplotId(id, family, letter)] ?? {}) as FullAxis;
      if (!tickmode && ax.tickmode === 'auto' && hasPlotlyLook(fullLayout))
        if (ax.type !== 'category' && ax.type !== 'multicategory') ax.tickmode = 'sync';
    } else if (target === 'free') {
      ax.overlaying = 'free';
    } else {
      delete (ax as { overlaying?: unknown }).overlaying;
    }
  }
}

/** The layout schema's `xaxis` and `yaxis` nodes (for synced match-group attributes). */
function axisNodes(layoutSchema: ObjectNode): Partial<Record<'x' | 'y', ObjectNode>> {
  const out: Partial<Record<'x' | 'y', ObjectNode>> = {};
  for (const letter of ['x', 'y'] as const) {
    const node = layoutSchema.children[`${letter}axis`];
    if (node?.kind === 'object') out[letter] = node;
  }
  return out;
}

/** fast-isnumeric: a finite number or a numeric string. */
function isNumeric(v: unknown): boolean {
  if (typeof v === 'number') return Number.isFinite(v);
  if (typeof v !== 'string' || v.trim() === '') return false;
  return Number.isFinite(Number(v));
}

/**
 * Free-axis defaults (Plotly `position_defaults`, see the module comment). Runs after every axis
 * is coerced and `overlaying` resolved: the `autoshift` position default reads the domain of the
 * x axis the overlaid y axis is anchored to.
 */
function supplyFreeAxes(
  fullLayout: FullLayout,
  subplots: Subplots,
  resolvers: ReadonlyMap<string, Resolver>,
): void {
  const unset = (ax: FullAxis): void => {
    delete (ax as { autoshift?: unknown }).autoshift;
    delete (ax as { shift?: unknown }).shift;
  };
  for (const id of subplots.xaxis) unset(fullLayout[keyForSubplotId(id, 'xaxis', 'x')] as FullAxis);
  for (const id of subplots.yaxis) {
    const ax = fullLayout[keyForSubplotId(id, 'yaxis', 'y')] as FullAxis;
    const resolve = resolvers.get(id);
    if (ax.anchor !== 'free' || !resolve) {
      unset(ax);
      continue;
    }
    const autoshift = resolve('autoshift', false) === true;
    ax.autoshift = autoshift;
    if (!autoshift) {
      ax.shift = resolve('shift', 0) as number;
      continue;
    }
    let domain: readonly number[] = [0, 1];
    const target = ax.overlaying;
    if (target !== undefined && target !== 'free') {
      const base = fullLayout[keyForSubplotId(target, 'yaxis', 'y')] as FullAxis | undefined;
      const anchor = base?.anchor;
      if (anchor !== undefined && anchor !== 'free') {
        const x = fullLayout[keyForSubplotId(anchor, 'xaxis', 'x')] as FullAxis | undefined;
        if (x) domain = x.domain;
      }
    }
    // FullAxis is typed from the x axis schema; y axes have left/right sides.
    const left = (ax.side as string) === 'left';
    ax.position = resolve('position', domain[left ? 0 : 1]) as number;
    ax.automargin = resolve('automargin', true) as FullAxis['automargin'];
    ax.shift = resolve('shift', left ? -3 : 3) as number;
  }
}

/**
 * Discover cartesian subplots and coerce one axis per id into `fullLayout`.
 * Returns the `_subplots` registry.
 *
 * @param axisOverrides - Extra per-axis defaults computed from the subplots found (the
 * `layout.grid` cell placement); they replace the built-in defaults, and user values still win.
 */
export function supplyCartesianAxes(
  layoutIn: Readonly<Record<string, unknown>>,
  fullLayout: FullLayout,
  fullData: readonly FullTrace[],
  templateLayout: Record<string, unknown> | undefined,
  layoutSchema: ObjectNode,
  axisOverrides?: AxisOverrides,
): Subplots {
  const subplots: Subplots = { cartesian: [], xaxis: [], yaxis: [] };
  const counterpart = { x: new Map<string, string>(), y: new Map<string, string>() };
  type First = { trace: FullTrace; data: unknown };
  const firstData = { x: new Map<string, First>(), y: new Map<string, First>() };
  // Axes of image traces, and y axes shared with other traces (which funnels don't reverse).
  const imageAxes = new Set<string>();
  const plainY = new Set<string>();
  // Funnel value axes (hidden) and horizontal funnels' y axes (reversed), and the axes other
  // traces show.
  const funnelHide = new Set<string>();
  const funnelReverse = new Set<string>();
  const shown = new Set<string>();
  // What trace modules ask for (`axisHints`): axes to hide, and y axes to lock to their x axis.
  const hintHide = new Set<string>();
  const hintEqual = new Map<string, string>();
  // Axes a hint reverses, and the axes a trace without that hint is on (which keep their way).
  const hintReverse = new Set<string>();
  const hintForward = new Set<string>();
  const mapAxes = new Set<string>();
  const positionAxes = new Set<string>();
  const plotlyLook = hasPlotlyLook(fullLayout);

  for (const trace of fullData) {
    if (trace._module?.categories.includes('cartesian') !== true) continue;
    const x = typeof trace['xaxis'] === 'string' ? trace['xaxis'] : 'x';
    const y = typeof trace['yaxis'] === 'string' ? trace['yaxis'] : 'y';
    addUnique(subplots.xaxis, x);
    addUnique(subplots.yaxis, y);
    addUnique(subplots.cartesian, x + y);
    if (!counterpart.x.has(x)) counterpart.x.set(x, y);
    if (!counterpart.y.has(y)) counterpart.y.set(y, x);
    if (trace.visible === false) continue;
    if (trace._module.categories.includes('2dMap')) mapAxes.add(x).add(y);
    if (trace._module.categories.includes('oriented'))
      positionAxes.add(trace['orientation'] === 'h' ? y : x);
    const hints = trace._module?.axisHints?.(trace);
    if (trace.type === 'image') {
      imageAxes.add(x);
      imageAxes.add(y);
    } else if (trace.type === 'funnel') {
      funnelHide.add(trace['orientation'] === 'h' ? x : y);
      if (trace['orientation'] === 'h') funnelReverse.add(y);
    } else {
      plainY.add(y);
      // `hide` names the axes to hide (both, or one); the others are shown.
      (hints?.hide === true || hints?.hide === 'x' ? hintHide : shown).add(x);
      (hints?.hide === true || hints?.hide === 'y' ? hintHide : shown).add(y);
    }
    (hints?.reverse === 'x' ? hintReverse : hintForward).add(x);
    (hints?.reverse === 'y' ? hintReverse : hintForward).add(y);
    if (hints?.equal === true && !hintEqual.has(y)) hintEqual.set(y, x);
    for (const [letter, id] of [
      ['x', x],
      ['y', y],
    ] as const) {
      if (firstData[letter].has(id)) continue;
      const data = typingData(trace, letter, hints?.[letter]);
      if (data !== undefined) firstData[letter].set(id, { trace, data });
    }
  }
  // Splom traces (E10.9) create one axis pair per dimension and one subplot per drawn cell.
  const splom = getSplomStash(fullLayout);
  if (splom) {
    for (const id of splom.subplots) {
      const at = id.indexOf('y');
      const x = id.slice(0, at);
      const y = id.slice(at);
      addUnique(subplots.xaxis, x);
      addUnique(subplots.yaxis, y);
      addUnique(subplots.cartesian, id);
      if (!counterpart.x.has(x)) counterpart.x.set(x, y);
      if (!counterpart.y.has(y)) counterpart.y.set(y, x);
    }
    for (const letter of ['x', 'y'] as const) {
      for (const [id, s] of Object.entries(splom.axes[letter])) {
        addUnique(subplots[letter === 'x' ? 'xaxis' : 'yaxis'], id);
        if (firstData[letter].has(id) || !isArrayLike(s.data) || s.data.length === 0) continue;
        firstData[letter].set(id, { trace: s.trace, data: s.data });
      }
    }
  }
  for (const [key, value] of Object.entries(layoutIn)) {
    if (!isPlainObject(value)) continue;
    const x = subplotIdForKey(key, 'xaxis', 'x');
    if (x !== undefined) addUnique(subplots.xaxis, x);
    const y = subplotIdForKey(key, 'yaxis', 'y');
    if (y !== undefined) addUnique(subplots.yaxis, y);
  }
  // An empty figure still shows a blank cartesian plot, as in Plotly.
  if (fullData.length === 0) {
    addUnique(subplots.xaxis, 'x');
    addUnique(subplots.yaxis, 'y');
    addUnique(subplots.cartesian, 'xy');
  }
  subplots.xaxis.sort(byId);
  subplots.yaxis.sort(byId);
  const extra = axisOverrides?.(subplots);
  const resolvers = new Map<string, Resolver>();
  // Whether an annotation, shape or image is on the axis.
  const drawnOn = (id: string): boolean =>
    ['annotations', 'shapes', 'images'].some((key) => {
      const items = layoutIn[key];
      const ref = `${id.charAt(0)}ref`;
      return Array.isArray(items) && items.some((item) => [getIn(item, ref)].flat().includes(id));
    });
  // The first axis of the chain of `matches` that `id` is in.
  const chainEnd = (id: string): string => {
    const seen = new Set<string>();
    for (let next: unknown = id; typeof next === 'string' && !seen.has(next);) {
      seen.add((id = next));
      const letter = id.charAt(0);
      next = getIn(layoutIn[keyForSubplotId(id, `${letter}axis`, letter)], 'matches');
    }
    return id;
  };

  for (const letter of ['x', 'y'] as const) {
    const family = `${letter}axis`;
    const node = layoutSchema.children[family];
    if (node?.kind !== 'object') continue;
    const other = letter === 'x' ? 'y' : 'x';
    for (const id of subplots[family as 'xaxis' | 'yaxis']) {
      const key = keyForSubplotId(id, family, letter);
      const axIn = layoutIn[key];
      const tmpl = templateLayout?.[key] ?? templateLayout?.[family];
      const resolve: Resolver = (path, dflt) => {
        const spec = getNodeAtPath(node, path) as AttrSpec;
        return resolveWithTemplate(
          spec,
          getIn(axIn, path),
          getIn(tmpl, path),
          dflt === undefined ? spec.dflt : dflt,
        );
      };
      resolvers.set(id, resolve);
      // A numeric `position` only means something on a free axis (Plotly).
      const anchor = isNumeric(getIn(axIn, 'position'))
        ? 'free'
        : (counterpart[letter].get(id) ?? other);
      const ax = coerceContainer(
        node,
        axIn,
        {},
        {
          template: tmpl,
          overrides: {
            anchor,
            // Unset unless the user sets it (see supplyOverlaying).
            overlaying: null,
            ...dependentDefaults(resolve, fullLayout, letter),
            ...lineDefaults(resolve, axIn, {
              map: plotlyLook && mapAxes.has(id),
              position: plotlyLook && positionAxes.has(id),
            }),
            ...rangeControlDefaults(
              resolve,
              fullLayout,
              letter,
              extra?.get(id)?.['anchor'] ?? anchor,
            ),
            ...(imageAxes.has(id) ? imageAxisDefaults(resolve, letter === 'y') : {}),
            // Plotly doesn't draw an axis that no trace, annotation, shape or image is on.
            ...(plotlyLook && fullData.length > 0 && !counterpart[letter].has(id) && !drawnOn(id)
              ? { visible: false }
              : {}),
            ...((funnelHide.has(id) || hintHide.has(id)) && !shown.has(id)
              ? { visible: false }
              : {}),
            ...(funnelReverse.has(id) &&
            !plainY.has(id) &&
            rangeAutorange(resolve('range'), false) === true
              ? { autorange: 'reversed' }
              : {}),
            ...(hintReverse.has(id) &&
            !hintForward.has(id) &&
            rangeAutorange(resolve('range'), false) === true
              ? { autorange: 'reversed' }
              : {}),
            ...extra?.get(id),
          },
        },
      ) as FullAxis;
      // `reversed` with a partial range: only the `null` end autoranges (Plotly).
      if (ax.autorange === 'reversed') {
        const partial = rangeAutorange(ax.range, true);
        if (typeof partial === 'string') ax.autorange = partial as FullAxis['autorange'];
      }
      if (ax.type === '-') {
        const data = firstData[letter];
        // An axis without data takes the type of one it matches.
        const source = data.has(id)
          ? id
          : ([...data.keys()].find((other) => chainEnd(other) === chainEnd(id)) ?? id);
        ax.type = detectType(data.get(source), letter, ax.autotypenumbers);
      }
      if (plotlyLook && ax.type === 'multicategory')
        ax.tickson = resolve('tickson', 'boundaries') as FullAxis['tickson'];
      if (ax.insiderange && !ax.range && ax.type !== 'log' && !ax.insiderange.includes(null)) {
        ax.range = ax.insiderange;
        if (resolve('autorange', null) === undefined) ax.autorange = false;
        (fullLayout._insideRangeAxes ??= []).push(id);
      }
      cleanLinearTicks(ax);
      ax._id = id;
      ax._name = key;
      fullLayout[key] = ax;
      if (letter === 'x') supplyRangesliderSelf(axIn, ax, fullLayout);
    }
    const overlaying = getNodeAtPath(node, 'overlaying');
    supplyOverlaying(
      layoutIn,
      fullLayout,
      subplots[family as 'xaxis' | 'yaxis'],
      family as 'xaxis' | 'yaxis',
      letter,
      overlaying?.kind === 'attr' ? overlaying : undefined,
    );
  }
  const xNode = layoutSchema.children['xaxis'];
  if (xNode?.kind === 'object') {
    supplyRangeControls(layoutIn, fullLayout, subplots, templateLayout, xNode);
  }
  supplyFreeAxes(fullLayout, subplots, resolvers);
  // Image y axes keep square pixels with their anchor (Plotly's `scaleanchorDflt`); so do the y
  // axes of traces that ask for equal scales, with their trace's x axis.
  const scaleanchorDefaults = new Map<string, string>(hintEqual);
  for (const id of subplots.yaxis) {
    const anchor = (fullLayout[keyForSubplotId(id, 'yaxis', 'y')] as FullAxis | undefined)?.anchor;
    if (imageAxes.has(id) && typeof anchor === 'string') scaleanchorDefaults.set(id, anchor);
  }
  supplyAxisConstraints(
    layoutIn,
    fullLayout,
    [...subplots.xaxis, ...subplots.yaxis],
    templateLayout,
    splomMatchDefaults(fullLayout),
    scaleanchorDefaults,
    axisNodes(layoutSchema),
  );
  return subplots;
}
