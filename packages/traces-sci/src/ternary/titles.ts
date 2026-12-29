/** The room a ternary subplot's corner titles need (CHART-3): the layout and `axes.ts` share it. */
import type { FullLayout } from '@mk7s/holochart-core';
import type { MarginPush } from '@mk7s/holochart-runtime';
import { num } from '../polar/axes.ts';
import { COMPONENTS } from './subplot.ts';

type Container = Record<string, unknown>;

/** The room between the top corner and its title, and around the titles at the base. */
export function titlePads([a, b, c]: readonly Container[]): readonly [top: number, base: number] {
  const tick = (axis: Container): number =>
    axis['showticklabels'] === true
      ? num((axis['tickfont'] as Container | undefined)?.['size'], 12)
      : 0;
  const length = (axis: Container): number =>
    axis['ticks'] === 'outside' ? num(axis['ticklen'], 5) : 0;
  return [Math.max(tick(a!) / 2, tick(c!) * 0.75 + length(c!) * 0.87), tick(b!) + length(b!) + 3];
}

export function titleOf(axis: Container): {
  text: string;
  font: Container | undefined;
  size: number;
} {
  const { text, font } = (axis['title'] ?? {}) as { text?: unknown; font?: Container };
  return { text: typeof text === 'string' ? text : '', font, size: num(font?.['size'], 14) };
}

/** Whether a legend is drawn right above the plot area, where a subplot's top title would be. */
export function legendAbove(fullLayout: FullLayout): boolean {
  const legend = (fullLayout['legend'] ?? {}) as Container;
  return (
    fullLayout['showlegend'] === true &&
    legend['orientation'] === 'h' &&
    legend['yanchor'] === 'bottom' &&
    num(legend['y'], 0) >= 1
  );
}

/**
 * The margins a subplot's titles need. Plotly leaves that to its large default margins; with
 * smaller ones they would be cut off at the figure's edge.
 */
export function titleRoom(fullLayout: FullLayout, id: string): MarginPush {
  const ternary = (fullLayout[id] ?? {}) as Container;
  const axes = COMPONENTS.map((k) => (ternary[`${k}axis`] ?? {}) as Container);
  const { x, y } = (ternary['domain'] ?? {}) as { x?: number[]; y?: number[] };
  const [top, base] = titlePads(axes);
  const [a, b, c] = axes.map(titleOf) as [
    ReturnType<typeof titleOf>,
    ReturnType<typeof titleOf>,
    ReturnType<typeof titleOf>,
  ];
  // Titles are measured only when they are drawn: half a width here is by the longest line's length.
  const lines = (text: string): string[] => text.split(/<br ?\/?>/i);
  // Characters outside tags.
  const length = (line: string): number =>
    line.split(/<[^>]*>/).reduce((sum, part) => sum + part.length, 0);
  const half = ({ text, size }: typeof b): number =>
    text === '' ? 0 : base + Math.max(...lines(text).map(length)) * size * 0.28;
  const height = ({ text, size }: typeof b): number =>
    text === '' ? 0 : size * (1.3 * lines(text).length - 0.3);
  const below = Math.max(height(b), height(c));
  return {
    ...(y?.[1] === 1 && a.text ? { t: top + a.size * 1.2 } : {}),
    ...(y?.[0] === 0 ? { b: base + below } : {}),
    ...(x?.[0] === 0 ? { l: half(b) } : {}),
    ...(x?.[1] === 1 ? { r: half(c) } : {}),
    reserved: true,
  };
}
