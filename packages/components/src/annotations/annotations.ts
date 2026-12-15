/**
 * The annotations component (plan E5.4): `layout.annotations[]` text with optional arrows,
 * anchored to data, axis domains or paper, drawn in the overlay.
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
 * (`ComponentView.handlePointer`): a click emits `clickannotation`; with `config.editable` or
 * `config.edits.annotationPosition` dragging the text (no arrow) or the arrow head moves the anchor
 * (`x`/`y`); with `annotationTail` dragging the text of an arrow annotation moves the tail
 * (`ax`/`ay`). The drag previews locally and commits one `relayout` on release.
 */
import type { RGBA } from '@mk7s/holochart-render';
import type { ComponentDrawContext, ComponentModule } from '@mk7s/holochart-runtime';
import type { LabelItem } from '../axes/geometry.ts';
import { oracleMeasure, type MeasureLine } from '../shared/text.ts';
import {
  annotationGeometry,
  boxCorners,
  subplotTitlePush,
  type AnnotationEnv,
  type AnnotationGeometry,
  type DragOffset,
  type Point,
} from './layout.ts';
import { annotationsRenderer } from './renderer.ts';
import { annotationsAttributes, annotationsOf, supplyAnnotationDefaults } from './schema.ts';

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

/** Every annotation's geometry for a draw context (pure given `measure`). @internal */
export function buildAnnotationGeometries(
  ctx: Pick<ComponentDrawContext, 'fullLayout' | 'width' | 'height' | 'plotArea' | 'axes'>,
  measure: MeasureLine,
  drag?: { index: number; offset: DragOffset },
): AnnotationGeometry[] {
  const env = envOf(ctx, measure);
  const out: AnnotationGeometry[] = [];
  for (const a of annotationsOf(ctx.fullLayout)) {
    const g = annotationGeometry(a, env, drag?.index === a._index ? drag.offset : undefined);
    if (g) out.push(g);
  }
  return out;
}

export function envOf(
  ctx: Pick<ComponentDrawContext, 'width' | 'height' | 'plotArea' | 'axes'>,
  measure: MeasureLine,
): AnnotationEnv {
  return {
    size: { width: ctx.width, height: ctx.height },
    plotArea: ctx.plotArea,
    axes: ctx.axes,
    measure,
  };
}

export { annotationsOf } from './schema.ts';

/** The annotations component (`layout.annotations`, E5.4). */
export const annotationsComponent: ComponentModule = {
  name: 'annotations',
  order: 40,
  layoutSchema: { annotations: annotationsAttributes },
  supplyLayoutDefaults(_layoutIn, layoutOut, ctx) {
    supplyAnnotationDefaults(layoutOut, ctx);
  },
  // Only `makeSubplots` titles on the top row push (see `subplotTitlePush`).
  pushMargin: (ctx) => subplotTitlePush(ctx.fullLayout, oracleMeasure),
  draw: annotationsRenderer,
};
