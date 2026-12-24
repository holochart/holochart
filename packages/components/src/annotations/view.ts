/**
 * Drawing and pointer input of the annotations, loaded the first time a figure has one
 * (`annotations.ts`).
 *
 * ## Primitives (constant draw calls whatever the annotation count)
 *
 * One fill primitive (box backgrounds, borders and arrowheads — rotated boxes need polygons), one
 * line primitive (arrow shafts) and one text batch. They are created once and updated in place:
 * zoom and pan recompute positions and re-upload a few vertices, and the text primitive only moves
 * its labels (no re-typesetting), so data-anchored annotations follow the view cheaply.
 *
 * ## Pointer input
 *
 * Over an annotation with `captureevents` (or while editable) the view takes pointer events first
 * (`ComponentView.handlePointer`): a move shows the `hovertext` label, a click emits
 * `clickannotation`; with `config.editable` or
 * `config.edits.annotationPosition` dragging the text (no arrow) or the arrow head moves the anchor
 * (`x`/`y`); with `annotationTail` dragging the text of an arrow annotation moves the tail
 * (`ax`/`ay`). The drag previews locally and commits one `relayout` on release.
 */
import {
  createLazyFillPrimitive,
  LinePrimitive,
  type LazyFillPrimitive,
  type RGBA,
} from '@mk7s/holochart-render';
import type {
  Chart,
  ChartPoint,
  ComponentDrawContext,
  ComponentPointerEvent,
  ComponentUpdatePlan,
  ComponentView,
  PointerEventData,
} from '@mk7s/holochart-runtime';
import type { LabelItem } from '../axes/geometry.ts';
import { TextBatch } from '../shared/batches.ts';
import { editEnabled, updateEditControls } from '../shared/editing.ts';
import { findChart, fireAndForget, overlayTransform } from '../shared/host.ts';
import { handleLinkPointer, oracleMeasure, type MeasureLine } from '../shared/text.ts';
import {
  annotationEnv,
  annotationGeometry,
  boxCorners,
  hitAnnotation,
  type AnnotationGeometry,
  type DragOffset,
  type Point,
} from './layout.ts';
import { parseRef } from './refs.ts';
import { annotationsOf, type FullAnnotation } from './schema.ts';

/** Draw order in the overlay: above traces, axes, colorbars and the legend. */
const ORDER = { fill: 30, lines: 31, text: 32 } as const;

/**
 * The polygons and segments of a set of annotations, ready for the fill and line primitives.
 * @internal
 */
export interface AnnotationBatches {
  fill: { x: number[]; y: number[]; rings: number[]; polygons: number[]; color: number[] };
  lines: { x: number[]; y: number[]; starts: number[]; color: number[]; width: number[] };
  labels: LabelItem[];
}

/**
 * Geometry → primitive data (pure). Boxes first, so arrowheads and text draw over them.
 * @internal
 */
export function annotationBatches(geoms: readonly AnnotationGeometry[]): AnnotationBatches {
  const out: AnnotationBatches = {
    fill: { x: [], y: [], rings: [], polygons: [], color: [] },
    lines: { x: [], y: [], starts: [], color: [], width: [] },
    labels: [],
  };
  const f = out.fill;
  const polygon = (rings: readonly Point[][], color: RGBA): void => {
    f.polygons.push(f.rings.length);
    for (const ring of rings) {
      f.rings.push(f.x.length);
      for (const p of ring) {
        f.x.push(p.x);
        f.y.push(p.y);
      }
    }
    f.color.push(...color);
  };
  for (const g of geoms) {
    if (g.bgcolor[3] > 0) polygon([boxCorners(g.box)], g.bgcolor);
    if (g.borderwidth > 0 && g.bordercolor[3] > 0) {
      polygon([boxCorners(g.box), boxCorners(g.box, g.borderwidth)], g.bordercolor);
    }
    const line = g.arrow?.line;
    if (line && g.arrowcolor[3] > 0 && g.arrowwidth > 0) {
      const l = out.lines;
      if (l.x.length > 0) l.starts.push(l.x.length);
      for (const p of line) {
        l.x.push(p.x);
        l.y.push(p.y);
        l.color.push(...g.arrowcolor);
        l.width.push(g.arrowwidth);
      }
    }
    for (const head of g.arrow?.heads ?? []) {
      if (head.length >= 3 && g.arrowcolor[3] > 0) polygon([head], g.arrowcolor);
    }
    if (g.label) out.labels.push(g.label);
  }
  return out;
}

interface Drag {
  index: number;
  kind: 'position' | 'tail';
  x0: number;
  y0: number;
  dx: number;
  dy: number;
}

function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === undefined || a === null || b === undefined || b === null) return false;
  const na = Number(a);
  const nb = Number(b);
  if (Number.isFinite(na) && Number.isFinite(nb)) return na === nb;
  return String(a) === String(b);
}

