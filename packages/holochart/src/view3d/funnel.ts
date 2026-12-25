import { withExtrusion } from '@mk7s/holochart-core';
import type { TraceModule } from '@mk7s/holochart-runtime';
import { funnel } from '@mk7s/holochart-traces-finance';

/** `funnel` with `depth` (2.5D), as the full bundle and `@mk7s/holochart/funnel` register it. */
export const extrudedFunnel: TraceModule = /* @__PURE__ */ withExtrusion(funnel as TraceModule);
