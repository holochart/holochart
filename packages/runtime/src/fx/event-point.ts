/** What events report about a point (`click`, `hover`, `selected`), shared by drawing and hover. */
import type { HoverPoint } from '../contracts.ts';
import type { ChartPoint } from '../events.ts';
import type { HoverEntry } from './hover.ts';
import { perPoint, traceAttr } from './point-values.ts';

export function dataValue(entry: HoverEntry, p: HoverPoint, letter: 'x' | 'y'): unknown {
  const v = p[letter];
  return v !== undefined ? v : perPoint(entry.trace[letter], p.pointIndex);
}

/** Container px of a hover point's label anchor. */
export function anchorOf(entry: HoverEntry, p: HoverPoint): { x: number; y: number } {
  const r = entry.rect;
  return { x: r.x + p.px, y: r.y + r.height - p.py };
}

/** A Plotly-shaped event point (plan E6.1: `data`, `fullData`, `curveNumber`, `pointNumber`, …). */
export function buildPoint(entry: HoverEntry, p: HoverPoint, withBbox: boolean): ChartPoint {
  const i = p.pointIndex;
  const trace = entry.trace;
  const out: Record<string, unknown> = { ...(p.fields ?? {}) };
  out['data'] = entry.input;
  out['fullData'] = trace;
  out['curveNumber'] = entry.index;
  // `pointIndex < 0`: no data point behind the hover (a scatter fill); Plotly omits the index.
  // Grid cells report `[row, column]`, as Plotly's heatmaps do.
  if (i >= 0) {
    out['pointNumber'] = p.cell ? [...p.cell] : i;
    out['pointIndex'] = p.cell ? [...p.cell] : i;
  }
  if (p.pointIndices) out['pointNumbers'] = p.pointIndices;
  // Domain traces have no x/y (pie reports label/value/percent through `fields`).
  const x = dataValue(entry, p, 'x');
  const y = dataValue(entry, p, 'y');
  if (x !== undefined || entry.subplot) out['x'] = x;
  if (y !== undefined || entry.subplot) out['y'] = y;
  const z = p.fields?.['z'];
  if (z !== undefined) out['z'] = z;
  const customdata = perPoint(traceAttr(trace, entry.input, 'customdata'), i, p.cell);
  if (customdata !== undefined) out['customdata'] = customdata;
  const text = p.text ?? perPoint(trace['text'], i, p.cell);
  if (text !== undefined) out['text'] = text;
  const hovertext = perPoint(traceAttr(trace, entry.input, 'hovertext'), i, p.cell);
  if (hovertext !== undefined) out['hovertext'] = hovertext;
  if (entry.ctx.xaxis) out['xaxis'] = entry.ctx.xaxis;
  if (entry.ctx.yaxis) out['yaxis'] = entry.ctx.yaxis;
  if (withBbox) {
    const a = anchorOf(entry, p);
    out['bbox'] = { x0: a.x, x1: a.x, y0: a.y, y1: a.y };
  }
  return out as unknown as ChartPoint;
}
