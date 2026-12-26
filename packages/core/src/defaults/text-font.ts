/** Defaults of the fonts of trace labels. */
import type { TraceDefaultsContext } from '../registry/types.ts';
import type { FullTrace } from './types.ts';

type Container = Readonly<Record<string, unknown>>;

/**
 * Plotly's fonts of labels inside and outside a mark: `textfont` from `layout.font`, the others
 * from it. Labels inside contrast with their mark unless the user picked a text color. Returns the
 * defaults of `insidetextfont`.
 * @internal
 */
export function supplyTextFonts(
  traceIn: Container,
  traceOut: FullTrace,
  ctx: TraceDefaultsContext,
  outside = true,
): Container {
  ctx.coerceContainer('textfont', { ...ctx.fullLayout.font });
  const textfont = traceOut['textfont'] as Container;
  const colored = (container: unknown): boolean =>
    (container as { color?: unknown } | undefined)?.color !== undefined;
  const inside =
    colored(traceIn['textfont']) || colored(ctx.template?.['textfont'])
      ? textfont
      : { ...textfont, color: undefined };
  ctx.coerceContainer('insidetextfont', inside);
  if (outside) ctx.coerceContainer('outsidetextfont', textfont);
  return inside;
}
