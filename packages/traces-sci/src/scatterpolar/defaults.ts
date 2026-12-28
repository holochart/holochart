/**
 * `scatterpolar` supply-defaults (plan E11.4), following plotly.js `scatterpolar/defaults.js`:
 * `r` / `theta`, then scatter's own mode, marker, line, text, fill and hover defaults (run through
 * a context restricted to the scatterpolar schema), then `cliponaxis`.
 */
import type { FullTrace, ObjectNode, SchemaNode, TraceDefaultsContext } from '@mk7s/holochart-core';
import type {
  HoverContext,
  HoverPoint,
  HoverQuery,
  LegendIconContext,
  TracePlotContext,
  TraceView,
} from '@mk7s/holochart-runtime';
import {
  coloraxisLayoutSchema,
  scatter,
  scatterArrows,
  type ScatterCalc,
} from '@mk7s/holochart-traces-basic';
import { restrictedContext, supplyRThetaDefaults } from '../polar/defaults.ts';
import { scatterpolarAttributes } from './attributes.ts';

function hasFlag(mode: unknown, flag: string): boolean {
  return typeof mode === 'string' && mode.split('+').includes(flag);
}

/** The parts scatter lends to the modules of the scatter traces of this package. */
export const planarScatterParts = {
  layoutSchema: coloraxisLayoutSchema as Record<string, SchemaNode>,
  supplyLayoutDefaults: (...args: Parameters<NonNullable<typeof scatter.supplyLayoutDefaults>>) =>
    scatter.supplyLayoutDefaults?.(...args),
  legendIcon: (trace: FullTrace, ctx: LegendIconContext) => scatter.legendIcon!(trace, ctx),
  colorbar: (trace: FullTrace, ctx: LegendIconContext) => scatter.colorbar!(trace, ctx),
  arrows: (trace: FullTrace): ReturnType<typeof scatterArrows> => scatterArrows(trace),
  view: (ctx: TracePlotContext<ScatterCalc>): TraceView<ScatterCalc> => scatter.plot!.create(ctx),
  hoverPoints: (
    calc: ScatterCalc,
    trace: FullTrace,
    query: HoverQuery,
    ctx: HoverContext,
  ): HoverPoint[] => scatter.hoverPoints!(calc, trace, query, ctx),
  selectPoints: (...args: Parameters<NonNullable<typeof scatter.selectPoints>>) =>
    scatter.selectPoints!(...args),
  prepareInteraction: (...args: Parameters<NonNullable<typeof scatter.prepareInteraction>>) =>
    scatter.prepareInteraction!(...args),
};

/** Scatter's own defaults for `len` points, restricted to the attributes of `schema`. */
export function supplyPlanarScatterDefaults(
  traceIn: Readonly<Record<string, unknown>>,
  traceOut: FullTrace,
  ctx: TraceDefaultsContext,
  schema: ObjectNode,
  len: number,
): void {
  // Scatter reads the point count from `x` / `y`: give it arrays of that length.
  const points = new Array<undefined>(len);
  scatter.supplyDefaults(
    traceIn,
    traceOut,
    restrictedContext(ctx, schema, {
      x: points,
      y: points,
      'error_x.visible': false,
      'error_y.visible': false,
    }),
  );
}

export function supplyScatterpolarDefaults(
  traceIn: Readonly<Record<string, unknown>>,
  traceOut: FullTrace,
  ctx: TraceDefaultsContext,
): void {
  const len = supplyRThetaDefaults(traceOut, ctx);
  if (len === 0) return;
  supplyPlanarScatterDefaults(traceIn, traceOut, ctx, scatterpolarAttributes, len);
  const mode = traceOut['mode'];
  if (hasFlag(mode, 'markers') || hasFlag(mode, 'text')) ctx.coerce('cliponaxis');
}
