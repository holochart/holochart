/**
 * `candlestick` renderer (plan E12.3, E22.1): two draw calls whatever the candle count — every
 * body in one instanced {@link RectPrimitive} (fill and outline per candle, the outline centered
 * on the edge like Plotly's stroke), and every wick, whisker cap and flat body (open = close, which
 * a rect cannot show) in one instanced line primitive with a color and width per segment. Geometry
 * is in linear coordinates, so zoom and pan only set transforms (on range-break axes too, where
 * candles keep their width, ADR-022); restyles and selections re-upload colors and widths only.
 */
import {
  createRectPrimitive,
  type DataTransform,
  type RectData,
  type RectPrimitive,
} from '@mk7s/holochart-render';
import type {
  TracePlotContext,
  TraceRenderer,
  TraceUpdatePlan,
  TraceView,
} from '@mk7s/holochart-runtime';
import { traceRenderOrder } from '@mk7s/holochart-traces-basic';
import type { PriceCalc } from '../shared/calc.ts';
import { sameSlot } from '../shared/slot.ts';
import { LineLayer, SegmentBuilder, segmentStyle, type Segments } from '../shared/layers.ts';
import { directionStyle, putColor, rgba, selectionAlpha, traceOpacity } from '../shared/style.ts';

/** Draw order within the trace: wicks, then bodies on top. */
const BODY_LAYER = 0.1;

/** Body corners (linear) of the drawn candles, in `calc.drawn` order. */
export interface CandleBodies {
  readonly x0: Float64Array;
  readonly y0: Float64Array;
  readonly x1: Float64Array;
  readonly y1: Float64Array;
}

/** Body rects and wick segments of a calc. */
export function candleGeometry(
  calc: PriceCalc,
  whiskerwidth: number,
  bodyStart = 0,
): { bodies: CandleBodies; wicks: Segments } {
  const { drawn, increasing } = calc;
  const n = drawn.length;
  const bodies = {
    x0: new Float64Array(n - bodyStart),
    y0: new Float64Array(n - bodyStart),
    x1: new Float64Array(n - bodyStart),
    y1: new Float64Array(n - bodyStart),
  };
  const wicks = new SegmentBuilder(2 * n);
  const { bPos, halfWidth } = calc.slot;
  const cap = halfWidth * whiskerwidth;
  for (let k = 0; k < n; k++) {
    const i = drawn[k]!;
    const up = increasing[i]!;
    const c = calc.pos[i]! + bPos;
    const o = calc.open[i]!;
    const cl = calc.close[i]!;
    const h = calc.high[i]!;
    const l = calc.low[i]!;
    if (k >= bodyStart) {
      const at = k - bodyStart;
      bodies.x0[at] = c - halfWidth;
      bodies.x1[at] = c + halfWidth;
      bodies.y0[at] = o;
      bodies.y1[at] = cl;
    }
    // Plotly's box path: wicks from the body to the high and the low, then the caps.
    wicks.add(c, Math.max(o, cl), c, h, k, up);
    wicks.add(c, Math.min(o, cl), c, l, k, up);
    if (cap > 0) {
      wicks.add(c - cap, h, c + cap, h, k, up);
      wicks.add(c - cap, l, c + cap, l, k, up);
    }
    // A flat body: its outline is a line across the candle.
    if (o === cl) wicks.add(c - halfWidth, o, c + halfWidth, o, k, up);
  }
  return { bodies, wicks: wicks.build() };
}

/** Per-candle fill, outline color and outline width of the bodies. */
function bodyStyle(
  calc: PriceCalc,
  ctx: TracePlotContext<PriceCalc>,
  alpha: Float32Array | undefined,
  start = 0,
): Pick<RectData, 'fill' | 'borderColor' | 'borderWidth' | 'opacity'> {
  const n = calc.drawn.length - start;
  const styles = [directionStyle(ctx.trace, false), directionStyle(ctx.trace, true)] as const;
  const fills = styles.map((s) => rgba(s.fillcolor));
  const lines = styles.map((s) => rgba(s.color));
  const fill = new Float32Array(4 * n);
  const borderColor = new Float32Array(4 * n);
  const borderWidth = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    const d = calc.increasing[calc.drawn[start + k]!]!;
    const a = alpha ? alpha[start + k]! : 1;
    putColor(fill, k, fills[d]!, a);
    putColor(borderColor, k, lines[d]!, a);
    borderWidth[k] = styles[d]!.width;
  }
  return { fill, borderColor, borderWidth, opacity: traceOpacity(ctx.trace) };
}

function wickStyle(
  wicks: Segments,
  ctx: TracePlotContext<PriceCalc>,
  alpha: Float32Array | undefined,
) {
  const style = (increasing: boolean) => {
    const s = directionStyle(ctx.trace, increasing);
    return { color: rgba(s.color), width: s.width };
  };
  const { color, width } = segmentStyle(wicks, { up: style(true), down: style(false) }, alpha);
  return { color, width, dash: 'solid', opacity: traceOpacity(ctx.trace) };
}

class CandlestickView implements TraceView<PriceCalc> {
  #bodies: RectPrimitive | undefined;
  readonly #wicks = new LineLayer();
  #geometry: ReturnType<typeof candleGeometry> | undefined;
  #calc: PriceCalc | undefined;
  #bodyData: Partial<RectData> | undefined;
  #bodyBuffers: Record<string, Float64Array | Float32Array> = {};
  #bodySignature = '';

