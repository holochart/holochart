import type { TraceDefaultsContext } from '@mk7s/holochart-core';

/** Cell labels (Plotly `handleHeatmapLabelDefaults`): the font inherits `layout.font`. @internal */
export function supplyCellTextDefaults(ctx: TraceDefaultsContext): void {
  const texttemplate = ctx.coerce<string>('texttemplate');
  ctx.coerce('texttemplatefallback');
  if (!texttemplate) return;
  const font = ctx.fullLayout.font;
  ctx.coerceContainer('textfont', {
    family: font.family,
    weight: font.weight,
    style: font.style,
  });
}
