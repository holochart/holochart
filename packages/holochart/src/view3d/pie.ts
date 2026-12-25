import type { TraceModule } from '@mk7s/holochart-runtime';
import { pie, type PieCalc } from '@mk7s/holochart-traces-basic';
import { withDomainExtrusion } from './domain.ts';

/** `pie` with `depth` (per slice too), `bevel`, `material`, `tilt` (plan E9.12). */
export const extrudedPie: TraceModule = /* @__PURE__ */ withDomainExtrusion(
  pie as TraceModule,
  (calc: PieCalc) => calc.slices.map((s) => s.pts[0]!),
);
