import { localize } from '@mk7s/holochart-core';
import type { ComponentDrawContext } from '@mk7s/holochart-runtime';
import type { LabelItem } from '../axes/geometry.ts';
import type { EditableField } from '../shared/edit-controls.ts';
import { findChart, fireAndForget } from '../shared/host.ts';
import { shiftedAnchor } from '../shared/placement.ts';
import type { LegendEntry } from './layout.ts';
import type { LegendScene } from './legend.ts';
import type { FullLegend } from './schema.ts';

export interface LegendEditItem {
  label: LabelItem;
  entry?: LegendEntry;
}

export function legendEditFields(
  ctx: ComponentDrawContext,
  id: string,
  box: NonNullable<LegendScene['box']>,
  items: readonly LegendEditItem[],
  offset: number,
  movable: boolean,
): EditableField[] {
  const chart = findChart(ctx);
  const fields: EditableField[] = [];
  if (!chart) return fields;
  const legend = ctx.fullLayout[id] as FullLegend;
  for (const { label, entry } of items) {
    const y = label.y - offset;
    if (y < box.top || y > box.top + box.height) continue;
    fields.push({
      key: entry ? `trace-${entry.index}` : 'title',
      name: entry
        ? `${localize(ctx.fullLayout, 'Edit legend name')} ${entry.name}`
        : localize(ctx.fullLayout, 'Edit legend title'),
      value: entry ? (entry.markup ?? entry.name) : legend.title.text,
      label: { ...label, y },
      commit: (text) =>
        fireAndForget(
          entry
            ? chart.restyle({ name: text }, [entry.index], { gui: true })
            : chart.relayout({ [`${id}.title.text`]: text }, { gui: true }),
        ),
    });
  }
  if (movable) {
    fields.push({
      key: 'position',
      name: localize(ctx.fullLayout, 'Move legend') + (id === 'legend' ? '' : ` ${id.slice(6)}`),
      box,
      drag: true,
      move: (dx, dy) => {
        const { x, y } = shiftedAnchor(legend, ctx, dx, dy, box);
        return chart.relayout(
          {
            [`${id}.x`]: Math.max(-2, Math.min(3, x)),
            [`${id}.y`]: Math.max(-2, Math.min(3, y)),
          },
          { gui: true },
        );
      },
    });
  }
  return fields;
}
