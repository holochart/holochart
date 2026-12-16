/**
 * Structured insight (backlogv3 V3-AG8): what the generated summary says (E17.2), as data an agent
 * can read instead of sentences. Every value comes with the text the chart shows for it, so an
 * answer can quote the chart's own formatting.
 *
 * Loaded with the summary code (it reuses its rules: {@link trend}, {@link correlation},
 * {@link binQuantiles}); `chart.insights()` imports it on first use. Everything returned is plain
 * JSON: no typed arrays, no functions.
 */
import type {
  BinsInsight,
  BoxesInsight,
  GridInsight,
  PricesInsight,
  SeriesInsight,
  SharesInsight,
  TraceInsight,
  ValueInsight,
} from '../contracts.ts';
import { binQuantiles, correlation, trend } from './summary.ts';

/** Parts of a whole listed by {@link SharesFacts}, largest first. */
export const MAX_LISTED_PARTS = 10;

/** A value with the text the chart shows for it. @experimental */
export interface Valued {
  readonly value: number;
  readonly text: string;
}

/** A point of a series: its position and value, each with its text. @experimental */
export interface SeriesPoint {
  readonly index: number;
  readonly x: number;
  readonly xText: string;
  readonly y: number;
  readonly yText: string;
}

/** Facts about values along a position (lines, areas, markers, bars on ordered axes). @experimental */
export interface SeriesFacts {
  readonly kind: 'series';
  /** Points with a finite position and value. */
  readonly points: number;
  /**
   * From the first point to the last, for joined points or markers in increasing `x`: `'rises'`,
   * `'falls'`, `'flat'` (the range is within 5% of the values) or `'varies'`.
   */
  readonly trend?: {
    readonly direction: 'rises' | 'falls' | 'flat' | 'varies';
    readonly first: SeriesPoint;
    readonly last: SeriesPoint;
    /** `(last − first) / |first|`, absent when `first` is 0. */
    readonly change?: number;
  };
  /** Pearson's r of `y` with `x`, for unordered markers (a scatter cloud). */
  readonly correlation?: number;
  readonly min?: SeriesPoint;
  readonly max?: SeriesPoint;
  readonly mean?: Valued;
}

/** Facts about parts of a whole (slices, stages, category bars, branches, flows). @experimental */
export interface SharesFacts {
  readonly kind: 'shares';
  readonly part: SharesInsight['part'];
  /** Parts with a finite value that are shown. */
  readonly count: number;
  readonly total: Valued;
  /** The largest parts first (at most {@link MAX_LISTED_PARTS}); `share` is of `total`. */
  readonly parts: readonly {
    readonly index: number;
    readonly label: string;
    readonly value: number;
    readonly text: string;
    /** Fraction of the total (0–1); absent with negative parts or a total of 0. */
    readonly share?: number;
  }[];
}

/** Five-number summaries per box (box plots, violins). @experimental */
export interface BoxesFacts {
  readonly kind: 'boxes';
  readonly boxes: readonly {
    readonly label: string;
    readonly min: Valued;
    readonly q1: Valued;
    readonly median: Valued;
    readonly q3: Valued;
    readonly max: Valued;
  }[];
}

/** A histogram's bins: the fullest bin, quartiles and skew. @experimental */
export interface BinsFacts {
  readonly kind: 'bins';
  readonly bins: number;
  readonly total: number;
  readonly mode?: { readonly start: Valued; readonly end: Valued; readonly count: Valued };
  /** Quartiles of the binned values, interpolated inside bins (no negative bins). */
  readonly quartiles?: readonly [Valued, Valued, Valued];
  /** Bowley's quartile skewness, −1 to 1: above 0.3 the data leans right (a long upper tail). */
  readonly skew?: number;
}

/** A grid's extremes and its strongest row and column (heatmaps, contours). @experimental */
export interface GridFacts {
  readonly kind: 'grid';
  readonly columns: number;
  readonly rows: number;
  /** Cells with a finite value. */
  readonly cells: number;
  readonly min?: GridCell;
  readonly max?: GridCell;
}

/** One cell of a grid. @experimental */
export interface GridCell {
  readonly column: string;
  readonly row: string;
  readonly value: number;
  readonly text: string;
}

/** Prices over time (candlestick, OHLC). @experimental */
export interface PricesFacts {
  readonly kind: 'prices';
  readonly points: number;
  readonly first?: { readonly x: string; readonly open: Valued };
  readonly last?: { readonly x: string; readonly close: Valued };
  /** `(last close − first open) / first open`. */
  readonly change?: number;
  readonly high?: { readonly x: string; readonly value: Valued };
  readonly low?: { readonly x: string; readonly value: Valued };
}

/** One value and its reference (indicators). @experimental */
export interface ValueFacts {
  readonly kind: 'value';
  readonly value: Valued;
  readonly reference?: Valued;
  /** `(value − reference) / |reference|`. */
  readonly change?: number;
}

