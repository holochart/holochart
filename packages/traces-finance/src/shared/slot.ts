import type { PriceSlot } from './calc.ts';

/** Whether two slots place bars identically. */
export function sameSlot(a: PriceSlot, b: PriceSlot): boolean {
  return (
    a.dPos === b.dPos && a.bPos === b.bPos && a.halfWidth === b.halfWidth && a.wHover === b.wHover
  );
}
