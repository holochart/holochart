import { attr, withExtrusion } from '@mk7s/holochart-core';
import type { Registrable, TraceModule } from '@mk7s/holochart-runtime';
import { heatmap } from '@mk7s/holochart-traces-sci';

/** `heatmap` with cells as columns (2.5D), as the full bundle and `@mk7s/holochart/heatmap` register it. */
export const extrudedHeatmap: TraceModule = /* @__PURE__ */ (() => {
  const trace = withExtrusion(heatmap as TraceModule);
  const { children, ...meta } = trace.schema;
  return {
    ...trace,
    schema: attr.object(
      {
        ...children,
        depth: attr.any({
          dflt: 0,
          editType: 'plot',
          animatable: true,
          description:
            "Cells as columns (Holochart extension, 2.5D): the height in CSS px of a column at `zmax` (or a percentage of the mean cell width, `'300%'`); heights grow linearly from 0 (from `zmin` with negative values), colored like the cells. 0 (default) draws the heatmap flat.",
        }),
      },
      meta,
    ),
  };
})();

export function withScientificView3D(modules: readonly Registrable[]): Registrable[] {
  return modules.map((m) => (m === heatmap ? extrudedHeatmap : m));
}
