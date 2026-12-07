/** `ridgeline` supply-defaults (backlog V3-C2). */
import type { FullTrace, TraceDefaultsContext } from '@mk7s/holochart-core';

export function supplyRidgelineDefaults(
  traceIn: Readonly<Record<string, unknown>>,
  traceOut: FullTrace,
  ctx: TraceDefaultsContext,
): void {
  const x = ctx.coerce<ArrayLike<unknown> | undefined>('x');
  const y = ctx.coerce<ArrayLike<unknown> | undefined>('y');
  const n = y ? Math.min(x?.length ?? 0, y.length) : (x?.length ?? 0);
  traceOut['_length'] = n;
  if (n === 0) {
    traceOut.visible = false;
    return;
  }
  ctx.coerce('bandwidth');
  ctx.coerce('spanmode');
  ctx.coerce('overlap');
  ctx.coerce('normalize');
  ctx.coerce('fillcolor', ctx.defaultColor);
  if (traceIn['colorscale'] !== undefined) {
    ctx.coerce('colorscale');
    ctx.coerce('colorby');
  }
  ctx.coerce('line.color');
  ctx.coerce('line.width');
}
