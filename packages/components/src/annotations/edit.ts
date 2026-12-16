import { localize } from '@mk7s/holochart-core';
import type { ComponentDrawContext } from '@mk7s/holochart-runtime';
import type { EditableField } from '../shared/edit-controls.ts';
import { editHandleBox } from '../shared/editing.ts';
import { findChart, fireAndForget } from '../shared/host.ts';
import type { AnnotationGeometry } from './layout.ts';
import { annotationsOf } from './schema.ts';

export function annotationEditFields(
  ctx: ComponentDrawContext,
  geometries: readonly AnnotationGeometry[],
  flags: { text: boolean; position: boolean; tail: boolean },
  move: (
    index: number,
    kind: 'position' | 'tail',
    dx: number,
    dy: number,
  ) => Promise<unknown> | undefined,
): EditableField[] {
  const chart = findChart(ctx);
  const fields: EditableField[] = [];
  if (!chart) return fields;
  const byIndex = flags.text
    ? new Map(annotationsOf(ctx.fullLayout).map((item) => [item._index, item.text]))
    : undefined;
  for (const g of geometries) {
    const { index, label } = g;
    if (index < 0) continue;
    const value = byIndex?.get(index);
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
        move: (dx, dy) => move(index, 'position', dx, dy),
      });
    }
    if (flags.tail && g.arrow) {
      fields.push({
        key: `tail-${index}`,
        name: `${localize(ctx.fullLayout, 'Move annotation arrow tail')} ${index + 1}`,
        box: editHandleBox(g.tail.x, g.tail.y),
        move: (dx, dy) => move(index, 'tail', dx, dy),
      });
    }
  }
  return fields;
}
