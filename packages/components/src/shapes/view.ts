/**
 * The shapes component (plan E5.5): `layout.shapes[]` lines, rectangles, ellipses and SVG paths.
 *
 * ## Primitives
 *
 * Shapes are grouped by where they draw (a viewport and draw order, see `shared/layers.ts`) and by
 * coordinate class (see `geometry.ts`): each group is one fill and one line primitive (per fill
 * rule / dash pattern), plus one text batch per placement for labels. Groups are updated in place:
 * geometry is only re-uploaded when it changed in class space, and a zoom or pan sets transforms.
 *
 * ## Editing
 *
 * With `config.editable`, `config.edits.shapePosition` or a shape's own `editable`, dragging a shape
 * moves it, dragging a line's end moves that end and dragging a rect's or ellipse's edge or corner
 * resizes it. The drag previews locally and commits one `relayout` (`shapes[i].x0`, …) on release.
 *
 * ## Drawing
 *
 * With a draw `dragmode` the runtime hands drags on a subplot to {@link ShapesView.drawShape}
 * (see `draw.ts`): the new shape previews at half its `newshape` opacity and is committed with one
 * GUI `relayout` of the whole `shapes` list, as in Plotly. Clicking an `editable` shape (drawn
 * shapes are) makes it the active shape (`layout.activeshape` style) unless
 * `config.edits.shapePosition` is on; the `eraseshape` modebar button removes it.
 */
import { localize } from '@mk7s/holochart-core';
import {
  createLazyFillPrimitive,
  LinePrimitive,
  type LazyFillPrimitive,
} from '@mk7s/holochart-render';
import type {
  ComponentDrawContext,
  ComponentPointerEvent,
  ComponentUpdatePlan,
  ComponentView,
  DrawGesture,
} from '@mk7s/holochart-runtime';
import type { LabelItem } from '../axes/geometry.ts';
import type { FullFont } from '../shared/text.ts';
import { TextBatch } from '../shared/batches.ts';
import { editEnabled, editHandleBox, updateEditControls } from '../shared/editing.ts';
import type { EditablePosition } from '../shared/edit-controls.ts';
import { findChart, fireAndForget } from '../shared/host.ts';
import { setShapeEraser, shapesOf } from '../shared/shapes.ts';
import { handleLinkPointer } from '../shared/text.ts';
import { classTransform, LayerHost, type LayerPlacement } from '../shared/layers.ts';
import { shapeGeometry, type ShapeEnv, type ShapeGeometry } from './geometry.ts';
import { activeshapeOf, drawnOutline, newshapeOf, outlineShape, previewShape } from './outline.ts';
import type { FullShape } from './schema.ts';
import { accumulateShape, shapeStack, type Group } from './batch.ts';
import { dragOverride, hitShape, type Drag } from './drag.ts';
import { subplotOf } from './shapes.ts';

const CURSORS: Record<string, string> = { start: 'crosshair', end: 'crosshair', move: 'move' };

interface ShapeHandle {
  mode: Drag['mode'];
  name: string;
  x: number;
  y: number;
}

function shapeHandles(geometry: ShapeGeometry): ShapeHandle[] {
  const { ends, rings, shape, x, y } = geometry;
  if (!ends) {
    const ring = rings[0];
    return ring?.x.length
      ? [{ mode: 'move', name: 'Move shape', x: x.toPx(ring.x[0]!), y: y.toPx(ring.y[0]!) }]
      : [];
  }
  const [x0, y0, x1, y1] = [x.toPx(ends[0]), y.toPx(ends[1]), x.toPx(ends[2]), y.toPx(ends[3])];
  const move: ShapeHandle = {
    mode: 'move',
    name: 'Move shape',
    x: (x0 + x1) / 2,
    y: (y0 + y1) / 2,
  };
  if (shape.type === 'line')
    return [
      move,
      { mode: 'start', name: 'Move shape start', x: x0, y: y0 },
      { mode: 'end', name: 'Move shape end', x: x1, y: y1 },
    ];
  const [left, right] = [Math.min(x0, x1), Math.max(x0, x1)];
  const [top, bottom] = [Math.min(y0, y1), Math.max(y0, y1)];
  return [
    move,
    ...(
      [
        { mode: 'resize-nw', name: 'Resize shape from top left', x: left, y: top },
        { mode: 'resize-ne', name: 'Resize shape from top right', x: right, y: top },
        { mode: 'resize-sw', name: 'Resize shape from bottom left', x: left, y: bottom },
        { mode: 'resize-se', name: 'Resize shape from bottom right', x: right, y: bottom },
      ] as const
    ).filter((handle) => hitShape(geometry, handle.x, handle.y) === handle.mode),
  ];
}

