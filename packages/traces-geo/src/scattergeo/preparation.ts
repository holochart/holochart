import type { FullTrace } from '@mk7s/holochart-core';
import type { CalcContext, HoverContext, TraceUpdatePlan } from '@mk7s/holochart-runtime';
import { prepareScatterInteraction, prepareScatterMarkers } from '@mk7s/holochart-traces-basic';
import type { ScattergeoCalc } from './calc.ts';
import { geoPositions, type GeoPositions } from './positions.ts';

interface IndexWork {
  readonly signal: AbortSignal | undefined;
  readonly done: Promise<void>;
}

const indices = new WeakMap<GeoPositions, IndexWork | true>();
const nativeFallback = new WeakSet<GeoPositions>();
const positionUpdate: TraceUpdatePlan = { calc: false, plot: false, style: false, transform: true };

function usesWorker(worker: CalcContext['worker'], length: number): boolean {
  return worker === true || (worker === 'auto' && length >= 100_000);
}

function prepareIndex(
  positions: GeoPositions,
  trace: FullTrace,
  ctx: CalcContext,
  plan: TraceUpdatePlan,
): Promise<void> | undefined {
  const prior = indices.get(positions);
  if (prior === true) return;
  if (prior && !prior.signal?.aborted) return prior.done;
  const work = prepareScatterInteraction(positions.scatter, trace, ctx, plan);
  if (!work) {
    indices.set(positions, true);
    return;
  }
  const pending: IndexWork = {
    signal: ctx.signal,
    done: work.then(
      () => {
        if (indices.get(positions) === pending) indices.set(positions, true);
      },
      (error: unknown) => {
        if (indices.get(positions) === pending) indices.delete(positions);
        throw error;
      },
    ),
  };
  indices.set(positions, pending);
  return pending.done;
}

/** Marker code before the view draws. Build only after projection/location layout resolves; pure pan/zoom reuses base positions. */
export function prepareScattergeoInteraction(
  calc: ScattergeoCalc,
  trace: FullTrace,
  ctx: CalcContext,
  plan: TraceUpdatePlan,
): void | Promise<void> {
  if (!calc.subplot?.view?.valid || calc.unresolved || !usesWorker(ctx.worker, calc.length)) {
    return prepareScatterMarkers(trace)?.then(() => undefined);
  }
  const prepare = async (): Promise<void> => {
    while (calc.subplot && !calc.unresolved) {
      ctx.signal?.throwIfAborted();
      const subplot = calc.subplot,
        positions = geoPositions(calc, subplot);
      if (!positions) return;
      await prepareIndex(positions, trace, ctx, plan);
      ctx.signal?.throwIfAborted();
      if (calc.subplot === subplot && geoPositions(calc, subplot) === positions) return;
    }
  };
  return prepare();
}

/** A direct view change can replace the projected positions before the next layout pass. */
export function geoHoverIndexReady(
  calc: ScattergeoCalc,
  positions: GeoPositions,
  trace: FullTrace,
  { fullLayout, refreshHover }: HoverContext,
): boolean {
  const subplot = calc.subplot;
  const chart = subplot?.chart;
  const worker = chart?.fullConfig?.worker;
  const prior = indices.get(positions);
  if (
    prior === true ||
    nativeFallback.has(positions) ||
    !subplot ||
    !chart ||
    !refreshHover ||
    !usesWorker(worker, calc.length)
  )
    return true;
  if (prior && !prior.signal?.aborted) return false;

  const index = trace._index;
  const work = prepareIndex(
    positions,
    trace,
    { fullLayout, index, xaxis: undefined, yaxis: undefined, worker },
    positionUpdate,
  );
  if (!work) return true;
  const refresh = (): void => {
    if (
      !chart.destroyed &&
      chart.getCalcdata(index) === calc &&
      calc.subplot === subplot &&
      subplot.view?.version === positions.version &&
      calc.lon === positions.lon
    )
      refreshHover();
  };
  void work.then(refresh, (error: unknown) => {
    // The worker client already tries its sliced fallback. Let hover use the native index if
    // that job also fails, rather than retrying it on every movement.
    if (!(error instanceof DOMException && error.name === 'AbortError')) {
      nativeFallback.add(positions);
      console.warn('[holochart] Could not prepare the projected hover index:', error);
    }
    refresh();
  });
  return false;
}
