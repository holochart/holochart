/**
 * What other components need from the shapes component. The legend, the modebar and the selections
 * use it without loading the shapes code, so it lives apart from `src/shapes/`.
 */
import { toRGBA } from '@mk7s/holochart-core';
import type { FullShape } from '../shapes/schema.ts';

/** The defaulted shapes of a layout. @internal */
export function shapesOf(fullLayout: Record<string, unknown> | undefined): FullShape[] {
  const list = fullLayout?.['shapes'];
  return Array.isArray(list) ? (list as FullShape[]) : [];
}

const LIGHT = 'rgb(255, 255, 255)';
const DARK = 'rgb(68, 68, 68)';

/**
 * Plotly's `Color.contrast`: `#fff` on dark colors, `#444` on light ones (semi-transparent colors
 * over white), in canonical `rgb()` form like other defaulted colors.
 */
export function contrastColor(css: unknown): string {
  const c = typeof css === 'string' ? toRGBA(css) : null;
  if (!c) return DARK;
  const [r, g, b, a] = c;
  const over = (v: number): number => (v * a + (1 - a)) * 255;
  const brightness = (over(r) * 299 + over(g) * 587 + over(b) * 114) / 1000;
  return brightness < 128 ? LIGHT : DARK;
}

// ---- Active shape & erasing ---------------------------------------------------------------------

/** Erase hooks of the shapes views, by chart. */
const erasers = new WeakMap<object, () => boolean>();

/** Register (or with `undefined`, drop) the function erasing `chart`'s active shape. */
export function setShapeEraser(chart: object, erase: (() => boolean) | undefined): void {
  if (erase) erasers.set(chart, erase);
  else erasers.delete(chart);
}

/**
 * Remove the active shape of `chart` (the `eraseshape` modebar button; plotly.js
 * `eraseActiveShape`): one GUI `relayout` of `shapes` without it. Returns whether a shape was
 * active. Click an `editable` shape (drawn shapes are) to make it active.
 *
 * @example
 * ```ts
 * // A "Delete" button of your own, next to the chart:
 * button.addEventListener('click', () => eraseActiveShape(chart));
 * ```
 */
export function eraseActiveShape(chart: object): boolean {
  return erasers.get(chart)?.() ?? false;
}
