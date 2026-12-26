/**
 * What the sankey view adds to `hover.ts`: the links a hover lights up, and the event point of a
 * click that the view handles itself. Only the view uses them, so they load with it.
 */
import type { ChartPoint } from '@mk7s/holochart-runtime';
import { hoverLabels, partHoverinfo, type SankeyHit } from './hover.ts';
import type { SankeyModel } from './model.ts';

/** Links a hover highlights (link positions): those of a node, or a link, plus their label mates. */
export function highlightOf(model: SankeyModel, hit: SankeyHit | undefined): Set<number> {
  const out = new Set<number>();
  if (!hit || partHoverinfo(model.trace, hit.kind) === 'skip') return out;
  const links = model.links;
  if (hit.kind === 'link') out.add(hit.i);
  else links.forEach((l, k) => (l.source === hit.i || l.target === hit.i) && out.add(k));
  // Plotly also highlights every link sharing a (non-empty) label with a highlighted one.
  const labels = new Set<string>();
  for (const k of out) if (links[k]!.link.label !== '') labels.add(links[k]!.link.label);
  if (labels.size > 0) links.forEach((l, k) => labels.has(l.link.label) && out.add(k));
  return out;
}

/**
 * A Plotly-shaped event point for a node the view handled itself (a click on a draggable node,
 * whose press the view took): the fields `hoverPoints` reports, plus `data`, `fullData`,
 * `curveNumber`, `pointNumber` and the label anchor `bbox`, as the runtime builds them. None
 * when `hoverinfo` skips the part.
 */
export function eventPoint(
  model: SankeyModel,
  hit: SankeyHit,
  curveNumber: number,
  data: unknown,
): ChartPoint | undefined {
  const label = hoverLabels(model, hit, 'closest')[0];
  if (!label) return undefined;
  const { fields, index, x, y } = label;
  return {
    ...fields,
    data,
    fullData: model.trace,
    curveNumber,
    pointIndex: index,
    bbox: { x0: x, x1: x, y0: y, y1: y },
  } as unknown as ChartPoint;
}