/** What a trace shows, by the kind of its insight. @experimental */
export type TraceFacts =
  SeriesFacts | SharesFacts | BoxesFacts | BinsFacts | GridFacts | PricesFacts | ValueFacts;

/** A trace's facts, with what identifies it. @experimental */
export type TraceInsights = TraceFacts & {
  /** Index in `data`. */
  readonly trace: number;
  /** Plain-text name, as the legend and description call it. */
  readonly name: string;
  readonly type: string;
};

const valued = (value: number, format: (v: number) => string): Valued => ({
  value,
  text: format(value),
});

const ratio = (to: number, from: number): number | undefined =>
  from !== 0 && Number.isFinite(to) && Number.isFinite(from)
    ? (to - from) / Math.abs(from)
    : undefined;

function seriesFacts(s: SeriesInsight): SeriesFacts {
  const points: number[] = [];
  let increasing = true;
  let sum = 0;
  for (let i = 0; i < s.length; i++) {
    const x = s.x[i]!;
    const y = s.y[i]!;
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (points.length > 0 && x < s.x[points[points.length - 1]!]!) increasing = false;
    points.push(i);
    sum += y;
  }
  if (points.length === 0) return { kind: 'series', points: 0 };
  const point = (i: number): SeriesPoint => ({
    index: i,
    x: s.x[i]!,
    xText: s.formatX(s.x[i]!),
    y: s.y[i]!,
    yText: s.formatY(s.y[i]!),
  });
  let min = points[0]!;
  let max = min;
  for (const i of points) {
    if (s.y[i]! < s.y[min]!) min = i;
    if (s.y[i]! > s.y[max]!) max = i;
  }
  const base: SeriesFacts = {
    kind: 'series',
    points: points.length,
    min: point(min),
    max: point(max),
    mean: valued(sum / points.length, (v) => s.formatY(v)),
  };
  if (points.length < 2) return base;
  if (!s.joined && !increasing) {
    const r = correlation(s.x, s.y, points);
    return Number.isFinite(r) ? { ...base, correlation: r } : base;
  }
  const t = trend(s.y, points);
  const change = ratio(s.y[t.last]!, s.y[t.first]!);
  return {
    ...base,
    trend: {
      direction: t.direction,
      first: point(t.first),
      last: point(t.last),
      ...(change !== undefined ? { change } : {}),
    },
  };
}

function sharesFacts(s: SharesInsight): SharesFacts {
  const shown: number[] = [];
  let sum = 0;
  let negative = false;
  for (let i = 0; i < s.length; i++) {
    const v = s.values[i]!;
    if (!Number.isFinite(v) || s.skip?.(i) === true) continue;
    shown.push(i);
    sum += v;
    if (v < 0) negative = true;
  }
  const total = s.total ?? sum;
  const order = [...shown].sort((a, b) => s.values[b]! - s.values[a]! || a - b);
  return {
    kind: 'shares',
    part: s.part,
    count: shown.length,
    total: valued(total, (v) => s.formatValue(v)),
    parts: order.slice(0, MAX_LISTED_PARTS).map((i) => ({
      index: i,
      label: s.label(i),
      value: s.values[i]!,
      text: s.formatValue(s.values[i]!),
      ...(!negative && total > 0 ? { share: s.values[i]! / total } : {}),
    })),
  };
}

function boxesFacts(b: BoxesInsight): BoxesFacts {
  const f = (v: number): string => b.formatValue(v);
  const boxes: BoxesFacts['boxes'][number][] = [];
  for (let i = 0; i < b.length; i++) {
    if (!Number.isFinite(b.median[i]!)) continue;
    boxes.push({
      label: b.label(i),
      min: valued(b.min[i]!, f),
      q1: valued(b.q1[i]!, f),
      median: valued(b.median[i]!, f),
      q3: valued(b.q3[i]!, f),
      max: valued(b.max[i]!, f),
    });
  }
  return { kind: 'boxes', boxes };
}

function binsFacts(b: BinsInsight): BinsFacts {
  let mode = -1;
  let total = 0;
  let negative = false;
  for (let i = 0; i < b.length; i++) {
    const v = b.values[i]!;
    if (!Number.isFinite(v)) continue;
    total += v;
    if (v < 0) negative = true;
    if (mode < 0 || v > b.values[mode]!) mode = i;
  }
  const pos = (v: number): string => b.formatPosition(v);
  const out: BinsFacts = { kind: 'bins', bins: b.length, total };
  if (mode < 0) return out;
  const q = negative || b.length < 3 ? undefined : binQuantiles(b);
  const skew = q && q[2] > q[0] ? (q[2] + q[0] - 2 * q[1]) / (q[2] - q[0]) : undefined;
  return {
    ...out,
    mode: {
      start: valued(b.start[mode]!, pos),
      end: valued(b.end[mode]!, pos),
      count: valued(b.values[mode]!, (v) => b.formatValue(v)),
    },
    ...(q ? { quartiles: [valued(q[0], pos), valued(q[1], pos), valued(q[2], pos)] as const } : {}),
    ...(skew !== undefined ? { skew } : {}),
  };
}

