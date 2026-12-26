/**
 * `scatter` renderer (plan E9.1–E9.4, E9.7, E22.1). A trace draws at most six GPU primitives,
 * whatever its size (plan §3 principle 6): one batched fill, x and y error bars (a line set + a
 * cap marker set each), one polyline set, one instanced marker set and one batched text set. They
 * are updated in place per the runtime's plan: `style` edits touch only style buffers, `selection`
 * restyles markers, and zoom/pan (`transform`) only sets uniforms — except for spline and
 * decimated lines (and spline fills), whose geometry is rebuilt when the zoom changes the axis
 * scales enough to matter.
 */
import {
  createTickFormatter,
  isArrayLike,
  localeOf,
  mayContainRichText,
  type FullTrace,
} from '@mk7s/holochart-core';
import {
  createLazyFillPrimitive,
  createMarkers,
  createTextPrimitive,
  LinePrimitive,
  type LazyFillPrimitive,
  type DataTransform,
  type MarkerData,
  type MarkerPatch,
  type MarkerSet,
  type Primitive,
  type RGBA,
  TEXT_DEFAULT_FONT,
  type TextFont,
  type TextFontWeight,
  type TextLabel,
  type TextPrimitive,
} from '@mk7s/holochart-render';
import {
  formatTemplate,
  type AxisInfo,
  type ComponentPointerEvent,
  type TemplateContext,
  type TraceAppend,
  type TracePlotContext,
  type TraceRenderer,
  type TraceUpdatePlan,
  type TraceView,
} from '@mk7s/holochart-runtime';
import { toRGBA } from '@mk7s/holochart-core';
import type { ErrorBarLayer } from '../shared/error-bars/index.ts';
import { lazyCode } from '../shared/lazy-code.ts';
import { traceRenderOrder } from '../shared/render-order.ts';
import {
  cartesianLinkAt,
  fadeRuns,
  handleLinkPointer,
  hasLink,
  richLabel,
  type RichLabel,
} from '../shared/rich-text.ts';
import { drawnSeries, type ScatterCalc } from './calc.ts';
import type { LineLod, LodView, LodWindow } from './line-lod.ts';
import { windowChange } from './stream-window.ts';
import type { TraceFill } from './fill-trace.ts';
import { scatterArrows } from './arrows-loader.ts';
import { errorBarCode } from '../shared/error-bars/loader.ts';
import { scatterFill } from './fill-loader.ts';
import { hasLines, hasMarkers, hasText } from './defaults.ts';
import {
  buildLinePath,
  needsRebuild,
  pathDependsOnScale,
  type LinePathOptions,
  type LineShape,
} from './line-path.ts';
import { scatterOffLog } from './off-log-loader.ts';
import type { LinePathStream } from './line-stream.ts';
import { aggregateMode, MarkerDensity } from './density-loader.ts';
import { lineStyle, markerStyle, traceOpacity } from './style.ts';
import { plainText } from '../shared/plain-text.ts';
import { lineCount, textPlacement, TEXT_LINE_HEIGHT } from './text-position.ts';

export { markerStyle } from './style.ts';

/**
 * Draw order within a trace (added to the trace's render order): fills under the error bars,
 * error bars under the line, the line under the markers, text on top — Plotly's layer order inside
 * a scatter trace group. A `tonext*` fill draws in the previous trace's group, above that trace's
 * own fill (`nextFill`), so the previous trace's line stays on top of it, as in Plotly.
 */
const LAYER = {
  fill: 0.05,
  nextFill: 0.06,
  errorBars: 0.1,
  line: 0.2,
  markers: 0.3,
  text: 0.4,
} as const;

export { traceRenderOrder };

// ---- Level of detail (E16.2) ------------------------------------------------------------------

/**
 * Lines with at least this many points draw through the min/max pyramid of `line-lod.ts`, which
 * loads on first use: a pan or zoom then re-reads only the entries in view instead of the whole
 * trace, and only the view (plus a margin) is uploaded.
 */
export const LOD_MIN_POINTS = 100_000;

/** The pyramid code. */
const lodCode = /* @__PURE__ */ lazyCode(() => import('./line-lod.ts'));

/**
 * Whether the line of `ctx` draws through the pyramid: `line.simplify` (default on), enough
 * points, a straight or step `line.shape`, a solid line (a dash pattern would restart at the
 * window's edge), not stacked.
 */
function wantsLod(ctx: TracePlotContext<ScatterCalc>): boolean {
  const line = (ctx.trace['line'] ?? {}) as FullLineShape & { dash?: unknown };
  return (
    ctx.calc.length >= LOD_MIN_POINTS &&
    line.simplify !== false &&
    line.shape !== 'spline' &&
    (line.dash === undefined || line.dash === 'solid') &&
    ctx.calc.stack === undefined &&
    !ctx.calc.offLog &&
    ctx.xaxis !== undefined
  );
}

