import { attr, supplyExtrusionDefaults, withExtrusion } from '@mk7s/holochart-core';
import { extrudeFills, type Primitive } from '@mk7s/holochart-render';
import type { TraceModule, TracePlotContext, TraceView } from '@mk7s/holochart-runtime';
import { scatter } from '@mk7s/holochart-traces-basic';

/** A `depth` attribute described for one trace type (the description is stripped in builds). */
/*#__NO_SIDE_EFFECTS__*/
function depthAttribute(description: string) {
  return attr.any({ dflt: 0, editType: 'plot', animatable: true, description });
}

/**
 * `module` extended with the extrusion attributes, its own `depth` attribute if given; `filled`:
 * they apply to filled traces only (scatter: other traces keep their defaulted attributes).
 */
/*#__NO_SIDE_EFFECTS__*/
function extruded(
  module: TraceModule,
  depth?: ReturnType<typeof depthAttribute>,
  filled?: boolean,
): TraceModule {
  const m = withExtrusion(module);
  const { children, ...meta } = m.schema;
  return {
    ...m,
    ...(depth && { schema: attr.object({ ...children, depth }, meta) }),
    ...(filled && {
      supplyDefaults(traceIn, traceOut, ctx) {
        module.supplyDefaults(traceIn, traceOut, ctx);
        const fill = (traceOut as { fill?: unknown }).fill;
        if (traceOut.visible !== false && fill && fill !== 'none') supplyExtrusionDefaults(ctx);
      },
    }),
  };
}

/**
 * `module`'s views, each drawing its fill as a slab when the trace has `depth` (area, plan E8.9):
 * the primitives a view adds are recorded and handed to render's `extrudeFills` after every
 * update, which extrudes the fill and lifts the others (lines, markers, labels, error bars) onto
 * the slab's front.
 */
/*#__NO_SIDE_EFFECTS__*/
function withExtrudedFill(module: TraceModule): TraceModule {
  const plot = module.plot!;
  return {
    ...module,
    plot: {
      create(ctx) {
        const added = new Set<Primitive<unknown>>();
        const capture = (c: TracePlotContext): TracePlotContext => ({
          ...c,
          add: (p, viewport) => (added.add(p as Primitive<unknown>), c.add(p, viewport)),
        });
        const view = plot.create(capture(ctx));
        const out: TraceView = {
          update(c, plan) {
            view.update(capture(c), plan);
            extrudeFills(c, out, added);
          },
          handlePointer: (e) => view.handlePointer?.(e),
          dispose: () => view.dispose?.(),
        };
        extrudeFills(ctx, out, added);
        return out;
      },
    },
  };
}

/**
 * `scatter` with `depth`, `bevel` and `material` for its fill (area, plan E8.9): the full bundle
 * registers it.
 */
export const extrudedScatter: TraceModule = /* @__PURE__ */ withExtrudedFill(
  extruded(
    scatter as TraceModule,
    depthAttribute(
      "Fill extrusion (Holochart extension, 2.5D, with `fill`): the thickness in CSS px of the slab the fill becomes, or a percentage of the plot area's width; lines, markers and labels are drawn on its front face. Filled traces share the depth, so stacked areas form layers of one slab. 0 (default) draws the trace flat.",
    ),
    true,
  ),
);
