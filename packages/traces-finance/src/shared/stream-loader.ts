import type { SyncTraceModule, TraceModule } from '@mk7s/holochart-runtime';
import { PRICE_RANGES, type PriceCalc } from './calc.ts';
type StreamModule = typeof import('./calc-stream.ts');
let loaded: StreamModule['calcPricesAppend'] | undefined;

/** Ordinary calc stays synchronous; first streaming use may load its math. @experimental */
export type PriceModule<C extends import('@mk7s/holochart-core').Children> = Omit<
  SyncTraceModule<PriceCalc, C>,
  'calcAppend'
> &
  Pick<TraceModule<PriceCalc, C>, 'calcAppend'>;

export function appendPrices(
  ...args: Parameters<NonNullable<TraceModule<PriceCalc>['calcAppend']>>
): PriceCalc | undefined | Promise<PriceCalc | undefined> {
  if (loaded) return loaded(...args, PRICE_RANGES);
  // Native imports coalesce concurrent requests; a rejected call does not cache a promise here.
  return import('./calc-stream.ts').then((mod) =>
    (loaded = mod.calcPricesAppend)(...args, PRICE_RANGES),
  );
}
