/**
 * `carpet` supply-defaults (CHART-11), following plotly.js `traces/carpet/defaults.js` and
 * `axis_defaults.js`. Unlike Plotly, `a0` / `da` and `b0` / `db` stand in for a missing `a` or `b`.
 */
import {
  autoType,
  canonicalColor,
  isArrayLike,
  scaledFontSize,
  toRGBA,
  type FullTrace,
  type TraceDefaultsContext,
} from '@mk7s/holochart-core';

/** Attributes of an axis whose defaults are the schema's. */
const PLAIN =
  'smoothing cheatertype showticklabels labelsuffix showtickprefix tickprefix showticksuffix ticksuffix labelalias separatethousands tickformat tickformatstops exponentformat minexponent showexponent tickangle labelpadding tickmode';

/** `color` at a share of its opacity, as a CSS color. */
function fade(color: string, share: number): string {
  const [r, g, b, a] = toRGBA(color) ?? [0, 0, 0, 1];
  const byte = (v: number): number => Math.round(v * 255);
  return `rgba(${byte(r)}, ${byte(g)}, ${byte(b)}, ${Number((a * share).toFixed(4))})`;
}

function supplyAxis(
  letter: 'a' | 'b',
  traceOut: FullTrace,
  ctx: TraceDefaultsContext,
  traceColor: string,
): void {
  const c = <T = unknown>(path: string, ...dflt: [unknown?]): T =>
    ctx.coerce<T>(`${letter}axis.${path}`, ...dflt);
  const autotypenumbers = c('autotypenumbers', ctx.fullLayout['autotypenumbers']);
  if (c('type') === '-') {
    const detected = autoType(traceOut[letter], {
      noMultiCategory: true,
      ...(autotypenumbers === 'strict' ? { autotypenumbers: 'strict' as const } : {}),
    });
    (traceOut[`${letter}axis`] as { type: string }).type =
      detected === 'date' || detected === 'category' ? detected : 'linear';
  }
  for (const key of PLAIN.split(' ')) c(key);
  c('labelprefix', `${letter} = `);
  for (const key of c('tickmode') === 'array' ? ['arraytick0', 'arraydtick'] : ['tick0', 'dtick']) {
    c(key);
  }

  const color = c<string>('color', traceColor);
  const font = traceOut['font'] as { size: number; color: string };
  // A color of the axis' own is also that of its text.
  const fontColor = color === traceColor ? font.color : color;
  ctx.coerceContainer(`${letter}axis.tickfont`, { ...font, color: fontColor });
  if (c('title.text')) {
    const size = scaledFontSize(font.size, 1.2);
    ctx.coerceContainer(`${letter}axis.title.font`, { ...font, size, color: fontColor });
    c('title.offset');
  }

  const width = c('gridwidth');
  if (c('showgrid')) {
    const gridcolor = c<string>('gridcolor', fade(color, 0.3));
    const dash = c('griddash');
    if (c('minorgridcount')) {
      c('minorgridwidth', width);
      c('minorgriddash', dash);
      c('minorgridcolor', fade(gridcolor, 0.06));
    }
  }
  for (const which of ['start', 'end']) {
    if (!c(`${which}line`)) continue;
    c(`${which}linecolor`, color);
    c(`${which}linewidth`, width);
  }
}

export function supplyCarpetDefaults(
  _traceIn: Readonly<Record<string, unknown>>,
  traceOut: FullTrace,
  ctx: TraceDefaultsContext,
): void {
  const { font, margin } = ctx.fullLayout;
  const [x, y] = [ctx.coerce('x'), ctx.coerce('y')];
  // Plotly also draws nothing without `y`.
  if (!isArrayLike(y) || y.length === 0) {
    traceOut.visible = false;
    return;
  }
  for (const letter of ['a', 'b']) {
    if (isArrayLike(ctx.coerce(letter))) continue;
    ctx.coerce(`${letter}0`);
    ctx.coerce(`d${letter}`);
  }
  if (!isArrayLike(x) || x.length === 0) {
    delete traceOut['x'];
    ctx.coerce('cheaterslope');
  }
  ctx.coerce('carpet');
  ctx.coerce('zorder');
  ctx.coerceContainer('font', { ...font });
  // Plotly's fixed gray, except with the look of Holochart's own themes.
  const plotly = margin.gutter === undefined;
  const color = ctx.coerce<string>('color', plotly ? canonicalColor('#444') : font.color);
  supplyAxis('a', traceOut, ctx, color);
  supplyAxis('b', traceOut, ctx, color);
}