/** The visible x range (linear) and the x scale of `ctx`. */
function lodView(ctx: TracePlotContext<ScatterCalc>): LodView {
  const [a, b] = ctx.xaxis!.scale.range;
  return { lo: Math.min(a, b), hi: Math.max(a, b), scaleX: ctx.transform.scaleX };
}

/** A line primitive with a `ready` promise (awaited by `chart.ready`) while the pyramid loads. */
type LodLine = LinePrimitive & { ready?: Promise<void> };

// ---- Lines ------------------------------------------------------------------------------------

interface FullLineShape {
  shape?: unknown;
  smoothing?: unknown;
  simplify?: unknown;
}

function lineOptions(trace: FullTrace, t: Readonly<DataTransform>) {
  const line = (trace['line'] ?? {}) as FullLineShape;
  return {
    shape: (typeof line.shape === 'string' ? line.shape : 'linear') as LineShape,
    smoothing: typeof line.smoothing === 'number' ? line.smoothing : 1,
    simplify: line.simplify !== false,
    connectgaps: trace['connectgaps'] === true,
    scaleX: Math.abs(t.scaleX),
    scaleY: Math.abs(t.scaleY),
  };
}

// ---- Text -------------------------------------------------------------------------------------

interface FullTextfont {
  family?: unknown;
  size?: unknown;
  color?: unknown;
  weight?: unknown;
  style?: unknown;
}

function valueAt(v: unknown, i: number): unknown {
  if (typeof v === 'string' || !isArrayLike(v)) return v;
  return (v as ArrayLike<unknown>)[i];
}

/** The data value of point `i` along `letter` (given, or implicit `x0 + i·dx`). */
export function dataValue(trace: FullTrace, letter: 'x' | 'y', i: number): unknown {
  const values = trace[letter];
  if (isArrayLike(values)) return (values as ArrayLike<unknown>)[i];
  const start = trace[`${letter}0`];
  const step = Number(trace[`d${letter}`] ?? 1);
  return typeof start === 'number' ? start + i * step : start;
}

/** Lazily created axis hover formatters (Plotly's `xLabel` / `yLabel` for `%{x}` / `%{y}`). */
function axisLabeler(axis: AxisInfo | undefined): ((l: number) => string | undefined) | undefined {
  if (!axis) return undefined;
  let format: ((l: number) => string) | undefined;
  return (l) => {
    if (!Number.isFinite(l)) return undefined;
    if (!format) {
      const formatter = createTickFormatter(axis.scale, axis.full);
      format = (v) => formatter.label(v, true).text;
    }
    return format(l);
  };
}

/**
 * Template context of point `i` for the runtime's shared formatter (the same one hover labels
 * use): `%{x}` / `%{y}` are axis-formatted unless given a format, `%{text}`, `%{customdata[0]}`,
 * `%{pointNumber}`, and any per-point trace attribute (`%{marker.size}`).
 */
export function pointTemplateContext(
  trace: FullTrace,
  calc: ScatterCalc,
  i: number,
  template: string,
  labelers: { x?: ((l: number) => string | undefined) | undefined; y?: typeof labelers.x },
): TemplateContext {
  const labels: Record<string, string | undefined> = {};
  // A grouped point shows its own position, not the one it is drawn at (Plotly).
  const own = calc.group?.raw ?? calc;
  // Formatting axis labels is not free: only when the template uses the bare variable.
  if (labelers.x && /%\{\s*x\s*\}/.test(template)) labels['x'] = labelers.x(own.x[i]!);
  if (labelers.y && /%\{\s*y\s*\}/.test(template)) labels['y'] = labelers.y(own.y[i]!);
  return {
    labels,
    values: {
      x: dataValue(trace, 'x', i),
      y: dataValue(trace, 'y', i),
      text: valueAt(trace['text'], i),
      customdata: valueAt(trace['customdata'], i),
      pointNumber: i,
    },
    fullData: trace,
    data: trace._input,
    pointIndex: i,
  };
}

/**
 * Text labels for `mode` `text`, one per point with non-empty text (`texttemplate` over `text`),
 * placed like Plotly's `textPointPosition` around the marker. Pseudo-HTML (E2.10) becomes styled
 * runs; as in Plotly's SVG text, raw newlines are spaces and only `<br>` breaks lines.
 */
