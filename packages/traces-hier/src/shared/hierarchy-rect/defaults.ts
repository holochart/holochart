import type { FullTrace, TraceDefaultsContext } from '@mk7s/holochart-core';
import { supplyHierarchyTextDefaults } from '../hierarchy/defaults.ts';

/** Bar text padding (Plotly's `TEXTPAD`), px. */
export const TEXTPAD = 3;

/**
 * `pathbar` (Plotly's treemap and icicle defaults): `visible` first, since the text defaults coerce
 * `pathbar.textfont` for visible path bars; the rest after them (the thickness follows the font).
 */
export function supplyPathbarDefaults(
  traceIn: Readonly<Record<string, unknown>>,
  traceOut: FullTrace,
  ctx: TraceDefaultsContext,
): void {
  const visible = ctx.coerce<boolean>('pathbar.visible');
  supplyHierarchyTextDefaults(traceIn, traceOut, ctx);
  ctx.coerce('textposition');
  if (!visible) return;
  const size = (traceOut['pathbar'] as { textfont?: { size?: unknown } }).textfont?.size;
  ctx.coerce('pathbar.thickness', (typeof size === 'number' ? size : 12) + 2 * TEXTPAD);
  ctx.coerce('pathbar.side');
  ctx.coerce('pathbar.edgeshape');
}
