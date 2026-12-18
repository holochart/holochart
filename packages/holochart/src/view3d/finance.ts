import { withExtrusion } from '@mk7s/holochart-core';
import type { Registrable, TraceModule } from '@mk7s/holochart-runtime';
import { funnel, waterfall } from '@mk7s/holochart-traces-finance';

const extrudedFunnel = /* @__PURE__ */ withExtrusion(funnel as TraceModule);
const extrudedWaterfall = /* @__PURE__ */ withExtrusion(waterfall as TraceModule);

export function withFinanceView3D(modules: readonly Registrable[]): Registrable[] {
  return modules.map((m) =>
    m === funnel ? extrudedFunnel : m === waterfall ? extrudedWaterfall : m,
  );
}