export function textLabels(
  trace: FullTrace,
  calc: ScatterCalc,
  axes: { x?: AxisInfo | undefined; y?: AxisInfo | undefined },
  selectedPoints?: readonly number[] | null,
): TextLabel[] {
  const labels: TextLabel[] = [];
  const font = (trace['textfont'] ?? {}) as FullTextfont;
  const text = trace['text'];
  const template = trace['texttemplate'];
  const position = trace['textposition'];
  const locale = localeOf((axes.x ?? axes.y)?.full);
  const opacity = traceOpacity(trace);
  const markers = hasMarkers(trace['mode']);
  const sizes = calc.markerSize;
  const selected = selectedPoints ? new Set(selectedPoints) : undefined;
  const selColor = (trace['selected'] as { textfont?: { color?: unknown } } | undefined)?.textfont
    ?.color;
  const unselColor = (trace['unselected'] as { textfont?: { color?: unknown } } | undefined)
    ?.textfont?.color;
  const labelers = { x: axisLabeler(axes.x), y: axisLabeler(axes.y) };
  let fixedColor: RGBA | undefined;
  for (let i = 0; i < calc.length; i++) {
    const x = calc.x[i]!;
    const y = calc.y[i]!;
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const tpl = valueAt(template, i);
    let raw: string;
    if (typeof tpl === 'string' && tpl !== '') {
      // texttemplate drops unknown variables (hovertemplate keeps them visible).
      raw = formatTemplate(tpl, pointTemplateContext(trace, calc, i, tpl, labelers), {
        fallback: '',
        locale,
      });
    } else {
      const t = valueAt(text, i);
      raw = t === undefined || t === null ? '' : String(t);
    }
    if (raw === '') continue;
    const size = Number(valueAt(font.size, i)) || 12;
    const family = valueAt(font.family, i);
    const labelFont: Partial<TextFont> = {
      ...(typeof family === 'string' ? { family } : {}),
      size,
      ...(font.weight !== undefined ? { weight: font.weight as TextFontWeight } : {}),
      ...(font.style === 'italic' ? { style: 'italic' as const } : {}),
    };
    // Plain strings keep the plain-text path (and label objects) exactly as before rich text.
    let rich: RichLabel | undefined;
    let richFont: TextFont | undefined;
    if (mayContainRichText(raw)) {
      const base: TextFont = { ...TEXT_DEFAULT_FONT, ...labelFont };
      rich = richLabel(raw, base, 'space');
      if (rich && !rich.runs && rich.font !== base) richFont = rich.font;
    }
    const s = rich ? rich.text : plainText(raw);
    const radius = markers ? (typeof sizes === 'number' ? sizes : (sizes[i] ?? 0)) / 2 : 0;
    const pos = valueAt(position, i);
    const placement = textPlacement(
      typeof pos === 'string' ? pos : 'middle center',
      size,
      radius,
      rich ? rich.lineCount : lineCount(s),
    );
    let colorIn = valueAt(font.color, i);
    if (selected) {
      const override = selected.has(i) ? selColor : unselColor;
      if (typeof override === 'string') colorIn = override;
    }
    let color: RGBA;
    if (typeof font.color === 'string' && colorIn === font.color) {
      fixedColor ??= toRGBA(font.color) ?? [0, 0, 0, 1];
      color = fixedColor;
    } else {
      color = (typeof colorIn === 'string' ? toRGBA(colorIn) : null) ?? [0, 0, 0, 1];
    }
    // Plotly dims unselected text like markers when no unselected color is given.
    const dim = selected && !selected.has(i) && typeof unselColor !== 'string' ? 0.2 : 1;
    labels.push({
      text: s,
      x,
      y,
      ...placement,
      lineHeight: TEXT_LINE_HEIGHT,
      color: [color[0], color[1], color[2], color[3] * opacity * dim],
      // A label-wide style (`<b>…</b>`) is merged into the font; mixed styles become runs.
      font: richFont ?? labelFont,
      ...(rich?.runs ? { runs: fadeRuns(rich.runs, opacity * dim) } : {}),
    });
  }
  return labels;
}

// ---- Markers ----------------------------------------------------------------------------------

/** Marker positions with Plotly's `maxdisplayed`: an even stride of points, the rest hidden. */
function markerPositions(
  trace: FullTrace,
  calc: ScatterCalc,
): { x: Float64Array; y: Float64Array } {
  const max = (trace['marker'] as { maxdisplayed?: unknown } | undefined)?.maxdisplayed;
  if (typeof max !== 'number' || max <= 0 || calc.length <= max) return { x: calc.x, y: calc.y };
  const stride = Math.ceil(calc.length / max);
  const x = new Float64Array(calc.length).fill(NaN);
  const y = new Float64Array(calc.length).fill(NaN);
  for (let i = 0; i < calc.length; i += stride) {
    x[i] = calc.x[i]!;
    y[i] = calc.y[i]!;
  }
  return { x, y };
}

/** Whether `v` holds one value per point (as opposed to one value for all). */
function perPoint(v: unknown): v is ArrayLike<unknown> {
  return (
    typeof v === 'object' && v !== null && typeof (v as { length?: unknown }).length === 'number'
  );
}

function sliceOf<T>(v: T, a: number, b: number): T {
  if (!perPoint(v)) return v;
  if (ArrayBuffer.isView(v)) return (v as unknown as Float32Array).subarray(a, b) as T;
  return Array.prototype.slice.call(v, a, b) as T;
}

