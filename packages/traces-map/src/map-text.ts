import { isArrayLike, localeOf, type FullLayout, type FullTrace } from '@mk7s/holochart-core';
import { formatTemplate } from '@mk7s/holochart-runtime';

export function valueAt(value: unknown, point: number): unknown {
  return isArrayLike(value) ? value[point] : value;
}

/** The label lines that `hoverinfo` asks for: the place, the value, then the text. */
export function mapHoverText(
  trace: FullTrace,
  i: number,
  { lon, lat, location, z }: Readonly<Record<string, unknown>>,
): string {
  const info = String(valueAt(trace['hoverinfo'], i) ?? 'all').split('+');
  const shows = (...flags: string[]) => ['all', ...flags].some((flag) => info.includes(flag));
  const lines: string[] = [];
  if (location !== undefined) {
    const parts = [shows('location') && location, shows('z') && z];
    lines.push(parts.filter((part) => part !== false).join(': '));
  } else {
    const showLon = shows('lon', 'x');
    const showLat = shows('lat', 'y');
    if (showLon && showLat) lines.push(`(${lat}°, ${lon}°)`);
    else if (showLon) lines.push(`lon: ${lon}°`);
    else if (showLat) lines.push(`lat: ${lat}°`);
    if (z !== undefined && shows('z')) lines.push(`z: ${z}`);
  }
  if (shows('text'))
    lines.push(String(valueAt(trace['hovertext'], i) || valueAt(trace['text'], i) || ''));
  return lines.filter(Boolean).join('<br>');
}

interface LabelContext {
  readonly trace: FullTrace;
  readonly calc: { readonly lon: ArrayLike<number>; readonly lat: ArrayLike<number> };
  readonly fullLayout: FullLayout;
}

/** The on-map label of point `i`: its `texttemplate`, else its `text`. */
export function mapLabelText({ trace, calc, fullLayout }: LabelContext, i: number): unknown {
  const text = valueAt(trace['text'], i);
  const template = valueAt(trace['texttemplate'], i);
  if (typeof template !== 'string' || !template) return text;
  return formatTemplate(
    template,
    { values: { lon: calc.lon[i], lat: calc.lat[i], text }, fullData: trace, pointIndex: i },
    { fallback: trace['texttemplatefallback'], locale: localeOf(fullLayout) },
  );
}
