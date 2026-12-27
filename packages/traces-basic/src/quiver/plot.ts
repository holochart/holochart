/**
 * `quiver` renderer (CHART-7): every arrow of the trace in one instanced line primitive, and the
 * text as scatter draws it. Heads keep their px size, so a zoom rebuilds the shapes; a pan only
 * moves them.
 */
import { toRGBA, type FullTrace } from '@mk7s/holochart-core';
import { LinePrimitive } from '@mk7s/holochart-render';
import type {
  TracePlotContext,
  TraceRenderer,
  TraceUpdatePlan,
  TraceView,
} from '@mk7s/holochart-runtime';
import type { ScatterCalc } from '../scatter/calc.ts';
import { scatterRenderer } from '../scatter/plot.ts';
import { traceRenderOrder } from '../shared/render-order.ts';
import type { QuiverCalc } from './calc.ts';
import { arrowColor, type QuiverMarker, type RGBA } from './colors.ts';
import { ARROW_VERTICES, arrowShapes, type ArrowShapes } from './geometry.ts';
import { hasText, textTrace } from './text.ts';

/** Opacity of unselected arrows without a style of their own (Plotly's `DESELECTDIM`). */
const DESELECTED = 0.2;
const FULL: TraceUpdatePlan = { calc: true, plot: true, style: true, transform: true };

interface SelectionStyle {
  readonly marker?: { readonly color?: string; readonly line?: { readonly width?: number } };
}

/** The color and line width of each vertex. */
export function arrowStyles(
  shapes: ArrowShapes,
  trace: FullTrace,
  fullLayout: TracePlotContext<QuiverCalc>['fullLayout'],
  selectedPoints: readonly number[] | null | undefined,
): { color: Float32Array; width: Float32Array } {
  const { point } = shapes;
  const color = new Float32Array(point.length * ARROW_VERTICES * 4);
  const width = new Float32Array(point.length * ARROW_VERTICES);
  const colorAt = arrowColor(trace, fullLayout);
  const { line } = trace['marker'] as QuiverMarker;
  const selected = selectedPoints ? new Set(selectedPoints) : undefined;
  const styleOf = (key: string): { color: RGBA | null; width: number } => {
    const { marker } = (trace[key] ?? {}) as SelectionStyle;
    return {
      color: marker?.color === undefined ? null : (toRGBA(marker.color) as RGBA | null),
      width: marker?.line?.width ?? line.width,
    };
  };
  const [on, off] = [styleOf('selected'), styleOf('unselected')];
  for (let k = 0; k < point.length; k++) {
    const i = point[k]!;
    const style = selected && (selected.has(i) ? on : off);
    const w = style ? style.width : line.width;
    const [r, g, b, a] = style?.color ?? colorAt(i);
    const fade = style === off && !off.color ? DESELECTED : 1;
    // A line without a width would leave a faint edge.
    const alpha = w > 0 ? a * fade : 0;
    for (let j = k * ARROW_VERTICES; j < (k + 1) * ARROW_VERTICES; j++) {
      color.set([r, g, b, alpha], j * 4);
      width[j] = w;
    }
  }
  return { color, width };
}

class QuiverView implements TraceView<QuiverCalc> {
  #arrows: LinePrimitive | undefined;
  #shapes: ArrowShapes | undefined;
  #text: TraceView<ScatterCalc> | undefined;
  #scale = '';

  constructor(ctx: TracePlotContext<QuiverCalc>) {
    this.update(ctx, FULL);
  }

  update(ctx: TracePlotContext<QuiverCalc>, plan: TraceUpdatePlan): void {
    this.#updateArrows(ctx, plan);
    const { trace } = ctx;
    if (!this.#text && !hasText(trace)) return;
    const inner = { ...ctx, trace: textTrace(trace), calc: ctx.calc.points };
    if (this.#text) this.#text.update(inner, plan);
    else this.#text = scatterRenderer.create(inner);
  }

  #updateArrows(ctx: TracePlotContext<QuiverCalc>, plan: TraceUpdatePlan): void {
    const { trace, transform } = ctx;
    const scale = `${transform.scaleX} ${transform.scaleY}`;
    // The line width is a style, and sizes the heads.
    const reshape = plan.calc || plan.plot || plan.style || scale !== this.#scale;
    if (reshape) this.#shapes = arrowShapes(ctx.calc, trace, transform);
    this.#scale = scale;
    const shapes = this.#shapes!;
    if (shapes.point.length === 0) {
      if (this.#arrows) ctx.remove(this.#arrows);
      this.#arrows = undefined;
      return;
    }
    if (reshape || plan.selection) {
      const { line } = trace['marker'] as QuiverMarker;
      const data = {
        x: shapes.x,
        y: shapes.y,
        starts: shapes.starts,
        ...arrowStyles(shapes, trace, ctx.fullLayout, ctx.selectedPoints),
        dash: line.dash,
        opacity: Number(trace['opacity'] ?? 1),
        join: 'miter' as const,
        // Plotly's, which cuts off the tips of the heads.
        miterLimit: 2,
      };
      if (this.#arrows) this.#arrows.update(data);
      else {
        this.#arrows = new LinePrimitive(ctx.primitives, data);
        ctx.add(this.#arrows);
      }
    }
    this.#arrows!.object.renderOrder = traceRenderOrder(trace, ctx.index);
    this.#arrows!.setTransform(transform);
  }

  dispose(): void {
    this.#text?.dispose?.();
  }
}

export const quiverRenderer: TraceRenderer<QuiverCalc> = {
  create: (ctx) => new QuiverView(ctx),
};
