/** Parsing of `xref` / `yref` strings, shared by annotations and shapes. */
import type { FullAnnotation } from './schema.ts';

/** A parsed reference: paper, pixel, or an axis in data or domain units. @internal */
export type ParsedRef =
  { kind: 'paper' } | { kind: 'pixel' } | { kind: 'data' | 'domain'; axis: string };

/** Parse `'paper'`, `'pixel'`, `'x2'`, `'y domain'`, … (`'x1'` means `'x'`). @internal */
export function parseRef(ref: string): ParsedRef | undefined {
  if (ref === 'paper') return { kind: 'paper' };
  if (ref === 'pixel') return { kind: 'pixel' };
  const m = /^([xy])(\d*)( domain)?$/.exec(ref.trim());
  if (!m) return undefined;
  const n = m[2] === '1' ? '' : (m[2] as string);
  return { kind: m[3] ? 'domain' : 'data', axis: `${m[1] as string}${n}` };
}

/** The defaulted annotations of a layout. @internal */
export function annotationsOf(fullLayout: Record<string, unknown>): FullAnnotation[] {
  const list = fullLayout['annotations'];
  return Array.isArray(list) ? (list as FullAnnotation[]) : [];
}
