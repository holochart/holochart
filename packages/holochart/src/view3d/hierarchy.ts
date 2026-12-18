import { icicle, treemap } from '@mk7s/holochart-traces-hier';
import type { Registrable, TraceModule } from '@mk7s/holochart-runtime';
import { withDomainExtrusion } from './domain.ts';

/** `treemap` with `depth` (per node too: terraces per level), `bevel`, `material`, `tilt`. */
export const extrudedTreemap: TraceModule = /* @__PURE__ */ withDomainExtrusion(
  treemap as TraceModule,
);
/** `icicle` with `depth` (per node too), `bevel`, `material`, `tilt`. */
export const extrudedIcicle: TraceModule = /* @__PURE__ */ withDomainExtrusion(
  icicle as TraceModule,
);

export function withHierarchyView3D(modules: readonly Registrable[]): Registrable[] {
  return modules.map((m) => (m === treemap ? extrudedTreemap : m === icicle ? extrudedIcicle : m));
}
