import { localize } from '@mk7s/holochart-core';
import type { ComponentDrawContext } from '@mk7s/holochart-runtime';
import type { EditableField } from '../shared/edit-controls.ts';
import { editHandleBox } from '../shared/editing.ts';
import { findChart, fireAndForget } from '../shared/host.ts';
import { autoAnchorAt } from '../shared/placement.ts';
import { oracleMeasure } from '../shared/text.ts';
import { annotationEnv, pxToRef, refCenter, refToPx, type AnnotationGeometry } from './layout.ts';
import { annotationsOf } from './schema.ts';

/**
 * Move an annotation's anchor point, or its arrow's tail, by `dx`/`dy` px in one `relayout`.
 * `undefined` when there is nothing to move.
 */
export function moveAnnotation(
  ctx: ComponentDrawContext,
  geometry: Pick<AnnotationGeometry, 'index' | 'box' | 'width' | 'height'>,
  kind: 'position' | 'tail',
  dx: number,
  dy: number,
): Promise<unknown> | undefined {
  const chart = findChart(ctx);
  const a = annotationsOf(ctx.fullLayout).find((item) => item._index === geometry.index);
  if (!chart || !a || (dx === 0 && dy === 0)) return undefined;
  const env = annotationEnv(ctx, oracleMeasure);
  const { box, width, height } = geometry;
  const update: Record<string, unknown> = {};
  for (const letter of ['x', 'y'] as const) {
    const horizontal = letter === 'x';
    const d = horizontal ? dx : dy;
    const name = kind === 'tail' ? (`a${letter}` as const) : letter;
    const ref = a[`${name}ref`];
    const value = a[name];
    const at = (px: number | undefined): unknown =>
      px === undefined ? undefined : pxToRef(ref, px + d, letter, env);
    update[`annotations[${a._index}].${name}`] =
      ref === 'pixel'
        ? Number(value ?? 0) + d
        : !a.showarrow && a[`${letter}anchor`] === 'auto' && /paper|domain/.test(ref)
          ? autoAnchorAt((f) =>
              Number(
                at(
                  horizontal
                    ? box.cx - a.xshift + (f - 0.5) * width
                    : box.cy + a.yshift - (f - 0.5) * height,
                ),
              ),
            )
          : at(
              refToPx(
                ref,
                value ?? (name === letter ? refCenter(ref, letter, env) : undefined),
                letter,
                env,
              ),
            );
  }
  return chart.relayout(update, { gui: true });
}

export function annotationEditFields(
  ctx: ComponentDrawContext,
  geometries: readonly AnnotationGeometry[],
  flags: { text: boolean; position: boolean; tail: boolean },
): EditableField[] {
  const chart = findChart(ctx);
  const fields: EditableField[] = [];
  if (!chart) return fields;
  const annotations = flags.text ? annotationsOf(ctx.fullLayout) : [];
  for (const g of geometries) {
    const { index, label } = g;
    if (index < 0) continue;
    const value = annotations.find((item) => item._index === index)?.text;
    const path = `annotations[${index}].text`;
    if (label && typeof value === 'string')
      fields.push({
        key: path,
        name: `${localize(ctx.fullLayout, 'Edit annotation')} ${index + 1}`,
        value,
        label,
        commit: (text) => fireAndForget(chart.relayout({ [path]: text }, { gui: true })),
      });
    if (flags.position) {
      const point = g.arrow ? g.head : { x: g.box.cx, y: g.box.cy };
      fields.push({
        key: `position-${index}`,
        name: `${localize(ctx.fullLayout, 'Move annotation')} ${index + 1}`,
        box: editHandleBox(point.x, point.y),
        move: (dx, dy) => moveAnnotation(ctx, g, 'position', dx, dy),
      });
    }
    if (flags.tail && g.arrow) {
      fields.push({
        key: `tail-${index}`,
        name: `${localize(ctx.fullLayout, 'Move annotation arrow tail')} ${index + 1}`,
        box: editHandleBox(g.tail.x, g.tail.y),
        move: (dx, dy) => moveAnnotation(ctx, g, 'tail', dx, dy),
      });
    }
  }
  return fields;
}
