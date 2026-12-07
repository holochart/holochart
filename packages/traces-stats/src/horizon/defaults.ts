/** `horizon` supply-defaults (backlog V3-C2). */
import type { FullTrace, TraceDefaultsContext } from '@mk7s/holochart-core';

export function supplyHorizonDefaults(
  _traceIn: Readonly<Record<string, unknown>>,
  traceOut: FullTrace,
  ctx: TraceDefaultsContext,
): void {
  const z = ctx.coerce<ArrayLike<unknown> | undefined>('z');
  const rows = z?.length ?? 0;
  if (rows === 0) {
    traceOut['_length'] = 0;
    traceOut.visible = false;
    return;
  }
  ctx.coerce('x');
  ctx.coerce('y');
  let cells = 0;
  for (let r = 0; r < rows; r++) {
    const row = z![r] as ArrayLike<unknown> | undefined;
    cells += row?.length ?? 0;
  }
  traceOut['_length'] = cells;
  ctx.coerce('bands');
  ctx.coerce('origin');
  ctx.coerce('bandsize');
  ctx.coerce('mode');
  ctx.coerce('rowgap');
  ctx.coerce('positive.color');
  ctx.coerce('negative.color');
}
