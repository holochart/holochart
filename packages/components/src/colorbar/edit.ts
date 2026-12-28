import { localize, type FullTrace } from '@mk7s/holochart-core';
import type { Chart, ComponentDrawContext } from '@mk7s/holochart-runtime';
import type { EditableField } from '../shared/edit-controls.ts';
import { findChart, fireAndForget } from '../shared/host.ts';
import { shiftedAnchor } from '../shared/placement.ts';
import { fullColorbar, type ColorbarEntry, type ColorbarScene } from './layout.ts';

/** Find the input container that supplied the drawn bar's defaulted attributes. */
function traceColorbarPath(trace: FullTrace, attributes: ColorbarEntry['spec']['attributes']) {
  if (trace['colorbar'] === attributes) return 'colorbar';
  for (const key of ['marker', 'line', 'node']) {
    const container = trace[key] as Record<string, unknown> | undefined;
    if (container?.['colorbar'] === attributes) return `${key}.colorbar`;
  }
  return undefined;
}

function colorbarWriter(chart: Chart, data: readonly FullTrace[], entry: ColorbarEntry) {
  const axis = entry.spec.coloraxis;
  const name = entry.key.split('.')[0];
  const trace = axis ? undefined : data.find((t) => `trace${t._index}` === name);
  const path = axis ? `${axis}.colorbar` : trace && traceColorbarPath(trace, entry.spec.attributes);
  if (!path) return undefined;
  return (changes: Record<string, unknown>): Promise<unknown> => {
    const update = Object.fromEntries(
      Object.entries(changes).map(([key, value]) => [`${path}.${key}`, value]),
    );
    return trace
      ? chart.restyle(update, [trace._index], { gui: true })
      : chart.relayout(update, { gui: true });
  };
}

export function colorbarEditFields(
  ctx: ComponentDrawContext,
  bars: readonly { entry: ColorbarEntry; scene: ColorbarScene }[],
  editable: boolean,
  movable: boolean,
): EditableField[] {
  const chart = findChart(ctx);
  const fields: EditableField[] = [];
  if (!chart) return fields;
  for (const { entry, scene } of bars) {
    const write = colorbarWriter(chart, ctx.fullData, entry);
    if (!write) continue;
    const colorbar = fullColorbar(entry.spec.attributes);
    if (editable && scene.title) {
      fields.push({
        key: entry.key,
        name: `${localize(ctx.fullLayout, 'Edit colorbar title')} ${entry.key}`,
        label: scene.title,
        value: colorbar.title.text,
        commit: (text) => fireAndForget(write({ 'title.text': text })),
      });
    }
    if (movable) {
      fields.push({
        key: `move-${entry.key}`,
        name: `${localize(ctx.fullLayout, 'Move colorbar')} ${entry.key}`,
        box: scene.box,
        drag: true,
        move: (dx, dy) => write(shiftedAnchor(colorbar, ctx, dx, dy, scene.box)),
      });
    }
  }
  return fields;
}