/**
 * Per-point colors are `Float32Array`s (4 per point); a single color is an RGBA tuple, which is an
 * array too but applies to every point.
 */
function sliceColor<T>(v: T, a: number, b: number): T {
  return v instanceof Float32Array ? (v.subarray(4 * a, 4 * b) as T) : v;
}

/** Marker data of points `[a, b)` for `MarkerSet.patch` (per-point fields sliced). */
function markerSlice(
  calc: ScatterCalc,
  style: Partial<MarkerData>,
  a: number,
  b: number,
): MarkerPatch {
  return {
    x: calc.x.subarray(a, b),
    y: calc.y.subarray(a, b),
    ...(style.size !== undefined ? { size: sliceOf(style.size, a, b) } : {}),
    ...(style.color !== undefined ? { color: sliceColor(style.color, a, b) } : {}),
    ...(style.colorValues ? { colorValues: sliceOf(style.colorValues, a, b) } : {}),
    ...(style.lineColor !== undefined ? { lineColor: sliceColor(style.lineColor, a, b) } : {}),
    ...(style.lineWidth !== undefined ? { lineWidth: sliceOf(style.lineWidth, a, b) } : {}),
    ...(style.symbol !== undefined ? { symbol: sliceOf(style.symbol, a, b) } : {}),
    ...(style.image != null ? { image: sliceOf(style.image, a, b) } : {}),
    ...(style.opacity !== undefined ? { opacity: sliceOf(style.opacity, a, b) } : {}),
    ...(style.angle !== undefined ? { angle: sliceOf(style.angle, a, b) } : {}),
  };
}

/** Hidden markers (NaN positions) for `n` instances. */
function hidden(n: number): MarkerPatch {
  const nan = new Float64Array(n).fill(NaN);
  return { x: nan, y: nan };
}

/**
 * `data` with `front` hidden instances before every point (room for prepends, E7.2): per-point
 * fields get neutral values there.
 */
function padFront(data: Partial<MarkerData>, front: number): Partial<MarkerData> {
  if (front === 0) return data;
  const out: Record<string, unknown> = { ...data };
  for (const [key, value] of Object.entries(data)) {
    const color = key === 'color' || key === 'lineColor';
    if (!perPoint(value) || key === 'nanColor' || key === 'colorscale' || key === 'origin')
      continue;
    // A single color (RGBA tuple) applies to every point: nothing to pad.
    if (color && !(value instanceof Float32Array)) continue;
    const stride = color ? 4 : 1;
    const src = value as ArrayLike<unknown>;
    if (ArrayBuffer.isView(src)) {
      const ctor = (src as unknown as Float64Array).constructor as Float64ArrayConstructor;
      const padded = new ctor(front * stride + src.length);
      if (key === 'x' || key === 'y' || key === 'colorValues') padded.fill(NaN, 0, front * stride);
      padded.set(src as unknown as Float64Array, front * stride);
      out[key] = padded;
    } else {
      const fill = key === 'x' || key === 'y' || key === 'colorValues' ? NaN : 0;
      out[key] = [...new Array<unknown>(front * stride).fill(fill), ...Array.from(src)];
    }
  }
  return out as Partial<MarkerData>;
}

// ---- View -------------------------------------------------------------------------------------

