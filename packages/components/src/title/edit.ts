import { localize } from '@mk7s/holochart-core';
import type { ComponentDrawContext } from '@mk7s/holochart-runtime';
import type { LabelItem } from '../axes/geometry.ts';
import type { EditableField } from '../shared/edit-controls.ts';
import { findChart, fireAndForget } from '../shared/host.ts';

export function titleEditFields(
  ctx: ComponentDrawContext,
  value: string,
  label: LabelItem,
): EditableField[] {
  const chart = findChart(ctx);
  return chart
    ? [
        {
          key: 'title',
          name: localize(ctx.fullLayout, 'Edit chart title'),
          value,
          label,
          commit: (text) => fireAndForget(chart.relayout({ 'title.text': text }, { gui: true })),
        },
      ]
    : [];
}
