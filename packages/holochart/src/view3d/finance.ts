import { withExtrusion } from '@mk7s/holochart-core';
import type { Registrable, TraceModule } from '@mk7s/holochart-runtime';
import { funnel, waterfall } from '@mk7s/holochart-traces-finance';

/** `funnel` with `depth` (2.5D), as the full bundle and `@mk7s/holochart/funnel` register it. */
export const extrudedFunnel: TraceModule = /* @__PURE__ */ withExtrusion(funnel as TraceModule);
/** `waterfall` with `depth` (2.5D), as the full bundle and `@mk7s/holochart/waterfall` register it. */
export const extrudedWaterfall: TraceModule = /* @__PURE__ */ withExtrusion(
  waterfall as TraceModule,
);

export function withFinanceView3D(modules: readonly Registrable[]): Registrable[] {
  return modules.map((m) =>
    m === funnel ? extrudedFunnel : m === waterfall ? extrudedWaterfall : m,
  );
}
