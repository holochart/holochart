import type { FullTrace } from '@mk7s/holochart-core';
import { sampleColorscale } from '@mk7s/holochart-render';
import type { LegendGlyph, LegendGlyphPart, LegendIconContext } from '@mk7s/holochart-runtime';
import { zColorMapping } from './colorscale.ts';

/** Strips of the legend's colorscale swatch, 2 px each. */
const SWATCH_STRIPS = 15;

/**
 * The colorscale of a trace from left to right, 30 px wide, between two heights from the middle of
 * the legend item (Plotly's gradient swatch).
 * @internal
 */
export function colorscaleSwatch(
  trace: FullTrace,
  ctx: LegendIconContext,
  y0 = -3,
  y1 = 3,
): LegendGlyphPart[] {
  const { colorscale, reversescale } = zColorMapping(trace, ctx.fullLayout, [0, 1]);
  return Array.from({ length: SWATCH_STRIPS }, (_, i) => {
    const t = (i + 0.5) / SWATCH_STRIPS;
    const x = 2 * i - SWATCH_STRIPS;
    const [r, g, b, a] = sampleColorscale(colorscale, reversescale ? 1 - t : t);
    const rgb = [r, g, b].map((v) => Math.round(255 * v));
    return { rect: [x, y0, x + 2, y1], color: `rgba(${rgb.join(', ')}, ${a})` };
  });
}

/**
 * Legend glyph (only shown with `showlegend: true`): the colorscale.
 * @internal
 */
export function heatmapLegendIcon(trace: FullTrace, ctx?: LegendIconContext): LegendGlyph {
  return ctx
    ? { kind: 'parts', parts: colorscaleSwatch(trace, ctx) }
    : { kind: 'fill', fill: { color: '#888' } };
}

/**
 * three.js `renderOrder` of heatmap-like traces, as traces-basic orders every trace (plan E2.14):
 * `zorder`, then Plotly's layer of the type (heatmaps and contours under bars and scatter), then
 * trace order. Ranks and steps match `traces-basic/src/shared/render-order.ts`.
 * @internal
 */
export function heatmapRenderOrder(trace: FullTrace, index: number): number {
  const { type } = trace;
  const rank = type === 'contourcarpet' ? 2 : /contour$/.test(type) ? 3 : 1;
  const z = typeof trace['zorder'] === 'number' ? trace['zorder'] : 0;
  return z * 1e6 + rank * 1e4 + index;
}
