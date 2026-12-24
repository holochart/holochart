/**
 * `ohlc` renderer (plan E12.2, E22.1): every bar is three segments — the open tick to the left of
 * its center, the low–high line, the close tick to the right (plotly.js `ohlc/plot.js`) — batched
 * into one instanced line primitive per direction (each direction has its own width and dash), so
 * a trace is at most two draw calls whatever its size. Geometry is in linear coordinates: zoom and
 * pan only set the transform (on range-break axes too, ADR-022); restyles and selections
 * re-upload colors only, and bars appended at the end build and upload only themselves.
 */
import type {
  TracePlotContext,
  TraceRenderer,
  TraceUpdatePlan,
  TraceView,
} from '@mk7s/holochart-runtime';
import { traceRenderOrder } from '@mk7s/holochart-traces-basic';
import type { PriceCalc } from '../shared/calc.ts';
import {
  LineLayer,
  retainedBars,
  SegmentBuilder,
  segmentStyle,
  type Segments,
} from '../shared/layers.ts';
import {
  directionStyle,
  rgba,
  selectionAlpha,
  traceOpacity,
  type DirectionStyle,
} from '../shared/style.ts';

/** The segments of the rising (`up`) and falling (`down`) bars of a calc, from drawn bar `start` on. */
export function ohlcSegments(calc: PriceCalc, start = 0): { up: Segments; down: Segments } {
  const { drawn, increasing } = calc;
  const up = new SegmentBuilder(3 * (drawn.length - start));
  const down = new SegmentBuilder(3 * (drawn.length - start));
  const tick = calc.slot.halfWidth;
  for (let k = start; k < drawn.length; k++) {
    const i = drawn[k]!;
    const inc = increasing[i]!;
    const b = inc ? up : down;
    const c = calc.pos[i]! + calc.slot.bPos;
    b.add(c - tick, calc.open[i]!, c, calc.open[i]!, k, inc);
    b.add(c, calc.high[i]!, c, calc.low[i]!, k, inc);
    b.add(c, calc.close[i]!, c + tick, calc.close[i]!, k, inc);
  }
  return { up: up.build(), down: down.build() };
}

function layerStyle(
  segments: Segments,
  style: DirectionStyle,
  alpha: Float32Array | undefined,
  opacity: number,
) {
  const s = { color: rgba(style.color), width: style.width };
  return {
    color: segmentStyle(segments, { up: s, down: s }, alpha).color,
    width: style.width,
    dash: style.dash,
    opacity,
  };
}

class OhlcView implements TraceView<PriceCalc> {
  readonly #up = new LineLayer();
  readonly #down = new LineLayer();
  #segments: { up: Segments; down: Segments } | undefined;
  #calc: PriceCalc | undefined;
  #signature = '';

  constructor(ctx: TracePlotContext<PriceCalc>) {
    this.#sync(ctx, true);
  }

  update(ctx: TracePlotContext<PriceCalc>, plan: TraceUpdatePlan): void {
    if (plan.calc || plan.plot || !this.#segments) {
      this.#sync(ctx, true, plan);
      return;
    }
    if (plan.style || plan.selection) this.#sync(ctx, false);
    if (plan.transform) {
      this.#up.setTransform(ctx.transform);
      this.#down.setTransform(ctx.transform);
    }
  }

  #sync(ctx: TracePlotContext<PriceCalc>, geometry: boolean, plan?: TraceUpdatePlan): void {
    const { calc, trace } = ctx;
    const styles = [directionStyle(trace, true), directionStyle(trace, false)] as const;
    const alpha = selectionAlpha(calc, ctx.selectedPoints);
    const opacity = traceOpacity(trace);
    const order = traceRenderOrder(trace, ctx.index);
    // Older bars are kept on an append only while they look the same.
    const signature = JSON.stringify([styles, opacity, Boolean(alpha)]);
    const previous = this.#segments;
    const keep =
      geometry && previous && !alpha && signature === this.#signature
        ? retainedBars(this.#calc, calc, plan)
        : 0;
    const segments = geometry || !previous ? ohlcSegments(calc, keep) : previous;
    const sync = (layer: LineLayer, key: 'up' | 'down', style: DirectionStyle): Segments => {
      const s = layerStyle(segments[key], style, alpha, opacity);
      if (keep && previous) return layer.append(ctx, previous[key], segments[key], s, order);
      if (geometry) layer.sync(ctx, segments[key], s, order);
      else layer.restyle(s);
      return segments[key];
    };
    this.#segments = {
      up: sync(this.#up, 'up', styles[0]),
      down: sync(this.#down, 'down', styles[1]),
    };
    this.#calc = calc;
    this.#signature = signature;
  }

  /** The line layers (tests). */
  get layers(): readonly LineLayer[] {
    return [this.#up, this.#down];
  }
}

/** The ohlc `plot` part: one {@link OhlcView} per visible trace (and per range slider mirror). */
export const ohlcRenderer: TraceRenderer<PriceCalc> = {
  create: (ctx) => new OhlcView(ctx),
};