class ScatterView implements TraceView<ScatterCalc> {
  #fill: LazyFillPrimitive | undefined;
  /** The fill geometry the primitive holds (the memo returns the same object when unchanged). */
  #fillBuilt: TraceFill | undefined;
  /** The calc last drawn: a streamed calc (`appendOf`) of it can take the streaming path. */
  #drawn: ScatterCalc | undefined;
  #errors: { x?: ErrorBarLayer; y?: ErrorBarLayer } = {};
  #line: LodLine | undefined;
  /** The line's min/max pyramid (E16.2) when the line draws through it, and what it drew. */
  #lod: LineLod | undefined;
  #lodWindow: LodWindow | undefined;
  /** The context last drawn (the line is redrawn with it once the pyramid code loads). */
  #lineCtx: TracePlotContext<ScatterCalc> | undefined;
  /** The line's vertex path, kept incrementally while streaming (E7.2). */
  #path: LinePathStream | undefined;
  #pathOptions: LinePathOptions | undefined;
  /** Scales the line path was built for, when it depends on them (spline, decimation). */
  #lineScales: { scaleX: number; scaleY: number; spline: boolean } | undefined;
  /** Scales the arrows (markers and line ends, `arrows.ts`) were placed for, when there are any. */
  #arrowScales: string | undefined;
  #markers: MarkerSet | undefined;
  /**
   * Marker instances of points `[0, n)` are `[#markerHead, #markerHead + n)`; instances outside
   * are hidden. Streaming (E7.2) slides this window instead of rewriting every instance.
   */
  #markerHead = 0;
  /**
   * `marker.aggregate` (V3-S1): the markers drawn as point density. While it draws, the marker set
   * is hidden (or not created yet); it is created when `'auto'` switches to markers on zoom.
   */
  readonly #density = new MarkerDensity(() => {
    const latest = this.#lineCtx;
    if (!latest) return;
    this.#sync(latest);
    latest.invalidate();
  });
  #text: TextPrimitive | undefined;
  /** The context text was last drawn with, and its labels with links (E2.10), for pointers. */
  #textCtx: TracePlotContext<ScatterCalc> | undefined;
  #links: TextLabel[] = [];

  constructor(ctx: TracePlotContext<ScatterCalc>) {
    this.#sync(ctx);
  }

  /** Clicks on label links (`<a href>`) open them; hovering one shows a pointer cursor. */
  handlePointer(event: ComponentPointerEvent): boolean {
    const ctx = this.#textCtx;
    if (!this.#text || this.#links.length === 0 || !ctx) return false;
    const link = cartesianLinkAt(this.#links, ctx.transform, ctx.subplot, event.x, event.y);
    return handleLinkPointer(event, link);
  }

  update(ctx: TracePlotContext<ScatterCalc>, plan: TraceUpdatePlan): void {
    this.#lineCtx = ctx;
    const previous = this.#drawn;
    this.#drawn = ctx.calc;
    // `crossTraceCalc` makes the runtime drop `plan.append` (the calc may have been rewritten);
    // a calc that is exactly a streamed edit of the one drawn last can still stream.
    const streamed = ctx.calc.appendOf;
    const append =
      plan.append ??
      (streamed && previous !== undefined && streamed.previous === previous
        ? streamed.append
        : undefined);
    if (append && this.#append(ctx, append, previous)) {
      if (plan.transform) this.#setTransform(ctx);
      return;
    }
    if (plan.calc || plan.plot) {
      this.#sync(ctx);
      return;
    }
    if (plan.style || plan.selection) {
      // A symbol or size can move arrows and the line ends before them.
      if (this.#arrowScales || scatterArrows(ctx.trace)) return this.#sync(ctx);
      this.#restyle(ctx);
    }
    if (plan.transform) this.#setTransform(ctx);
  }

  /** Create, remove or refresh the fill (geometry only when it changed, see `traceFill`). */
  #syncFill(ctx: TracePlotContext<ScatterCalc>): void {
    const { trace, calc } = ctx;
    const t = ctx.transform;
    const axes = { x: ctx.xaxis, y: ctx.yaxis };
    const code = scatterFill();
    const fill = code?.traceFill(calc, trace, axes, {
      scaleX: Math.abs(t.scaleX),
      scaleY: Math.abs(t.scaleY),
    });
    const geometry = fill?.geometry;
    if (!geometry || !code) {
      this.#fill = this.#drop(ctx, this.#fill);
      this.#fillBuilt = undefined;
      return;
    }
    const style = code.fillStyle(trace, axes, ctx.fullLayout.plot_bgcolor);
    if (!this.#fill) {
      this.#fill = this.#add(
        ctx,
        createLazyFillPrimitive(ctx.primitives, { ...geometry, ...style }),
      );
    } else if (this.#fillBuilt !== fill) {
      this.#fill.update({ ...geometry, ...style });
    } else {
      this.#fill.update(style);
    }
    this.#fillBuilt = fill;
    const link = calc.link?.previous;
    this.#fill.object.renderOrder = link
      ? traceRenderOrder(link.trace, link.index) + LAYER.nextFill
      : traceRenderOrder(trace, ctx.index) + LAYER.fill;
  }

  /** Create, remove or refresh the error bar layers. */
  #syncErrorBars(ctx: TracePlotContext<ScatterCalc>, order: number): void {
    const { trace, calc } = ctx;
    const { code } = errorBarCode;
    for (const letter of ['x', 'y'] as const) {
      const bars = letter === 'x' ? calc.errorX : calc.errorY;
      let layer = this.#errors[letter];
      if (!code || !bars || bars.count === 0) {
        if (layer) this.#removeAll(ctx, layer.primitives);
        this.#errors[letter] = undefined;
        continue;
      }
      const data = { x: calc.x, y: calc.y, bars, style: code.errorBarStyle(trace, letter) };
      if (!layer) {
        layer = new code.ErrorBarLayer(ctx.primitives, data);
        for (const p of layer.primitives) ctx.add(p);
        this.#errors[letter] = layer;
      } else {
        layer.update(data);
      }
      layer.renderOrder = order + LAYER.errorBars;
    }
  }

  /**
   * Streaming update (E7.2): upload only what the added and removed points change — marker
   * instances at the ends of a sliding window, the line's vertex stream around the retained part
   * — instead of redrawing the trace. Error bars and text labels are refreshed whole (they are
   * rarely streamed). Returns false when the change needs a full sync (primitives to create or
   * remove, `maxdisplayed`, an active selection).
   */
  #append(
    ctx: TracePlotContext<ScatterCalc>,
    append: TraceAppend,
    previous: ScatterCalc | undefined,
  ): boolean {
    const { trace, calc } = ctx;
    const mode = trace['mode'];
    if (calc.length === 0 || (ctx.selectedPoints ?? null) !== null) return false;
    if (aggregateMode(trace) !== false || scatterArrows(trace)) return false;
    if (hasLines(mode) !== (this.#line !== undefined)) return false;
    if (hasMarkers(mode) !== (this.#markers !== undefined)) return false;
    if (hasText(mode) !== (this.#text !== undefined)) return false;
    const maxdisplayed = (trace['marker'] as { maxdisplayed?: unknown } | undefined)?.maxdisplayed;
    if (typeof maxdisplayed === 'number' && maxdisplayed > 0) return false;
    const change = windowChange(append);
    const order = traceRenderOrder(trace, ctx.index);

    // Fills are rebuilt whole on a streaming edit (their rings join every point).
    this.#syncFill(ctx);
    this.#syncErrorBars(ctx, order);

    const line = this.#line;
    // The pyramid rebuilds only its chunks at the edited ends; the window is re-read whole.
    const lodBefore = this.#lod !== undefined;
    if (line && (this.#lodOf(ctx) || lodBefore)) {
      line.update(this.#linePath(ctx));
    } else if (line) {
      const opts = lineOptions(trace, ctx.transform);
      const built = this.#lineScales;
      const stale =
        built !== undefined &&
        needsRebuild(built, { scaleX: opts.scaleX, scaleY: opts.scaleY }, { spline: built.spline });
      const link = calc.appendOf;
      const old = this.#pathOptions;
      if (!stale && old && link && link.previous === previous) {
        // Reconstruct the path state from the last drawn window once, on the first stream edit.
        if (!this.#path) {
          const series = drawnSeries(link.previous);
          this.#path = link.createLinePath();
          this.#path.rebuild(series.x, series.y, old);
        }
        const path = this.#path;
        const retain = path.edit(calc.x, calc.y, change);
        if (retain) link.spliceLine(line, path.x, path.y, retain);
        else line.update({ x: path.x, y: path.y });
        this.#noteLineScales(old, path.decimated);
      } else line.update(this.#linePath(ctx));
    }

    const markers = this.#markers;
    if (markers) {
      const style = markerStyle(trace, { calc, fullLayout: ctx.fullLayout, selectedPoints: null });
      const colorscale = style.colorValues != null && style.colorscale != null;
      const n = calc.length;
      let head = this.#markerHead;
      let end = head + append.previous;
      if (colorscale !== markers.colorscaleMode || change.frontAdded > head) {
        // Room for prepends is made by a full rewrite with hidden instances in front.
        this.#markersFull(ctx, style, change.frontAdded > 0 ? n : 0);
      } else {
        if (change.frontRemoved > 0) {
          markers.patch(head, change.frontRemoved, hidden(change.frontRemoved));
          head += change.frontRemoved;
        }
        if (change.endRemoved > 0) {
          markers.patch(end - change.endRemoved, change.endRemoved, hidden(change.endRemoved));
          end -= change.endRemoved;
        }
        if (change.frontAdded > 0) {
          head -= change.frontAdded;
          markers.patch(head, change.frontAdded, markerSlice(calc, style, 0, change.frontAdded));
        }
        if (change.endAdded > 0) {
          markers.patch(end, change.endAdded, markerSlice(calc, style, n - change.endAdded, n));
        }
        this.#markerHead = head;
        if (colorscale) {
          markers.update({
            cmin: style.cmin!,
            cmax: style.cmax!,
            cmid: null,
            reversescale: style.reversescale ?? false,
          });
        }
        // Once the hidden instances outnumber the points, rewrite compactly (amortized O(1)).
        if (markers.count - n > n + 64) this.#markersFull(ctx, style, 0);
      }
    }

    this.#text?.update({ labels: this.#labels(ctx) });
    return true;
  }

  /** Rewrite every marker instance, with `front` hidden instances first (room for prepends). */
  #markersFull(
    ctx: TracePlotContext<ScatterCalc>,
    style: Partial<MarkerData>,
    front: number,
  ): void {
    const data = this.#markerData(ctx, style);
    this.#markers!.update(padFront(data, front));
    this.#markerHead = front;
  }

  #markerData(ctx: TracePlotContext<ScatterCalc>, style: Partial<MarkerData>) {
    const points = markerPositions(ctx.trace, ctx.calc);
    const placed = scatterArrows(ctx.trace)?.placeMarkers(ctx.trace, points, ctx.transform);
    return { ...points, ...style, ...placed };
  }

  /** Create, remove or fully refresh every primitive to match the trace. */
  #sync(ctx: TracePlotContext<ScatterCalc>): void {
    this.#lineCtx = ctx;
    const { trace, calc } = ctx;
    const order = traceRenderOrder(trace, ctx.index);
    const mode = trace['mode'];

    this.#syncFill(ctx);
    this.#syncErrorBars(ctx, order);

    if (hasLines(mode) && calc.length > 0) {
      this.#line ??= this.#add(ctx, new LinePrimitive(ctx.primitives));
      this.#line.update({ ...this.#linePath(ctx), ...lineStyle(trace) });
      this.#line.object.renderOrder = order + LAYER.line;
    } else {
      this.#line = this.#drop(ctx, this.#line);
      this.#lineScales = undefined;
      this.#lod = this.#lodWindow = undefined;
    }

    if (hasMarkers(mode)) {
      if (this.#density.sync(ctx)) {
        if (this.#markers) this.#markers.object.visible = false;
        const density = this.#density.primitive;
        if (density) density.object.renderOrder = order + LAYER.markers;
      } else {
        this.#syncMarkers(ctx);
      }
    } else {
      this.#density.drop(ctx);
      this.#markers = this.#drop(ctx, this.#markers);
    }

    if (hasText(mode)) {
      if (!this.#text) {
        const text = createTextPrimitive(ctx.primitives, { mode: 'fixed', sizing: 'screen' });
        this.#text = this.#add(ctx, text);
      }
      this.#text.update({ labels: this.#labels(ctx) });
      this.#text.object.renderOrder = order + LAYER.text;
    } else {
      this.#text = this.#drop(ctx, this.#text);
    }

    this.#setTransform(ctx, true);
  }

  /** Create or fully refresh the marker set, shown. */
  #syncMarkers(ctx: TracePlotContext<ScatterCalc>): void {
    const { trace, calc } = ctx;
    const style = markerStyle(trace, {
      calc,
      fullLayout: ctx.fullLayout,
      selectedPoints: ctx.selectedPoints ?? null,
    });
    if (!this.#markers) {
      const data = this.#markerData(ctx, style);
      this.#markers = this.#add(ctx, createMarkers(ctx.primitives, data));
      this.#markerHead = 0;
    } else {
      this.#markersFull(ctx, style, 0);
    }
    this.#markers.object.visible = true;
    this.#markers.object.renderOrder = traceRenderOrder(trace, ctx.index) + LAYER.markers;
  }

  /** Style-only update: colors, widths, opacities, selection. Geometry is untouched. */
  #restyle(ctx: TracePlotContext<ScatterCalc>): void {
    const { trace, calc } = ctx;
    const code = scatterFill();
    if (this.#fill && code)
      this.#fill.update(
        code.fillStyle(trace, { x: ctx.xaxis, y: ctx.yaxis }, ctx.fullLayout.plot_bgcolor),
      );
    for (const letter of ['x', 'y'] as const) {
      this.#errors[letter]?.update({ style: errorBarCode.code!.errorBarStyle(trace, letter) });
    }
    this.#line?.update(lineStyle(trace));
    this.#density.restyle(ctx);
    if (this.#markers) {
      const style = markerStyle(trace, {
        calc,
        fullLayout: ctx.fullLayout,
        selectedPoints: ctx.selectedPoints ?? null,
      });
      // Per-point styles are indexed by point: a streamed (slid) window is rewritten aligned.
      if (this.#markerHead !== 0 || this.#markers.count !== calc.length) {
        this.#markersFull(ctx, style, 0);
      } else {
        this.#markers.update(style);
      }
    }
    // Labels are matched by layout, so a recolor re-packs colors without re-typesetting.
    this.#text?.update({ labels: this.#labels(ctx) });
  }

  #setTransform(ctx: TracePlotContext<ScatterCalc>, synced = false): void {
    const t = ctx.transform;
    // Spline fills follow the zoom like spline lines; `traceFill` decides when to rebuild.
    if (!synced && this.#fillBuilt?.dependsOnScale) this.#syncFill(ctx);
    this.#fill?.setTransform(t);
    this.#errors.x?.setTransform(t);
    this.#errors.y?.setTransform(t);
    const arrowScales = scatterArrows(ctx.trace) && `${t.scaleX} ${t.scaleY}`;
    if (!synced && arrowScales !== this.#arrowScales) {
      this.#line?.update(this.#linePath(ctx));
      if (this.#markers) this.#syncMarkers(ctx);
    }
    this.#arrowScales = arrowScales;
    if (this.#line) {
      const scales = { scaleX: Math.abs(t.scaleX), scaleY: Math.abs(t.scaleY) };
      const built = this.#lineScales;
      if (this.#lod) {
        const drawn = this.#lodWindow;
        if (!synced && !(drawn && lodCode.code!.covers(drawn, lodView(ctx)))) {
          this.#line.update(this.#linePath(ctx));
        }
      } else if (!synced && built && needsRebuild(built, scales, { spline: built.spline })) {
        this.#line.update(this.#linePath(ctx));
      }
      this.#line.setTransform(t);
    }
    // `'auto'` density follows the points per pixel: a zoom may switch to markers or back.
    if (this.#density.active && this.#density.setTransform(ctx)) {
      if (this.#density.dense) {
        if (this.#markers) this.#markers.object.visible = false;
      } else {
        this.#syncMarkers(ctx);
      }
    }
    this.#markers?.setTransform(t);
    // Streamed markers can't move their own origin into the view.
    if (this.#markers?.originTooFar) this.#syncMarkers(ctx);
    this.#text?.setTransform(t);
    this.#textCtx = ctx;
  }

  #linePath(ctx: TracePlotContext<ScatterCalc>): { x: Float64Array; y: Float64Array } {
    this.#path = undefined;
    const lod = this.#lodOf(ctx);
    if (lod) {
      this.#lineScales = undefined;
      this.#pathOptions = undefined;
      const path = lod.path(lodView(ctx));
      this.#lodWindow = path.window;
      const opts = lineOptions(ctx.trace, ctx.transform);
      // Step shapes are drawn through the decimated points.
      return opts.shape === 'linear'
        ? path
        : buildLinePath(path.x, path.y, { ...opts, simplify: false, connectgaps: false });
    }
    this.#lodWindow = undefined;
    const opts = (this.#pathOptions = lineOptions(ctx.trace, ctx.transform));
    const series =
      scatterOffLog(ctx.calc)?.pathSeries(ctx.calc, opts.shape, opts.connectgaps) ??
      drawnSeries(ctx.calc);
    // Stacks and points off a log axis draw another series than the trace's points.
    const arrows = series === ctx.calc ? scatterArrows(ctx.trace) : undefined;
    const backoff = arrows?.lineBackoff(ctx.trace, ctx.calc);
    if (backoff) {
      this.#lineScales = undefined;
      return arrows!.backedOffPath(ctx.calc.x, ctx.calc.y, backoff, opts);
    }
    const path = buildLinePath(series.x, series.y, opts);
    this.#noteLineScales(opts, path.decimated);
    return { x: path.x, y: path.y };
  }

  /**
   * The pyramid the line draws through, (re)built for a new calc or `connectgaps`, or `undefined`
   * (the line is then built from the source points): not wanted, x not monotonic, or its code
   * still loading — the line is redrawn through it once loaded.
   */
  #lodOf(ctx: TracePlotContext<ScatterCalc>): LineLod | undefined {
    this.#lod = undefined;
    if (!wantsLod(ctx)) return undefined;
    const lodModule = lodCode.code;
    if (!lodModule) {
      const line = this.#line;
      const redraw = (): void => {
        const latest = this.#lineCtx;
        if (this.#line !== line || !line || !latest || !wantsLod(latest)) return;
        line.update(this.#linePath(latest));
        latest.invalidate();
      };
      if (line) line.ready = lodCode.load().then(redraw, () => undefined);
      return undefined;
    }
    const { calc } = ctx;
    const from = calc.appendOf;
    const lod = lodModule.lineLod(
      calc,
      calc.x,
      calc.y,
      ctx.trace['connectgaps'] === true,
      from?.previous,
      from && windowChange(from.append),
    );
    if (lod.valid) this.#lod = lod;
    return this.#lod;
  }

  /** Remember the scales the path was built for when its shape depends on them. */
  #noteLineScales(opts: LinePathOptions, decimated: boolean): void {
    this.#lineScales = pathDependsOnScale(opts, decimated)
      ? {
          scaleX: opts.scaleX,
          scaleY: opts.scaleY,
          spline: opts.shape === 'spline' && opts.smoothing > 0,
        }
      : undefined;
  }

  #labels(ctx: TracePlotContext<ScatterCalc>): TextLabel[] {
    const labels = textLabels(
      ctx.trace,
      ctx.calc,
      { x: ctx.xaxis, y: ctx.yaxis },
      ctx.selectedPoints ?? null,
    );
    this.#textCtx = ctx;
    this.#links = labels.some(hasLink) ? labels.filter(hasLink) : [];
    return labels;
  }

  #add<P extends Primitive<unknown>>(ctx: TracePlotContext<ScatterCalc>, primitive: P): P {
    ctx.add(primitive);
    return primitive;
  }

  #drop<P extends Primitive<unknown>>(
    ctx: TracePlotContext<ScatterCalc>,
    p: P | undefined,
  ): undefined {
    if (p) ctx.remove(p);
    return undefined;
  }

  #removeAll(ctx: TracePlotContext<ScatterCalc>, primitives: readonly Primitive<unknown>[]): void {
    for (const p of primitives) ctx.remove(p);
  }
}

/** The scatter `plot` part: creates one view per visible trace. @internal */
export const scatterRenderer: TraceRenderer<ScatterCalc> = {
  create: (ctx) => new ScatterView(ctx),
};
