import { withExtrusion } from '@mk7s/holochart-core';
import type { TraceModule } from '@mk7s/holochart-runtime';
import { waterfall } from '@mk7s/holochart-traces-finance';

/** `waterfall` with `depth` (2.5D), as the full bundle and `@mk7s/holochart/waterfall` register it. */
export const extrudedWaterfall: TraceModule = /* @__PURE__ */ withExtrusion(
  waterfall as TraceModule,
);
