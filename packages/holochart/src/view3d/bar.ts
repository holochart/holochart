import { withExtrusion } from '@mk7s/holochart-core';
import { extrudeRects } from '@mk7s/holochart-render';
import type { TraceModule } from '@mk7s/holochart-runtime';
import { bar, setBarExtruder } from '@mk7s/holochart-traces-basic';

/** `bar` with `depth`, `bevel` and `material` (plan E9.10): the full bundle registers it. */
export const extrudedBar: TraceModule = /* @__PURE__ */ withExtrusion(bar as TraceModule);

/**
 * Installs render's rectangle extruder for bar-like traces (`depth`). The bundles and the
 * per-type entries that draw bars (`@mk7s/holochart/bar`) call it.
 */
export function installBarExtruder(): void {
  setBarExtruder(extrudeRects);
}
