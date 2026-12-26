import type { FullTrace } from '@mk7s/holochart-core';
import type { CalcContext, TraceUpdatePlan } from '@mk7s/holochart-runtime';
import type { ScatterCalc } from './calc.ts';
import { loadScatterArrows } from './arrows-loader.ts';
import { loadErrorBars } from '../shared/error-bars/loader.ts';
import { loadScatterFill } from './fill-loader.ts';
import { fillMode } from './fill-mode.ts';
import { loadScatterGradient } from './gradient-loader.ts';
import { loadScatterOffLog } from './off-log-loader.ts';
import { usesPagedDensity } from './density-loader.ts';
import { prepareBasicSignal } from '../worker/shared.ts';
import { clearSpatial, hasPreparedSpatial, adoptSpatial } from './spatial.ts';

/**
 * Load the code that the markers of `trace` need, for polar, ternary and geo traces, which draw
 * them with scatter's view: `undefined` when there is nothing to wait for. @internal
 */
export function prepareScatterMarkers(trace: FullTrace): Promise<unknown> | undefined {
  const work = [loadScatterArrows(trace), loadScatterGradient(trace)].filter(Boolean);
  return work.length > 0 ? Promise.all(work) : undefined;
}

/** Final stacked/category/stream coordinates, before views become interactive. @internal */
export function prepareScatterInteraction(
  calc: ScatterCalc,
  trace: FullTrace,
  ctx: CalcContext,
  plan: TraceUpdatePlan,
): void | Promise<void> {
  const work = [
    loadScatterFill(fillMode(trace) !== 'none'),
    loadErrorBars(calc),
    loadScatterOffLog(calc),
    loadScatterArrows(trace),
    loadScatterGradient(trace),
    prepareSpatial(calc, trace, ctx, plan),
  ].filter(Boolean);
  return work.length > 0 ? Promise.all(work).then(() => undefined) : undefined;
}

function prepareSpatial(
  calc: ScatterCalc,
  trace: FullTrace,
  ctx: CalcContext,
  plan: TraceUpdatePlan,
): Promise<void> | undefined {
  if (usesPagedDensity(trace, calc.length)) return;
  if (ctx.worker !== true && !(ctx.worker === 'auto' && calc.length >= 100_000)) return;
  if (!plan.calc && hasPreparedSpatial(calc)) return;
  ctx.signal?.throwIfAborted();
  clearSpatial(calc);
  const { x, y, markerSize, length } = calc;
  const work = prepareBasicSignal(ctx.signal);
  return import('../worker/client.ts')
    .then(async ({ spatialInWorker }) => {
      work.signal.throwIfAborted();
      const result = await spatialInWorker({ x, y, markerSize, length }, work.signal);
      work.signal.throwIfAborted();
      if (calc.x === x && calc.y === y && calc.markerSize === markerSize)
        adoptSpatial(calc, result);
    })
    .finally(work.end);
}