/** Whether `ref` (`xref` / `yref`) is the data of `axis`. */
function onAxis(axis: { readonly id: string } | undefined, ref: string): boolean {
  const parsed = parseRef(ref);
  return parsed?.kind === 'data' && parsed.axis === axis?.id;
}

/** Every annotation's geometry for a draw context (pure given `measure`). @internal */
export function buildAnnotationGeometries(
  ctx: Pick<ComponentDrawContext, 'fullLayout' | 'width' | 'height' | 'plotArea' | 'axes'>,
  measure: MeasureLine,
  drag?: { index: number; offset: DragOffset },
): AnnotationGeometry[] {
  const env = annotationEnv(ctx, measure);
  const out: AnnotationGeometry[] = [];
  for (const a of annotationsOf(ctx.fullLayout)) {
    const g = annotationGeometry(a, env, drag?.index === a._index ? drag.offset : undefined);
    if (g) out.push(g);
  }
  return out;
}

class AnnotationsView implements ComponentView {
  #ctx: ComponentDrawContext;
  readonly #text: TextBatch;
  #fill: LazyFillPrimitive | undefined;
  #fillKey = '';
  #lines: LinePrimitive | undefined;
  #linesKey = '';
  #geoms: AnnotationGeometry[] = [];
  #editor: ReturnType<typeof updateEditControls>;
  #drag: Drag | undefined;
  readonly #off: (() => void) | undefined;

  constructor(ctx: ComponentDrawContext) {
    this.#ctx = ctx;
    this.#text = new TextBatch(ctx, ctx.primitives, ctx.overlay, ORDER.text);
    const chart = findChart(ctx);
    this.#off = chart?.on('click', (e) => this.#clickToShow(chart, e));
    this.#draw();
  }

  update(ctx: ComponentDrawContext, plan: ComponentUpdatePlan): void {
    this.#ctx = ctx;
    const s = plan.stages;
    if (!plan.layout && !s.has('plot') && !s.has('style') && !s.has('calc') && !s.has('ticks')) {
      this.#syncEditor();
      return;
    }
    this.#draw();
  }