/** The active shape's look (plotly.js `activeshape`): its fill (closed shapes) and opacity. */
function activeStyle(s: FullShape, fullLayout: Record<string, unknown>): FullShape {
  const a = activeshapeOf(fullLayout);
  const open = s.type === 'line' || (s.type === 'path' && !/z\s*$/i.test(s.path ?? ''));
  return { ...s, opacity: a.opacity, ...(open ? {} : { fillcolor: a.fillcolor }) };
}

export class ShapesView implements ComponentView {
  #ctx: ComponentDrawContext;
  readonly #layers: LayerHost;
  readonly #fills = new Map<string, { prim: LazyFillPrimitive; key: string }>();
  readonly #lines = new Map<string, { prim: LinePrimitive; key: string }>();
  readonly #texts = new Map<string, TextBatch>();
  #geoms: ShapeGeometry[] = [];
  #editor: ReturnType<typeof updateEditControls>;
  #drag: Drag | undefined;
  /** The shape being drawn (draw `dragmode`s), not yet in `layout.shapes`. */
  #preview: FullShape | undefined;
  /** `_index` of the active shape (clicked, for `eraseshape`). */
  #active: number | undefined;
  /** The chart the eraser is registered for. */
  #chart: object | undefined;

  constructor(ctx: ComponentDrawContext) {
    this.#ctx = ctx;
    this.#layers = new LayerHost(ctx, 'shapes');
    this.#register();
    this.#draw();
  }

