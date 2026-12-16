import type { FullTrace } from '@mk7s/holochart-core';
import type { CalcContext } from '@mk7s/holochart-runtime';
import { calcIso, recordIsoValueExtent, type IsoCalc } from './calc.ts';
import { recordIsoPositions, recordIsoGeometry } from './positions.ts';
import { recordPackedVolume } from '../volume/packing.ts';
import { useIsoWorker } from './preference.ts';

export function calcIsoMaybeAsync(
  trace: FullTrace,
  ctx: CalcContext,
  extract = true,
): IsoCalc | Promise<IsoCalc> {
  if (!useIsoWorker(trace, ctx.worker)) {
    if (ctx.withScratch)
      return ctx.withScratch((scratch) => calcIso(trace, { ...ctx, scratch }, extract));
    return calcIso(trace, ctx, extract);
  }
  return import('../worker/client.ts').then(async ({ isoInWorker }) => {
    ctx.signal?.throwIfAborted();
    const result = await isoInWorker(trace, ctx, extract);
    ctx.signal?.throwIfAborted();
    recordIsoValueExtent(trace['value'], result.extent);
    if (result.geometry && result.calc.mesh) recordIsoGeometry(result.calc.mesh, result.geometry);
    if (result.positions && result.calc.mesh)
      recordIsoPositions(result.calc.mesh, result.positions);
    if (result.packed) recordPackedVolume(result.calc.grid, result.packed);
    return result.calc;
  });
}
