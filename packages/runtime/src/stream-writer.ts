/**
 * Streaming as a first-class API (backlog V3-S2): {@link streamTrace} gives a writer for one trace
 * that takes points one at a time or in batches, from code or from a live source, and turns them
 * into at most one `extendTraces` per animation frame.
 *
 * - **Coalescing and back-pressure.** Points are buffered until the next frame and then appended
 *   in one call, with typed arrays for numeric columns (they grow in place, see `spliceArray`).
 *   While an append is still drawing, new points keep buffering; they go out together when it
 *   resolves. A source that sends 10 000 messages a second costs one upload per frame.
 * - **A ring buffer.** `maxPoints` keeps the last points of every column (`extendTraces`'
 *   rolling window); streaming-aware traces (scatter, candlestick, OHLC) upload only the ends.
 * - **Axes that follow.** `window` slides x, and `windows` sets x and y separately. Each axis can
 *   slide to the latest point or grow to include each batch, in the same frame as the append.
 * - **Sources.** {@link TraceStream.pipe} reads an async iterable, a `WebSocket` or an
 *   `EventSource` (messages parsed as JSON by default), and stops on `close()`.
 * - **Live announcements.** `announce` adds a polite live region that reports the newest point at
 *   most every `interval` ms (15 s by default), so a screen reader is told the stream moves without
 *   being flooded. The chart's own description is throttled separately (`a11y/mirror.ts`).
 */
import { exportChartState, type Chart } from './chart.ts';
import type { ChartDescription } from './a11y/describe.ts';
import { VISUALLY_HIDDEN } from './a11y/text.ts';

/** One point: attribute string → value (`{ x, y }`, `{ x, open, high, low, close }`, …). */
export type StreamPoint = Readonly<Record<string, unknown>>;

/** Several points as columns: attribute string → values, all the same length. */
export type StreamColumns = Readonly<Record<string, ArrayLike<unknown>>>;

/** Options of {@link streamTrace}. */
export interface TraceStreamOptions {
  /** Keep only the last this many points (a rolling window). Default: keep everything. */
  maxPoints?: number;
  /** Slide x to the newest sample with this numeric width (ms on date axes). */
  window?: number;
  /**
   * Follow appends on x and/or y with a numeric width (ms on date axes, linearized units
   * on other scales) or `'grow'` to keep the current extent and include each batch.
   * `windows.x` takes precedence over `window`. Omitted axes keep their usual layout behavior.
   */
  windows?: { x?: number | 'grow'; y?: number | 'grow' };
  /**
   * Announce the newest point in a polite live region, at most once per `interval` ms (default
   * 15 000). `true` uses the default; `format` turns a point into the announced text.
   */
  announce?: boolean | { interval?: number; format?: (point: StreamPoint) => string };
  /** Schedules a flush (tests). Default: `requestAnimationFrame`, else a 16 ms timeout. */
  schedule?: (flush: () => void) => void;
}

/** Messages from a source: one point, several points, or columns. */
export type StreamMessage = StreamPoint | readonly StreamPoint[] | StreamColumns;

/** A `WebSocket`-like or `EventSource`-like source: it dispatches `message` events with `data`. */
export interface MessageSource {
  /** Called once by {@link TraceStream.pipe} to start listening. */
  addEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
  /** Called by {@link StreamSubscription.stop} and {@link TraceStream.close}. */
  removeEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
}

/** Options of {@link TraceStream.pipe}. */
export interface PipeOptions {
  /** Turns a message into points. Default: JSON-parse strings, pass objects through. */
  parse?: (data: unknown) => StreamMessage | undefined;
}

/** A source being read; `stop()` stops reading it (the stream stays open). */
export interface StreamSubscription {
  /** Stop reading the source; points already buffered are still appended. */
  stop(): void;
  /** Settles when an async iterable ends (or fails); never for event sources. */
  readonly done: Promise<void>;
}

