import type { FullLayout } from '@mk7s/holochart-core';
import type { Chart } from '@mk7s/holochart-runtime';
import { fireAndForget } from '../shared/host.ts';
import { legendShapes } from './shapes.ts';
import { legendToggle, type ToggleTrace } from './toggle.ts';

// Shapes use the complement of their full-layout position. Trace IDs stay nonnegative, and
// template-only shapes remain distinct even though all have `_index: -1`.
export function shapeToggleItems(layout: FullLayout | undefined): ToggleTrace[] {
  return legendShapes(layout).map((shape, position) => ({
    index: ~position,
    visible: shape.visible,
    legendgroup: shape.legendgroup ?? '',
    inLegend: shape.showlegend === true,
    legend: shape.legend ?? 'legend',
  }));
}

export function toggleShapeVisibility(
  chart: Chart,
  fullLayout: FullLayout | undefined,
  traces: readonly ToggleTrace[],
  index: number,
  mode: 'toggle' | 'toggleothers',
  groupclick: 'togglegroup' | 'toggleitem',
): void {
  if (chart.destroyed) return;
  const changes = legendToggle(
    [...traces, ...shapeToggleItems(fullLayout)],
    index,
    mode,
    groupclick,
  );
  const indices: number[] = [];
  const visible: (true | 'legendonly')[] = [];
  const layout: Record<string, unknown> = {};
  const shapes = legendShapes(fullLayout);
  let next = Array.isArray(chart.layout['shapes']) ? chart.layout['shapes'].length : 0;
  for (const [i, value] of changes) {
    if (i >= 0) {
      indices.push(i);
      visible.push(value);
      continue;
    }
    const shape = shapes[~i];
    if (!shape) continue;
    if (shape._index >= 0) layout[`shapes[${shape._index}].visible`] = value;
    else if (shape.templateitemname) {
      layout[`shapes[${next++}]`] = { templateitemname: shape.templateitemname, visible: value };
    }
  }
  if (Object.keys(layout).length > 0) {
    fireAndForget(
      indices.length
        ? chart.updateAttributes({ visible }, layout, indices, { gui: true })
        : chart.relayout(layout, { gui: true }),
    );
  } else if (indices.length) {
    fireAndForget(chart.restyle({ visible }, indices, { gui: true }));
  }
}