  #draw(): void {
    const ctx = this.#ctx;
    const d = this.#drag;
    const offset: DragOffset | undefined = d
      ? d.kind === 'position'
        ? { head: { x: d.dx, y: d.dy } }
        : { tail: { x: d.dx, y: d.dy } }
      : undefined;
    this.#geoms = buildAnnotationGeometries(
      ctx,
      oracleMeasure,
      d && offset ? { index: d.index, offset } : undefined,
    );
    const b = annotationBatches(this.#geoms);
    const t = overlayTransform(ctx.height);

    const fillKey = JSON.stringify(b.fill);
    if (b.fill.polygons.length === 0) {
      if (this.#fill) ctx.remove(this.#fill);
      this.#fill = undefined;
    } else if (fillKey !== this.#fillKey || !this.#fill) {
      const data = {
        x: Float64Array.from(b.fill.x),
        y: Float64Array.from(b.fill.y),
        rings: b.fill.rings,
        polygons: b.fill.polygons,
        color: Float32Array.from(b.fill.color),
      };
      if (!this.#fill) {
        this.#fill = createLazyFillPrimitive(ctx.primitives, data);
        this.#fill.object.renderOrder = ORDER.fill;
        ctx.add(this.#fill);
      } else {
        this.#fill.update(data);
      }
    }
    this.#fillKey = fillKey;
    this.#fill?.setTransform(t);

    const linesKey = JSON.stringify(b.lines);
    if (b.lines.x.length === 0) {
      if (this.#lines) ctx.remove(this.#lines);
      this.#lines = undefined;
    } else if (linesKey !== this.#linesKey || !this.#lines) {
      if (!this.#lines) {
        this.#lines = new LinePrimitive(ctx.primitives, {});
        this.#lines.object.renderOrder = ORDER.lines;
        ctx.add(this.#lines);
      }
      this.#lines.update({
        x: Float64Array.from(b.lines.x),
        y: Float64Array.from(b.lines.y),
        starts: b.lines.starts,
        color: Float32Array.from(b.lines.color),
        width: Float32Array.from(b.lines.width),
        cap: 'butt',
      });
    }
    this.#linesKey = linesKey;
    this.#lines?.setTransform(t);

    this.#text.setTransform(t);
    this.#text.set(b.labels);
    this.#syncEditor();
  }

  #syncEditor(): void {
    const ctx = this.#ctx;
    const text = editEnabled(ctx, 'annotationText');
    const position = editEnabled(ctx, 'annotationPosition');
    const tail = editEnabled(ctx, 'annotationTail');
    this.#editor = updateEditControls(
      this.#editor,
      ctx,
      this.#geoms.length && (text || position || tail)
        ? ({ annotationEditFields }) =>
            annotationEditFields(ctx, this.#geoms, { text, position, tail })
        : [],
    );
  }

  /** The topmost annotation under a point and which part was hit. */
  #hit(x: number, y: number): { g: AnnotationGeometry; part: 'box' | 'head' } | undefined {
    for (let i = this.#geoms.length - 1; i >= 0; i--) {
      const g = this.#geoms[i] as AnnotationGeometry;
      const part = hitAnnotation(g, x, y);
      if (part) return { g, part };
    }
    return undefined;
  }

  #full(index: number): FullAnnotation | undefined {
    return annotationsOf(this.#ctx.fullLayout).find((a) => a._index === index);
  }

  handlePointer(event: ComponentPointerEvent): boolean {
    const drag = this.#drag;
    if (drag) {
      if (event.type === 'move') {
        drag.dx = event.x - drag.x0;
        drag.dy = event.y - drag.y0;
        event.cursor = 'move';
        this.#draw();
        this.#ctx.invalidate();
      } else if (event.type === 'up' || event.type === 'leave') {
        this.#drag = undefined;
        this.#commit(drag);
      }
      return event.type !== 'leave';
    }
    if (event.type === 'leave') return false;
    const hit = this.#hit(event.x, event.y);
    const a = hit && this.#full(hit.g.index);
    if (event.type === 'move' && a?.captureevents && hit?.part === 'box' && a.hovertext) {
      const xs = boxCorners(hit.g.box).map((p) => p.x);
      event.hoverLabel = {
        text: a.hovertext,
        color: a.bgcolor,
        hoverlabel: a.hoverlabel,
        x0: Math.min(...xs),
        x1: Math.max(...xs),
        y: hit.g.box.cy,
      };
    }
    // Links in annotation text (E2.10) take the event before click / drag handling.
    if (handleLinkPointer(event, this.#text.linkAt(event.x, event.y))) return true;
    if (this.#editor?.handlePointer(event)) return true;
    if (!hit || !a) return false;
    const arrow = hit.g.arrow !== undefined;
    let kind: Drag['kind'] | undefined;
    if (a._index >= 0 && this.#editor?.module) {
      if (hit.part === 'head' || !arrow) {
        if (editEnabled(this.#ctx, 'annotationPosition')) kind = 'position';
      } else if (editEnabled(this.#ctx, 'annotationTail')) kind = 'tail';
    }
    const capture = a.captureevents === true || kind !== undefined;
    if (!capture) return false;
    switch (event.type) {
      case 'move':
        event.cursor = kind ? 'move' : 'pointer';
        break;
      case 'down':
        if (kind && event.button === 0) {
          this.#drag = { index: a._index, kind, x0: event.x, y0: event.y, dx: 0, dy: 0 };
        }
        break;
      case 'click':
        this.#emitClick(a, event);
        break;
      default:
        break;
    }
    return true;
  }

  #emitClick(a: FullAnnotation, event: ComponentPointerEvent): void {
    const chart = findChart(this.#ctx);
    if (!chart) return;
    const input = (chart.layout['annotations'] as unknown[] | undefined)?.[a._index];
    chart.emit('clickannotation', {
      index: a._index,
      annotation: input,
      fullAnnotation: a,
      ...(event.native ? { event: event.native } : {}),
    });
  }

  /** End a drag where it was released; the editing code works out the new position. */
  #commit(drag: Drag): void {
    const g = this.#geoms.find(({ index }) => index === drag.index);
    const pending =
      g && this.#editor?.module?.moveAnnotation(this.#ctx, g, drag.kind, drag.dx, drag.dy);
    if (pending) fireAndForget(pending);
    else this.#draw();
  }

  /**
   * `clicktoshow`: toggle annotations whose `xclick`/`yclick` (or `x`/`y`) match a clicked point on
   * their own axes.
   */
  #clickToShow(chart: Chart, e: PointerEventData): void {
    const update: Record<string, unknown> = {};
    for (const a of annotationsOf(this.#ctx.fullLayout)) {
      if (a.clicktoshow === false || a._index < 0) continue;
      const hit = e.points.some(
        (p: ChartPoint) =>
          onAxis(p.xaxis, a.xref) &&
          onAxis(p.yaxis, a.yref) &&
          sameValue(p.x, a.xclick ?? a.x) &&
          sameValue(p.y, a.yclick ?? a.y),
      );
      const next = hit ? !a.visible : a.clicktoshow === 'onout' ? false : a.visible;
      if (next !== a.visible) update[`annotations[${a._index}].visible`] = next;
    }
    if (Object.keys(update).length > 0) fireAndForget(chart.relayout(update));
  }

  dispose(): void {
    this.#off?.();
    this.#editor?.dispose();
  }
}

/** The component's view. @internal */
export function createAnnotationsView(ctx: ComponentDrawContext): ComponentView {
  return new AnnotationsView(ctx);
}
