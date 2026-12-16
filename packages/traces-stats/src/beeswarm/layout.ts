/**
 * The beeswarm's placement for the current x scale, shared by the view and hover (both need the
 * same marker positions): exact for rows of up to {@link EXACT_DODGE_LIMIT} markers, slotted
 * above, and never further from the row than just under half the row spacing. Cached per calc:
 * recomputed when the x scale, the row height in px, the marker size, gap or side change, not on
 * pan.
 */
import type { FullTrace } from '@mk7s/holochart-core';
import type { DataTransform } from '@mk7s/holochart-render';
import {
  dodge,
  dodgeSlots,
  EXACT_DODGE_LIMIT,
  type BeeswarmCalc,
  type BeeswarmSide,
} from './calc.ts';

export interface BeeswarmPlacement {
  readonly scaleX: number;
  /** Largest offset from a row, px: just under half the row spacing. */
  readonly maxOffset: number;
  readonly diameter: number;
  readonly side: BeeswarmSide;
  /** Per row, each marker's offset from the row center along y, px (up positive). */
  readonly offsets: readonly Float64Array[];
}

const cache = new WeakMap<BeeswarmCalc, BeeswarmPlacement>();

function numberOr(v: unknown, dflt: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : dflt;
}

export function beeswarmSide(trace: FullTrace): BeeswarmSide {
  const s = trace['side'];
  return s === 'positive' || s === 'negative' ? s : 'both';
}

/** The marker size plus the gap: the distance kept between marker centers, px. */
export function beeswarmDiameter(trace: FullTrace): number {
  const marker = (trace['marker'] ?? {}) as { size?: unknown };
  return numberOr(marker.size, 6) + numberOr(trace['gap'], 1);
}

export function beeswarmPlacement(
  calc: BeeswarmCalc,
  trace: FullTrace,
  transform: Readonly<DataTransform>,
): BeeswarmPlacement {
  const scaleX = Math.abs(transform.scaleX);
  const maxOffset = Math.max(0, (Math.abs(transform.scaleY) * calc.spacing * 0.95) / 2);
  const diameter = beeswarmDiameter(trace);
  const side = beeswarmSide(trace);
  const old = cache.get(calc);
  if (
    old &&
    old.diameter === diameter &&
    old.side === side &&
    Math.abs(old.maxOffset - maxOffset) <= 1e-9 * Math.max(1, maxOffset) &&
    Math.abs(old.scaleX - scaleX) <= 1e-9 * Math.max(1, scaleX)
  ) {
    return old;
  }
  const offsets = calc.rows.map((row) => {
    const px = new Float64Array(row.x.length);
    for (let k = 0; k < px.length; k++) px[k] = row.x[k]! * scaleX;
    return px.length <= EXACT_DODGE_LIMIT
      ? dodge(px, diameter, side, maxOffset)
      : dodgeSlots(px, diameter, side, maxOffset);
  });
  const placement = { scaleX, maxOffset, diameter, side, offsets };
  cache.set(calc, placement);
  return placement;
}
