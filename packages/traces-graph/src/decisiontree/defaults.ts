/**
 * `decisiontree` supply-defaults (ADR-030).
 *
 * - A trace without `labels`, `ids` or `parents` has no nodes and is not drawn (`visible: false`).
 * - The card font defaults to `layout.font` (family and color), at 13 px.
 * - Colors read the background: `card.bgcolor` is the paper color a little lighter on a dark paper
 *   and darker on a light one, and `statusColors.waiting` / `statusColors.other` are grays that
 *   read on it.
 */
import {
  isArrayLike,
  toRGBA,
  type FullTrace,
  type TraceDefaultsContext,
} from '@mk7s/holochart-core';
import { backgroundOf, darkBackground } from '../graph/defaults.ts';

function lengthOf(v: unknown): number {
  return isArrayLike(v) && typeof v !== 'string' ? v.length : 0;
}

/** `color` moved `amount` (0–1) of the way to white (`toward = 1`) or black (`0`), opaque. */
export function shade(color: string, toward: 0 | 1, amount: number): string {
  const c = toRGBA(color) ?? [toward, toward, toward, 1];
  const ch = (v: number): number => Math.round((v + (toward - v) * amount) * 255);
  return `rgb(${ch(c[0])}, ${ch(c[1])}, ${ch(c[2])})`;
}

export function supplyDecisionTreeDefaults(
  _traceIn: Readonly<Record<string, unknown>>,
  traceOut: FullTrace,
  ctx: TraceDefaultsContext,
): void {
  const { fullLayout } = ctx;
  const labels = ctx.coerce('labels');
  const parents = ctx.coerce('parents');
  const ids = traceOut['ids'];
  if (lengthOf(labels) === 0 && lengthOf(parents) === 0 && lengthOf(ids) === 0) {
    traceOut.visible = false;
    return;
  }
  for (const key of [
    'kind',
    'status',
    'text',
    'detail',
    'note',
    'href',
    'hrefText',
    'progress',
    'progressText',
    'edgeLabel',
    'customdata',
  ]) {
    ctx.coerce(key);
  }

  const dark = darkBackground(fullLayout);
  const background = backgroundOf(fullLayout);
  ctx.coerce('statusColors.waiting', dark ? undefined : '#c9cfc4');
  for (const key of ['inProgress', 'finished', 'notTaken', 'queued', 'failed']) {
    ctx.coerce(`statusColors.${key}`);
  }
  ctx.coerce('statusColors.other', dark ? '#7d8578' : '#8a9086');

  ctx.coerce('card.width');
  ctx.coerce('card.padding');
  ctx.coerce('card.bgcolor', dark ? shade(background, 1, 0.035) : shade(background, 0, 0.02));
  const font = fullLayout.font;
  ctx.coerce('card.font.family', font.family);
  ctx.coerce('card.font.size');
  ctx.coerce('card.font.color', font.color);
  ctx.coerce('levelGap');
  ctx.coerce('nodeGap');
}
