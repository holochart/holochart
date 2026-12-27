import {
  createScale,
  createTickFormatter,
  formatNumber,
  type FullAxis,
  type FullTrace,
  type Locale,
} from '@mk7s/holochart-core';

/** The levels to write, as the calc has them. */
interface Levels {
  readonly start: number;
  readonly end: number;
  readonly size: number;
  readonly levels: readonly number[];
}

/**
 * Texts of the contour level labels: `contours.labelformat`, else the format of a colorbar with a
 * tick per level (Plotly), so its `tickformat`, prefix and suffix count too. @internal
 */
export function levelTexts(
  { start, end, size, levels }: Levels,
  trace: Readonly<FullTrace>,
  locale?: Locale,
): string[] {
  const contours = trace['contours'] as Readonly<Record<string, unknown>> | undefined;
  const tickformat = contours?.['labelformat'];
  if (typeof tickformat === 'string' && tickformat !== '')
    return levels.map((l) => formatNumber(l, { tickformat, ...(locale && { locale }) }));
  const range: [number, number] = [start, end === start ? end + (Math.abs(end) || 1) : end];
  const axis = {
    ...(trace['showscale'] === true && (trace['colorbar'] as object | undefined)),
    type: 'linear',
    tickmode: 'linear',
    tick0: start,
    dtick: size > 0 && end !== start ? size : Math.abs(range[1] - range[0]) / 1000,
    _locale: locale,
  } as unknown as FullAxis;
  const formatter = createTickFormatter(createScale({ type: 'linear', range, length: 100 }), axis);
  return levels.map((l) => formatter.label(l).text);
}