  update(ctx: ComponentDrawContext, plan: ComponentUpdatePlan): void {
    this.#ctx = ctx;
    this.#register();
    const s = plan.stages;
    // The active shape must still exist and be activatable (plotly.js drops it otherwise).
    let dropped = false;
    if (this.#active !== undefined) {
      const shape = shapesOf(ctx.fullLayout)[this.#active];
      if (!shape || !this.#canActivate(shape)) {
        this.#active = undefined;
        dropped = true;
      }
    }
    if (
      !dropped &&
      !plan.layout &&
      !s.has('plot') &&
      !s.has('style') &&
      !s.has('calc') &&
      !s.has('ticks')
    ) {
      this.#syncEditor();
      return;
    }
    this.#draw();
  }

  /** Let the `eraseshape` modebar button reach this view (by chart). */
  #register(): void {
    const chart = findChart(this.#ctx);
    if (!chart || chart === this.#chart) return;
    if (this.#chart) setShapeEraser(this.#chart, undefined);
    this.#chart = chart;
    setShapeEraser(chart, () => this.#erase());
  }

  #env(): ShapeEnv {
    return { plotArea: this.#ctx.plotArea, axes: this.#ctx.axes };
  }

  #draw(): void {
    const ctx = this.#ctx;
    const env = this.#env();
    const drag = this.#drag;
    this.#geoms = [];
    const active = this.#active;
    for (const s of shapesOf(ctx.fullLayout)) {
      const over = drag?.index === s._index ? dragOverride(drag, env) : undefined;
      const g = shapeGeometry(s._index === active ? activeStyle(s, ctx.fullLayout) : s, env, over);
      if (g) this.#geoms.push(g);
    }
    if (this.#preview) {
      const g = shapeGeometry(this.#preview, env);
      if (g) this.#geoms.push(g);
    }
    this.#layers.begin(ctx);
    const groups = new Map<string, Group>();
    const labels = new Map<string, { placement: LayerPlacement; items: LabelItem[] }>();
    for (const g of this.#geoms) {
      const req = {
        stack: shapeStack(g.shape, g.x, g.y),
        clipX: g.x.clip,
        clipY: g.y.clip,
        subplot: subplotOf(ctx.subplots, g.x.owner, g.y.owner),
      };
      const cls = `${g.x.axis?.id ?? 'px'}|${g.y.axis?.id ?? 'px'}`;
      for (const placement of this.#layers.place(req)) {
        const fk = `${placement.key}|${cls}|fill|${g.fillRule}`;
        const lk = `${placement.key}|${cls}|line|${g.dash}`;
        const make = (key: string): Group => {
          let grp = groups.get(key);
          if (!grp) {
            grp = { placement, x: g.x.axis, y: g.y.axis, rule: g.fillRule, dash: g.dash };
            groups.set(key, grp);
          }
          return grp;
        };
        const fg = make(fk);
        const lg = make(lk);
        fg.fill ??= { x: [], y: [], rings: [], polygons: [], color: [] };
        lg.line ??= { x: [], y: [], starts: [], color: [], width: [] };
        accumulateShape(g, fg.fill, lg.line);
        if (g.label) {
          let l = labels.get(placement.key);
          if (!l) labels.set(placement.key, (l = { placement, items: [] }));
          l.items.push(g.label);
        }
      }
    }
    this.#upload(groups, labels);
    this.#layers.end();
    this.#syncEditor();
  }

  #syncEditor(): void {
    const ctx = this.#ctx;
    const fields: EditablePosition[] = [];
    if (!ctx.exporting && !ctx.fullConfig?.staticPlot) {
      for (const g of this.#geoms) {
        if (g.index < 0 || !this.#canEdit(g.shape)) continue;
        for (const { mode, x, y, name } of shapeHandles(g)) {
          fields.push({
            key: `${g.index}-${mode}`,
            name: `${localize(ctx.fullLayout, name)} ${g.index + 1}`,
            box: editHandleBox(x, y),
            move: (dx, dy) => this.#commit({ index: g.index, mode, base: g, x0: x, y0: y, dx, dy }),
          });
        }
      }
    }
    this.#editor = updateEditControls(this.#editor, ctx, fields);
  }

  #upload(
    groups: Map<string, Group>,
    labels: Map<string, { placement: LayerPlacement; items: LabelItem[] }>,
  ): void {
    const ctx = this.#ctx;
    const usedFills = new Set<string>();
    const usedLines = new Set<string>();
    for (const [key, grp] of groups) {
      const t = classTransform(grp.x, grp.y, grp.placement.world);
      const { viewport, order } = grp.placement;
      const f = grp.fill;
      if (f && f.polygons.length > 0) {
        usedFills.add(key);
        const data = {
          x: Float64Array.from(f.x),
          y: Float64Array.from(f.y),
          rings: f.rings,
          polygons: f.polygons,
          color: Float32Array.from(f.color),
          fillRule: grp.rule,
        };
        const k = JSON.stringify(f);
        let e = this.#fills.get(key);
        if (!e) {
          const prim = createLazyFillPrimitive(ctx.primitives, data);
          prim.object.renderOrder = order;
          ctx.add(prim, viewport);
          this.#fills.set(key, (e = { prim, key: k }));
        } else if (e.key !== k) {
          e.prim.update(data);
          e.key = k;
        }
        e.prim.setTransform(t);
      }
      const l = grp.line;
      if (l && l.x.length > 0) {
        usedLines.add(key);
        const k = JSON.stringify(l);
        let e = this.#lines.get(key);
        if (!e) {
          const prim = new LinePrimitive(ctx.primitives, {});
          prim.object.renderOrder = order + 0.25;
          ctx.add(prim, viewport);
          this.#lines.set(key, (e = { prim, key: '' }));
        }
        if (e.key !== k) {
          e.prim.update({
            x: Float64Array.from(l.x),
            y: Float64Array.from(l.y),
            starts: l.starts,
            color: Float32Array.from(l.color),
            width: Float32Array.from(l.width),
            dash: grp.dash,
            cap: 'butt',
            join: 'miter',
          });
          e.key = k;
        }
        e.prim.setTransform(t);
      }
    }
    for (const [key, e] of this.#fills) {
      if (usedFills.has(key)) continue;
      ctx.remove(e.prim);
      this.#fills.delete(key);
    }
    for (const [key, e] of this.#lines) {
      if (usedLines.has(key)) continue;
      ctx.remove(e.prim);
      this.#lines.delete(key);
    }
    for (const [key, { placement, items }] of labels) {
      let batch = this.#texts.get(key);
      if (!batch) {
        batch = new TextBatch(ctx, ctx.primitives, placement.viewport, placement.order + 0.5);
        this.#texts.set(key, batch);
      }
      batch.setTransform(placement.world);
      batch.set(items);
    }
    for (const [key, batch] of this.#texts) {
      if (labels.has(key)) continue;
      batch.dispose();
      this.#texts.delete(key);
    }
  }

  #canEdit(s: FullShape): boolean {
    return s.editable || this.#editsShapePosition();
  }

  /** plotly.js `couldHaveActiveShape` and `editable`: shapes clicked to select them. */
  #canActivate(s: FullShape): boolean {
    return s.editable && !this.#editsShapePosition();
  }

  /** `config.edits.shapePosition`, or `config.editable` unless the input opts out. */
  #editsShapePosition(): boolean {
    return editEnabled(this.#ctx, 'shapePosition');
  }

  #setActive(index: number | undefined): void {
    if (index === this.#active) return;
    this.#active = index;
    this.#draw();
    this.#ctx.invalidate();
  }

  /** Remove the active shape with one GUI `relayout` of `shapes` (plotly.js `eraseActiveShape`). */
  #erase(): boolean {
    const index = this.#active;
    const chart = findChart(this.#ctx);
    if (index === undefined || !chart) return false;
    const list = chart.layout['shapes'];
    if (!Array.isArray(list) || index >= list.length) return false;
    this.#active = undefined;
    fireAndForget(chart.relayout({ shapes: list.filter((_, i) => i !== index) }, { gui: true }));
    return true;
  }

  /** A draw gesture (draw `dragmode`s, E5.5): preview while moving, one `relayout` at the end. */
  drawShape(gesture: DrawGesture): boolean {
    const ctx = this.#ctx;
    const style = newshapeOf(ctx.fullLayout);
    const outline =
      gesture.phase === 'cancel'
        ? undefined
        : drawnOutline(gesture.mode, gesture.points, gesture.subplot.rect, style.drawdirection);
    const shape = outline && outlineShape(outline, gesture.subplot, this.#env(), style);
    if (gesture.phase === 'end' && shape) {
      const chart = findChart(ctx);
      if (chart) {
        const list = chart.layout['shapes'];
        const shapes = [...(Array.isArray(list) ? list : []), shape];
        // The preview's primitives stay until the relayout redraws with the new shape instead.
        this.#preview = undefined;
        this.#active = undefined;
        fireAndForget(chart.relayout({ shapes }, { gui: true }).catch(() => this.#redraw()));
        return true;
      }
    }
    this.#preview =
      gesture.phase === 'move' && shape
        ? previewShape(shape, style, ctx.fullLayout.font as FullFont)
        : undefined;
    this.#active = undefined;
    this.#draw();
    ctx.invalidate();
    return true;
  }

  #redraw(): void {
    this.#draw();
    this.#ctx.invalidate();
  }

  handlePointer(event: ComponentPointerEvent): boolean {
    const drag = this.#drag;
    if (drag) {
      if (event.type === 'move') {
        drag.dx = event.x - drag.x0;
        drag.dy = event.y - drag.y0;
        event.cursor = CURSORS[drag.mode] ?? `${drag.mode.slice(7)}-resize`;
        this.#draw();
        this.#ctx.invalidate();
      } else if (event.type === 'up' || event.type === 'leave') {
        this.#drag = undefined;
        const pending = this.#commit(drag);
        if (pending) fireAndForget(pending);
      }
      return event.type !== 'leave';
    }
    // Links in shape labels (E2.10).
    for (const batch of this.#texts.values()) {
      if (handleLinkPointer(event, batch.linkAt(event.x, event.y))) return true;
    }
    if (event.type !== 'move' && event.type !== 'down' && event.type !== 'click') return false;
    // Topmost first: upper-layer shapes, then later shapes.
    const order = [...this.#geoms].sort(
      (a, b) =>
        Number(b.shape.layer === 'above') - Number(a.shape.layer === 'above') || b.index - a.index,
    );
    for (const g of order) {
      if (g.index < 0 || !this.#canEdit(g.shape)) continue;
      const mode = hitShape(g, event.x, event.y);
      if (!mode) continue;
      event.cursor = CURSORS[mode] ?? `${mode.slice(7)}-resize`;
      if (event.type === 'down' && event.button === 0) {
        this.#drag = { index: g.index, mode, base: g, x0: event.x, y0: event.y, dx: 0, dy: 0 };
      } else if (event.type === 'click') {
        const chart = findChart(this.#ctx);
        chart?.emit('clickshape', {
          index: g.index,
          shape: (chart.layout['shapes'] as unknown[] | undefined)?.[g.index],
          fullShape: g.shape,
          ...(event.native ? { event: event.native } : {}),
        });
        if (this.#canActivate(g.shape)) this.#setActive(g.index);
      }
      return true;
    }
    // A press anywhere else deactivates the active shape (and goes on to the chart).
    if (event.type === 'down' && this.#active !== undefined) this.#setActive(undefined);
    return false;
  }

  #commit(drag: Drag): Promise<unknown> | undefined {
    const chart = findChart(this.#ctx);
    if (!chart || (drag.dx === 0 && drag.dy === 0)) {
      this.#draw();
      return;
    }
    const update: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(dragOverride(drag, this.#env()))) {
      update[`shapes[${drag.index}].${k}`] = v;
    }
    return chart.relayout(update, { gui: true });
  }

  dispose(): void {
    const ctx = this.#ctx;
    if (this.#chart) setShapeEraser(this.#chart, undefined);
    this.#editor?.dispose();
    this.#chart = undefined;
    for (const e of this.#fills.values()) ctx.remove(e.prim);
    for (const e of this.#lines.values()) ctx.remove(e.prim);
    for (const b of this.#texts.values()) b.dispose();
    this.#fills.clear();
    this.#lines.clear();
    this.#texts.clear();
    this.#layers.dispose();
  }
}