/** The writer {@link streamTrace} returns. */
export interface TraceStream {
  /** The trace index written to. */
  readonly trace: number;
  /** Points buffered for the next frame. */
  readonly pending: number;
  /** Points appended so far. */
  readonly written: number;
  /** Whether {@link close} was called (or the chart was destroyed). */
  readonly closed: boolean;
  /** Add one point (appended on the next frame). */
  push(point: StreamPoint): void;
  /** Add several points, as an array of points or as columns. */
  write(points: readonly StreamPoint[] | StreamColumns): void;
  /** Append what is buffered now; resolves once it is drawn. */
  flush(): Promise<Chart>;
  /** Flush buffered samples and refresh the chart's accessible summary immediately. */
  refreshSummary(): Promise<ChartDescription | undefined>;
  /**
   * Read points from an async iterable, a `WebSocket` or an `EventSource`. Every message goes
   * through `parse` (by default JSON for strings, objects as they are).
   */
  pipe(source: AsyncIterable<unknown> | MessageSource, options?: PipeOptions): StreamSubscription;
  /** Append what is buffered, stop every source and the announcements. */
  close(): Promise<Chart>;
}

const DEFAULT_ANNOUNCE_MS = 15_000;

function defaultSchedule(flush: () => void): void {
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => flush());
  else setTimeout(flush, 16);
}

function isColumns(value: StreamMessage): value is StreamColumns {
  if (Array.isArray(value)) return false;
  const first = Object.values(value)[0];
  return first !== undefined && typeof first === 'object' && first !== null && 'length' in first;
}

function defaultParse(data: unknown): StreamMessage | undefined {
  if (typeof data === 'string') {
    try {
      return JSON.parse(data) as StreamMessage;
    } catch {
      return undefined;
    }
  }
  return typeof data === 'object' && data !== null ? (data as StreamMessage) : undefined;
}

function formatPoint(point: StreamPoint): string {
  return Object.entries(point)
    .map(([key, value]) => `${key} ${String(value)}`)
    .join(', ');
}

/** Columns of the buffer: numbers go to a growable float array, anything else to a plain one. */
class Column {
  #numbers: Float64Array | null = new Float64Array(64);
  #values: unknown[] | null = null;
  length = 0;