function gridFacts(g: GridInsight): GridFacts {
  let cells = 0;
  let min = -1;
  let max = -1;
  const n = Math.min(g.z.length, g.nx * g.ny);
  for (let c = 0; c < n; c++) {
    const v = g.z[c]!;
    if (!Number.isFinite(v)) continue;
    cells++;
    if (min < 0 || v < g.z[min]!) min = c;
    if (max < 0 || v > g.z[max]!) max = c;
  }
  const cell = (c: number): GridCell => ({
    column: g.xText(c % g.nx),
    row: g.yText(Math.floor(c / g.nx)),
    value: g.z[c]!,
    text: g.formatValue(g.z[c]!),
  });
  return {
    kind: 'grid',
    columns: g.nx,
    rows: g.ny,
    cells,
    ...(min >= 0 ? { min: cell(min), max: cell(max) } : {}),
  };
}

function pricesFacts(p: PricesInsight): PricesFacts {
  const idx: number[] = [];
  for (let k = 0; k < p.points.length; k++) {
    const i = p.points[k]!;
    if (Number.isFinite(p.open[i]!) && Number.isFinite(p.close[i]!)) idx.push(i);
  }
  if (idx.length === 0) return { kind: 'prices', points: 0 };
  const fy = (v: number): string => p.formatY(v);
  const fx = (i: number): string => p.formatX(p.x[i]!);
  let high = idx[0]!;
  let low = high;
  for (const i of idx) {
    if (p.high[i]! > p.high[high]!) high = i;
    if (p.low[i]! < p.low[low]!) low = i;
  }
  const first = idx[0]!;
  const last = idx[idx.length - 1]!;
  const change = ratio(p.close[last]!, p.open[first]!);
  return {
    kind: 'prices',
    points: idx.length,
    first: { x: fx(first), open: valued(p.open[first]!, fy) },
    last: { x: fx(last), close: valued(p.close[last]!, fy) },
    ...(change !== undefined ? { change } : {}),
    high: { x: fx(high), value: valued(p.high[high]!, fy) },
    low: { x: fx(low), value: valued(p.low[low]!, fy) },
  };
}

function valueFacts(v: ValueInsight): ValueFacts {
  const f = (x: number): string => v.formatValue(x);
  if (v.reference === undefined || !Number.isFinite(v.reference)) {
    return { kind: 'value', value: valued(v.value, f) };
  }
  const change = ratio(v.value, v.reference);
  return {
    kind: 'value',
    value: valued(v.value, f),
    reference: valued(v.reference, f),
    ...(change !== undefined ? { change } : {}),
  };
}

/** The facts of one trace's insight. */
export function traceFacts(insight: TraceInsight): TraceFacts {
  switch (insight.kind) {
    case 'series':
      return seriesFacts(insight);
    case 'shares':
      return sharesFacts(insight);
    case 'boxes':
      return boxesFacts(insight);
    case 'bins':
      return binsFacts(insight);
    case 'grid':
      return gridFacts(insight);
    case 'prices':
      return pricesFacts(insight);
    case 'value':
      return valueFacts(insight);
  }
}

/** What is in view (V3-AG8): ranges, hidden traces, selections and the hovered points. @experimental */
export interface ChartView {
  /** Cartesian axes with the range they show (linear coordinates) and its text. */
  readonly axes: readonly {
    readonly id: string;
    readonly type: string;
    readonly title?: string;
    readonly range: readonly [number, number];
    readonly rangeText: readonly [string, string];
  }[];
  /** Traces hidden from the legend (`visible: 'legendonly'`). */
  readonly hiddenTraces: readonly { readonly trace: number; readonly name: string }[];
  /** Selected point indices, by trace, for traces with a selection. */
  readonly selected: readonly { readonly trace: number; readonly points: readonly number[] }[];
  /** Points hovered now (by the pointer, the keyboard or `chart.hover()`). */
  readonly hovered: readonly HoveredPoint[];
}

/** A hovered point. Values are the data's own (numbers, dates as strings, categories). @experimental */
export interface HoveredPoint {
  readonly trace: number;
  readonly point: number | readonly [number, number];
  readonly x?: unknown;
  readonly y?: unknown;
  readonly z?: unknown;
}

/** {@link Chart.insights}: what each shown trace says, and the current view. @experimental */
export interface ChartInsights {
  readonly traces: readonly TraceInsights[];
  readonly view: ChartView;
}