  constructor(ctx: TracePlotContext<PriceCalc>) {
    this.#sync(ctx);
  }

  update(ctx: TracePlotContext<PriceCalc>, plan: TraceUpdatePlan): void {
    if (plan.calc || plan.plot || !this.#geometry) {
      this.#sync(ctx, plan);
      return;
    }
    if (plan.style || plan.selection) {
      const alpha = selectionAlpha(ctx.calc, ctx.selectedPoints);
      const style = bodyStyle(ctx.calc, ctx, alpha);
      this.#bodies?.update(style);
      this.#bodyData = { ...this.#bodyData, ...style };
      this.#bodyBuffers = {};
      this.#bodySignature = bodySignature(ctx);
      this.#wicks.restyle(wickStyle(this.#geometry.wicks, ctx, alpha));
    }
    if (plan.transform) this.#setTransform(ctx.transform);
  }

  #sync(ctx: TracePlotContext<PriceCalc>, plan?: TraceUpdatePlan): void {
    const { calc, trace } = ctx;
    const whiskerwidth = typeof trace['whiskerwidth'] === 'number' ? trace['whiskerwidth'] : 0;
    const signature = bodySignature(ctx);
    const keep =
      this.#bodies &&
      this.#bodyData &&
      this.#calc &&
      plan?.append &&
      plan.append.at === 'end' &&
      plan.append.trimmed === 0 &&
      plan.append.previous === this.#calc.length &&
      calc.length === plan.append.length &&
      !ctx.selectedPoints &&
      signature === this.#bodySignature &&
      sameSlot(this.#calc.slot, calc.slot)
        ? this.#calc.drawn.length
        : 0;
    const geometry = candleGeometry(calc, whiskerwidth, keep);
    this.#geometry = geometry;
    const alpha = selectionAlpha(calc, ctx.selectedPoints);
    const order = traceRenderOrder(trace, ctx.index);
    this.#wicks.sync(ctx, geometry.wicks, wickStyle(geometry.wicks, ctx, alpha), order);
    if (calc.drawn.length === 0) {
      if (this.#bodies) ctx.remove(this.#bodies);
      this.#bodies = undefined;
      this.#bodyData = undefined;
      this.#bodyBuffers = {};
      this.#calc = calc;
      this.#bodySignature = signature;
      return;
    }
    let data: Partial<RectData> = {
      ...geometry.bodies,
      ...bodyStyle(calc, ctx, alpha, keep),
      borderAlign: 'center',
    };
    if (keep) {
      data = appendBodies(this.#bodyData!, data, this.#bodyBuffers);
      geometry.bodies = data as CandleBodies;
    } else this.#bodyBuffers = {};
    this.#bodyData = data;
    this.#calc = calc;
    this.#bodySignature = signature;
    if (!this.#bodies) {
      this.#bodies = createRectPrimitive(ctx.primitives, data);
      ctx.add(this.#bodies);
    } else {
      this.#bodies.update(data, keep || undefined);
    }
    this.#bodies.object.renderOrder = order + BODY_LAYER;
    this.#bodies.setTransform(ctx.transform);
  }

  #setTransform(transform: Readonly<DataTransform>): void {
    this.#bodies?.setTransform(transform);
    this.#wicks.setTransform(transform);
  }

  /** The body rects and the wick line layer (tests). */
  get parts(): { bodies: RectPrimitive | undefined; wicks: LineLayer } {
    return { bodies: this.#bodies, wicks: this.#wicks };
  }
}

function bodySignature(ctx: TracePlotContext<PriceCalc>): string {
  return JSON.stringify([
    directionStyle(ctx.trace, false),
    directionStyle(ctx.trace, true),
    traceOpacity(ctx.trace),
    Boolean(ctx.selectedPoints),
  ]);
}

/** Reuse spare CPU inputs; old views end before the newly written tail. */
function appendBodies(
  previous: Partial<RectData>,
  tail: Partial<RectData>,
  buffers: Record<string, Float64Array | Float32Array>,
): Partial<RectData> {
  const out = { ...tail };
  for (const key of ['x0', 'x1', 'y0', 'y1', 'fill', 'borderColor', 'borderWidth'] as const) {
    const old = previous[key] as Float64Array | Float32Array;
    const added = tail[key] as Float64Array | Float32Array;
    const length = old.length + added.length;
    let buffer = buffers[key];
    if (!buffer || buffer.length < length) {
      buffer =
        key.endsWith('0') || key.endsWith('1')
          ? new Float64Array(length * 2 + 64)
          : new Float32Array(length * 2 + 64);
      buffer.set(old);
      buffers[key] = buffer;
    }
    buffer.set(added, old.length);
    if (key === 'x0' || key === 'x1' || key === 'y0' || key === 'y1')
      out[key] = buffer.subarray(0, length) as Float64Array;
    else out[key] = buffer.subarray(0, length) as Float32Array;
  }
  return out;
}

/**
 * The candlestick `plot` part: one {@link CandlestickView} per visible trace (and per range slider
 * mirror).
 */
export const candlestickRenderer: TraceRenderer<PriceCalc> = {
  create: (ctx) => new CandlestickView(ctx),
};
