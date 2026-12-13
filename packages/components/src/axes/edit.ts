import { localize } from '@mk7s/holochart-core';
import type { AxisInfo, ComponentDrawContext } from '@mk7s/holochart-runtime';
import type { EditableField } from '../shared/edit-controls.ts';
import { findChart, fireAndForget } from '../shared/host.ts';
import type { LabelItem } from './geometry.ts';

export function axisEditFields(
  ctx: ComponentDrawContext,
  titles: readonly { axis: AxisInfo; label: LabelItem }[],
): EditableField[] {
  const chart = findChart(ctx);
  if (!chart) return [];
  return titles.map(({ axis, label }) => {
    const path = `${axis.name}.title.text`;
    const title = axis.full.title as { text?: string };
    return {
      key: path,
      name: `${localize(ctx.fullLayout, 'Edit axis title')} ${axis.id}`,
      value: title.text ?? '',
      label,
      commit: (text) => fireAndForget(chart.relayout({ [path]: text }, { gui: true })),
    };
  });
}
