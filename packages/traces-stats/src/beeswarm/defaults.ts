/** `beeswarm` supply-defaults (backlog V3-C2). */
import type { FullTrace, TraceDefaultsContext } from '@mk7s/holochart-core';

export function supplyBeeswarmDefaults(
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
  ctx.coerce('text');
  ctx.coerce('side');
  ctx.coerce('gap');
  ctx.coerce('marker.size');
  ctx.coerce('marker.color', ctx.defaultColor);
  const marker = traceIn['marker'] as Record<string, unknown> | undefined;
  if (marker?.['colorscale'] !== undefined) ctx.coerce('marker.colorscale');
  ctx.coerce('marker.opacity');
  ctx.coerce('marker.line.color');
  ctx.coerce('marker.line.width');
}
