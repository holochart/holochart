import type { FullTrace } from '@mk7s/holochart-core';
import type { LegendGlyph, LegendIconContext } from '@mk7s/holochart-runtime';
import { cssStops, zColorMapping } from './colorscale.ts';

/**
 * Legend glyph (only shown with `showlegend: true`): a swatch of the colorscale's middle.
 * @internal
 */
export function heatmapLegendIcon(trace: FullTrace, ctx?: LegendIconContext): LegendGlyph {
  const stops = ctx ? cssStops(zColorMapping(trace, ctx.fullLayout, [0, 1])) : [];
  const mid = stops[Math.floor(stops.length / 2)]?.[1] ?? '#888';
  return { kind: 'fill', fill: { color: mid } };
}

/**
 * three.js `renderOrder` of heatmap-like traces, as traces-basic orders every trace (plan E2.14):
 * `zorder`, then Plotly's layer of the type (heatmaps and contours under bars and scatter), then
 * trace order. Ranks and steps match `traces-basic/src/shared/render-order.ts`.
 * @internal
 */
export function heatmapRenderOrder(trace: FullTrace, index: number): number {
  const rank = trace.type === 'histogram2dcontour' || trace.type === 'contour' ? 3 : 1;
  const z = typeof trace['zorder'] === 'number' ? trace['zorder'] : 0;
  return z * 1e6 + rank * 1e4 + index;
}
