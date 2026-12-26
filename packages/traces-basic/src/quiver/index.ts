/**
 * The `quiver` trace module (CHART-7): vector fields as arrows. Registered with
 * `register(quiver)` (ADR-019).
 */
import type { SyncTraceModule } from '@mk7s/holochart-runtime';
import { coloraxisLayoutSchema } from '../shared/colorscale.ts';
import { quiverAttributes } from './attributes.ts';
import { calcQuiver, quiverExtremes, type QuiverCalc } from './calc.ts';
import { quiverColorbar } from './colors.ts';
import { supplyQuiverDefaults, supplyQuiverLayoutDefaults } from './defaults.ts';
import { describeQuiver } from './describe.ts';
import { quiverEventData, quiverHoverPoints, quiverSelectPoints } from './hover.ts';
import { quiverRenderer } from './plot.ts';

/**
 * Arrows for a vector field.
 *
 * @experimental
 * @example
 * ```ts
 * register(quiver);
 * createChart(el, { data: [{ type: 'quiver', x: [0, 1], y: [0, 1], u: [1, 0], v: [0, 1] }] });
 * ```
 */
export const quiver: SyncTraceModule<QuiverCalc, typeof quiverAttributes.children> = {
  type: 'quiver',
  categories: ['cartesian', 'showLegend', 'scatter-like'],
  schema: quiverAttributes,
  layoutSchema: coloraxisLayoutSchema,
  meta: {
    description:
      'Vector fields: an arrow per point, sized and turned by its `u` and `v` components, with an optional colorscale. For wind, currents, gradients and forces.',
    docsPage: 'quiver',
    plotlyEquivalent: 'quiver',
  },
  supplyDefaults: supplyQuiverDefaults,
  supplyLayoutDefaults: supplyQuiverLayoutDefaults,
  calc: calcQuiver,
  extremes: quiverExtremes,
  plot: quiverRenderer,
  hoverPoints: quiverHoverPoints,
  selectPoints: quiverSelectPoints,
  eventData: quiverEventData,
  legendIcon: (trace) => {
    const { color, line } = trace['marker'] as { color?: unknown; line: { width: number } };
    return {
      kind: 'line',
      line: { ...(typeof color === 'string' ? { color } : {}), width: Math.min(line.width, 10) },
    };
  },
  colorbar: quiverColorbar,
  describe: describeQuiver,
};

export { quiverAttributes } from './attributes.ts';
export type { QuiverCalc } from './calc.ts';