  push(value: unknown): void {
    if (this.#numbers && typeof value === 'number') {
      if (this.length === this.#numbers.length) {
        const grown = new Float64Array(this.#numbers.length * 2);
        grown.set(this.#numbers);
        this.#numbers = grown;
      }
      this.#numbers[this.length++] = value;
      return;
    }
    if (this.#numbers) {
      this.#values = Array.from(this.#numbers.subarray(0, this.length));
      this.#numbers = null;
    }
    this.#values!.push(value);
    this.length++;
  }

  /** The values so far (a copy), and an empty column for what comes next. */
  take(): ArrayLike<unknown> {
    const out = this.#numbers ? this.#numbers.slice(0, this.length) : this.#values!;
    this.#numbers = new Float64Array(64);
    this.#values = null;
    this.length = 0;
    return out;
  }
}

/**
 * A writer that streams points into trace `index` of `chart` (see the module comment).
 *
 * ```ts
 * const stream = streamTrace(chart, 0, { maxPoints: 10_000, window: 60_000 });
 * stream.pipe(new WebSocket('wss://example.com/ticks'));
 * button.onclick = () => stream.close();
 * ```
 */
export function streamTrace(
  chart: Chart,
  index: number,
  options: TraceStreamOptions = {},
): TraceStream {
  const schedule = options.schedule ?? defaultSchedule;
  const columns = new Map<string, Column>();
  let pending = 0;
  let written = 0;
  let closed = false;
  let scheduled = false;
  let inFlight: Promise<Chart> | null = null;
  let last: StreamPoint | undefined;
  const subscriptions = new Set<StreamSubscription>();
  const announcer = createAnnouncer(chart, options.announce);

  function add(point: StreamPoint): void {
    const keys = Object.keys(point);
    if (columns.size === 0) for (const key of keys) columns.set(key, new Column());
    if (keys.length !== columns.size || keys.some((k) => !columns.has(k))) {
      throw new Error(
        `[holochart] streamTrace: every point needs the same keys (${[...columns.keys()].join(', ')}); got ${keys.join(', ')}.`,
      );
    }
    for (const key of keys) columns.get(key)!.push(point[key]);
    pending++;
    last = point;
  }

  function addColumns(input: StreamColumns): void {
    const keys = Object.keys(input);
    const n = keys.length > 0 ? input[keys[0]!]!.length : 0;
    if (keys.some((k) => input[k]!.length !== n)) {
      throw new Error('[holochart] streamTrace: columns must have the same length.');
    }
    for (let i = 0; i < n; i++) {
      const point: Record<string, unknown> = {};
      for (const key of keys) point[key] = input[key]![i];
      add(point);
    }
  }

  function request(): void {
    if (scheduled || closed || pending === 0) return;
    scheduled = true;
    schedule(() => {
      scheduled = false;
      void send().catch(() => undefined);
    });
  }

  function send(): Promise<Chart> {
    if (inFlight) return inFlight.then(() => send());
    if (pending === 0 || chart.destroyed) return Promise.resolve(chart);
    const update: Record<string, ArrayLike<unknown>[]> = {};
    for (const [key, column] of columns) update[key] = [column.take()];
    const count = pending;
    const newest = last;
    pending = 0;
    const append = chart.extendTraces(update, [index], options.maxPoints);
    // Same tick: the range change joins the append's pipeline run (one frame, never out of step).
    const range = followRange(chart, index, options, update);
    if (range) void chart.relayout(range).catch(() => undefined);
    inFlight = append.then(
      (c) => {
        written += count;
        inFlight = null;
        if (newest) announcer?.note(newest);
        request();
        return c;
      },
      (error: unknown) => {
        inFlight = null;
        // The failed batch is lost, but points buffered behind it still go out.
        request();
        throw error;
      },
    );
    return inFlight;
  }

  function stopReading(): void {
    closed = true;
    offDestroy();
    for (const s of [...subscriptions]) s.stop();
    subscriptions.clear();
    announcer?.dispose();
  }

  // A destroyed chart never draws again: stop listening and drop what is buffered.
  const offDestroy = chart.once('destroy', () => {
    stopReading();
    columns.clear();
    pending = 0;
  });

  const stream: TraceStream = {
    trace: index,
    get pending() {
      return pending;
    },
    get written() {
      return written;
    },
    get closed() {
      return closed || chart.destroyed;
    },
    push(point) {
      if (closed) return;
      add(point);
      request();
    },
    write(points) {
      if (closed) return;
      if (Array.isArray(points)) for (const p of points as readonly StreamPoint[]) add(p);
      else addColumns(points as StreamColumns);
      request();
    },
    flush: () => send(),
    async refreshSummary() {
      await send();
      const description = await chart.describe();
      if (description) exportChartState(chart)?.a11y?.update(description);
      return description;
    },
    pipe(source, pipeOptions = {}) {
      const parse = pipeOptions.parse ?? defaultParse;
      const take = (message: StreamMessage | undefined): void => {
        if (message === undefined || closed) return;
        if (Array.isArray(message)) stream.write(message as readonly StreamPoint[]);
        else if (isColumns(message as StreamMessage)) stream.write(message as StreamColumns);
        else stream.push(message as StreamPoint);
      };
      let subscription: StreamSubscription;
      if (Symbol.asyncIterator in source) {
        let stopped = false;
        const iterator = (source as AsyncIterable<unknown>)[Symbol.asyncIterator]();
        const done = (async () => {
          while (!stopped && !closed) {
            const next = await iterator.next();
            if (next.done || stopped) break;
            take(parse(next.value));
          }
        })().finally(() => subscriptions.delete(subscription));
        subscription = {
          done,
          stop() {
            stopped = true;
            // The reader is gone: how the source closes is no longer anyone's to handle.
            iterator.return?.()?.catch(() => undefined);
          },
        };
      } else {
        const events = source as MessageSource;
        const listener = (event: { data: unknown }): void => take(parse(event.data));
        events.addEventListener('message', listener);
        subscription = {
          done: new Promise<void>(() => undefined),
          stop() {
            events.removeEventListener('message', listener);
            subscriptions.delete(subscription);
          },
        };
      }
      subscriptions.add(subscription);
      return subscription;
    },
    close() {
      if (!closed) stopReading();
      // Points pushed before close still go out.
      return send();
    },
  };
  return stream;
}

/** Update both followed ranges together so the append draws only the final view. */
function followRange(
  chart: Chart,
  index: number,
  { window, windows }: TraceStreamOptions,
  update: Record<string, ArrayLike<unknown>[]>,
): Record<string, unknown> | undefined {
  if (window == null && !windows) return;
  const ranges: Record<string, unknown> = {};
  for (const key of ['x', 'y'] as const) {
    const setting = windows?.[key];
    const mode = setting ?? (key === 'x' ? window : undefined);
    const values = update[key]?.[0];
    if (!values?.length) continue;
    if (mode !== 'grow' && (typeof mode !== 'number' || !Number.isFinite(mode) || mode <= 0))
      continue;
    const ref = chart.data[index]?.[`${key}axis`] ?? chart.fullData[index]?.[`${key}axis`];
    const axis = chart.axes.get(typeof ref === 'string' ? ref : key);
    if (!axis) continue;
    const { name, scale } = axis;
    let [first, last] = scale.range;
    let fixed = false;
    const input = chart.layout[name] as
      { range?: readonly unknown[]; autorange?: unknown } | undefined;
    // relayout applies its input synchronously. A previous writer may have updated the range
    // in this tick, even though the solved axis still describes the frame before it.
    if (input?.range && (input.autorange === false || input.autorange === undefined)) {
      const a = scale.r2l(input.range[0]);
      const b = scale.r2l(input.range[1]);
      if (Number.isFinite(a) && Number.isFinite(b)) {
        [first, last] = [a, b];
        fixed = true;
      }
    }
    const reversed = setting !== undefined && first > last;
    let lo: number;
    let hi: number;
    if (mode === 'grow') {
      lo = Infinity;
      hi = -Infinity;
      for (let i = 0; i < values.length; i++) {
        const value = scale.d2l(values[i]);
        if (!Number.isFinite(value)) continue;
        lo = Math.min(lo, value);
        hi = Math.max(hi, value);
      }
      if (lo === Infinity) continue;
      const min = Math.min(first, last);
      const max = Math.max(first, last);
      if (fixed && lo >= min && hi <= max) continue;
      lo = Math.min(lo, min);
      hi = Math.max(hi, max);
    } else {
      hi = scale.d2l(values[values.length - 1]);
      if (!Number.isFinite(hi)) continue;
      lo = hi - mode;
    }
    const a = scale.l2r(lo);
    const b = scale.l2r(hi);
    ranges[`${name}.range`] = reversed ? [b, a] : [a, b];
  }
  return Object.keys(ranges).length ? ranges : undefined;
}

/** A polite live region on the chart that reports the newest point, rate-limited. */
function createAnnouncer(
  chart: Chart,
  option: TraceStreamOptions['announce'],
): { note(point: StreamPoint): void; dispose(): void } | undefined {
  if (!option || typeof document === 'undefined') return undefined;
  const settings = option === true ? {} : option;
  const interval = settings.interval ?? DEFAULT_ANNOUNCE_MS;
  const format = settings.format ?? formatPoint;
  const region = document.createElement('div');
  region.setAttribute('aria-live', 'polite');
  region.setAttribute('role', 'status');
  region.dataset['holochartStream'] = '';
  region.style.cssText = VISUALLY_HIDDEN;
  chart.element.appendChild(region);
  let lastAt = -Infinity;
  return {
    note(point) {
      const now = Date.now();
      if (now - lastAt < interval) return;
      lastAt = now;
      region.textContent = format(point);
    },
    dispose() {
      region.remove();
    },
  };
}
