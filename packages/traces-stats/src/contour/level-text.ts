import { formatNumber, type Locale } from '@mk7s/holochart-core';
/** Locale-aware contour level label. @internal */
export function levelText(level: number, labelformat: unknown, locale?: Locale): string {
  const format = typeof labelformat === 'string' && labelformat !== '' ? labelformat : undefined;
  return formatNumber(level, {
    ...(format ? { tickformat: format } : {}),
    ...(locale ? { locale } : {}),
  });
}
