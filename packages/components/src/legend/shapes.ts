import type { FullLayout } from '@mk7s/holochart-core';
import type { LegendGlyph } from '@mk7s/holochart-runtime';
import type { FullShape } from '../shapes/schema.ts';
import { contrastColor, shapesOf as legendShapes } from '../shared/shapes.ts';
import { DEFAULT_RANK, entryExtras, entryText, type LegendEntry } from './layout.ts';

export { legendShapes };

function glyphOf(shape: FullShape, layout: FullLayout): LegendGlyph {
  const { width = 2, dash, color = contrastColor(layout.plot_bgcolor) } = shape.line ?? {};
  const fill = shape.fillcolor ?? 'transparent';
  const plotly = layout.margin?.gutter === undefined;
  if (shape.type === 'line') return { kind: 'line', line: { color, width, dash } };
  if (shape.type === 'circle') {
    return {
      kind: 'marker',
      marker: {
        symbol: 'circle',
        color: fill,
        lineColor: color,
        lineWidth: width,
        size: 12,
        opacity: plotly ? shape.opacity : 1,
      },
    };
  }
  // Plotly's swatch is a square.
  const kind = plotly ? 'bar' : 'fill';
  return { kind, fill: { color: fill, lineColor: color, lineWidth: width } };
}

export function shapeLegendEntries(layout: FullLayout, id: string): LegendEntry[] {
  return legendShapes(layout).flatMap((shape, position) => {
    if (shape.visible === false || !shape.showlegend || (shape.legend ?? 'legend') !== id)
      return [];
    const name =
      shape.name || shape.label?.text || shape.templateitemname || `shape ${position + 1}`;
    return [
      {
        index: ~position,
        ...entryText(name),
        group: shape.legendgroup ?? '',
        rank: shape.legendrank ?? DEFAULT_RANK,
        visible: shape.visible,
        glyph: glyphOf(shape, layout),
        ...entryExtras(shape as unknown as Record<string, unknown>),
      },
    ];
  });
}
