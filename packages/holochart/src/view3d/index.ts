/**
 * The full bundle's 2.5D support (plan E8.9, E9.10): the `layout.view3d` component and the trace
 * modules extended with `depth`, `bevel` and `material` (core `withExtrusion`), with their
 * extruders installed (render's lazily loaded extrusion primitive). Like 3D, 2.5D is not in the
 * `basic` bundle: the trace packages declare no extrusion attributes of their own, and the
 * runtime, the axes component and render keep only generic hooks.
 *
 * Partial bundles opt in the same way:
 *
 * ```ts
 * import { register } from '@mk7s/holochart-runtime';
 * import { bar, setBarExtruder } from '@mk7s/holochart-traces-basic';
 * import { withExtrusion } from '@mk7s/holochart-core';
 * import { extrudeRects } from '@mk7s/holochart-render';
 * import { view3dComponent } from '@mk7s/holochart';
 * setBarExtruder(extrudeRects);
 * register(withExtrusion(bar), view3dComponent);
 * ```
 *
 * ## Giving another trace depth
 *
 * 1. **Attributes.** Outside the `basic` bundle's packages (treemap, icicle), spread core's
 *    `extrusionAttributes` into the schema and call `supplyExtrusionDefaults(ctx)` from
 *    `supplyDefaults`. In `traces-basic` (pie, area), extend the module here instead
 *    (`withExtrusion`, replaced in {@link withView3D}), so `basic` stays small. Funnel, waterfall
 *    and heatmap are extended here too (`EXTRUDED`): the 2D script-tag build has no room for the
 *    attributes' defaults code in each package.
 * 2. **Drawing.** Rect-like traces: after updating their rect primitive, call render's
 *    `extrudeRects(ctx, rects, rectData, [labels, errorBars])` (in `traces-basic`, through an
 *    installed hook like `setBarExtruder`): it loads the 2.5D chunk, hides the flat rects and draws
 *    the prisms. Other shapes: build `sectorOutline` / `polygonOutline` outlines in data space and
 *    draw them with an `ExtrusionPrimitive` (`outlines`; `loadExtrusionModule` + `loadMeshModule`
 *    first), hiding the flat primitive while extruded. Heatmaps and scatter fills call render's
 *    `extrudeHeatmap` / `extrudeFills` (the latter through the scatter wrapper, which records
 *    what a scatter view adds, so `traces-basic` needs no hook); bar-like traces hand their
 *    connectors to the bar extruder as `ctx.lift`.
 * 3. **Interaction** follows: under `layout.view3d` the pointer is mapped onto the plot plane, or
 *    onto the prism under it (`ExtrusionPrimitive.raycast`), so a trace's flat hover and selection
 *    stay exact. Domain traces (pie, treemap, icicle) draw in the overlay, which the figure shares:
 *    they get a view of their own instead (`tilt`, `perspective`) through
 *    `withDomainExtrusion` (`domain.ts`), which records what the trace view adds and hands it
 *    to render's `extrudeDomain` (prisms and projected labels; pointer mapped onto the flat trace).
 */
import type { Registrable } from '@mk7s/holochart-runtime';
import { withCoreView3D } from './core.ts';
import { withFinanceView3D } from './finance.ts';
import { withHierarchyView3D } from './hierarchy.ts';
import { withScientificView3D } from './scientific.ts';

export { view3dAttributes, view3dComponent, view3dEnabled } from './component.ts';
export { extrudedBar } from './bar.ts';
export { extrudedPie } from './pie.ts';
export { extrudedScatter } from './scatter.ts';
export { extrudedIcicle, extrudedTreemap } from './hierarchy.ts';

/** Install all the standard 2.5D views on the full bundle's built-ins. */
export function withView3D(modules: readonly Registrable[]): Registrable[] {
  return withCoreView3D(withScientificView3D(withHierarchyView3D(withFinanceView3D(modules))));
}
