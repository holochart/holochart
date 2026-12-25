import type { FullTrace } from '@mk7s/holochart-core';
import type { PolarSubplot } from './subplot.ts';

function valueAt(v: unknown, i: number): unknown {
  return ArrayBuffer.isView(v) || Array.isArray(v) ? (v as ArrayLike<unknown>)[i] : v;
}

/** The data value of `r` or `theta` of point `i` (given, or implicit `r0 + i·dr`). */
function coordinate(trace: FullTrace, key: 'r' | 'theta', i: number): unknown {
  const values = trace[key];
  if (ArrayBuffer.isView(values) || Array.isArray(values)) {
    return (values as ArrayLike<unknown>)[i];
  }
  return undefined;
}

/** The `hoverinfo` flags of point `i`; `'all'` stands for `all`. */
export function hoverFlags(trace: FullTrace, i: number, all: readonly string[]): readonly string[] {
  const info = valueAt(trace['hoverinfo'], i);
  const flags = typeof info === 'string' && info !== '' ? info.split('+') : ['all'];
  return flags.includes('all') ? all : flags;
}

/**
 * The `hoverinfo` lines of a polar point (plotly.js `makeHoverPointText`): `r: …`, `θ: …`, then
 * the text, `<br>`-separated.
 */
export function polarHoverText(
  trace: FullTrace,
  i: number,
  rLabel: string,
  thetaLabel: string,
  text: string | undefined,
): string {
  const parts = hoverFlags(trace, i, ['r', 'theta', 'text']);
  const lines: string[] = [];
  if (parts.includes('r')) lines.push(`r: ${rLabel}`);
  if (parts.includes('theta')) lines.push(`θ: ${thetaLabel}`);
  if (parts.includes('text') && text !== undefined && text !== '') lines.push(text);
  return lines.join('<br>');
}

/** `r` / `theta` fields and labels of point `i` for events and templates. */
export function polarPointFields(
  trace: FullTrace,
  i: number,
  subplot: PolarSubplot,
  r: number,
  theta: number,
): { fields: Record<string, unknown>; labels: Record<string, string> } {
  const rLabel = subplot.rLabel(r);
  const thetaLabel = subplot.thetaLabel(theta);
  const rValue = coordinate(trace, 'r', i);
  const thetaValue = coordinate(trace, 'theta', i);
  return {
    fields: {
      r: rValue ?? subplot.radialScale.l2d(r),
      theta: thetaValue ?? thetaLabel,
    },
    labels: { r: rLabel, theta: thetaLabel },
  };
}
