/** What annotations add to an automatic axis range (Plotly's `annotations/calc_autorange.js`). */
import type { AxisExtremes, FullLayout } from '@mk7s/holochart-core';
import type { AxisInfo } from '@mk7s/holochart-runtime';
import { measureStyled, styledText, textFont, type MeasureLine } from '../shared/text.ts';
import { parseRef } from './refs.ts';
import { annotationsOf, type FullAnnotation } from './schema.ts';

type Letter = 'x' | 'y';
type RangeAxis = Pick<AxisInfo, 'id' | 'letter' | 'scale' | 'full'>;

/** Which way the text box lies from its anchor, in box sizes (to the right and down). */
const SIDE: Readonly<Record<string, number>> = { left: 0.5, top: 0.5, right: -0.5, bottom: -0.5 };

interface Box {
  /** Width and height of the text box as drawn, turned by `textangle`. */
  readonly size: Record<Letter, number>;
  /** From the anchor to the center of the box, px to the right and down. */
  readonly offset: Record<Letter, number>;
}

function textBox(a: FullAnnotation, measure: MeasureLine): Box {
  const text = measureStyled(styledText(a.text, textFont(a.font)), measure);
  const pad = 2 * (a.borderwidth + a.borderpad);
  const w = Math.round((a.width ?? text.width) + pad);
  const h = Math.round((a.height ?? text.height) + pad);
  const angle = (a.textangle * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const c = Math.abs(cos);
  const s = Math.abs(sin);
  const size = { x: c * w + s * h, y: s * w + c * h };
  const right = SIDE[a.xanchor] ?? 0;
  const down = SIDE[a.yanchor] ?? 0;
  // As drawn: an arrow starts at an edge of the turned box.
  const offset = a.showarrow
    ? { x: cos * w * right - sin * h * down, y: sin * w * right + cos * h * down }
    : { x: size.x * right, y: size.y * down };
  return { size, offset };
}

/**
 * Autorange contributions of annotations on data axes, by axis id: the point and the arrow's tail,
 * padded by the text box and the arrow heads, so that the whole annotation fits in the plot.
 * Paper and domain references don't count, and nothing counts in a figure without traces.
 */
export function annotationExtremes(
  fullLayout: FullLayout,
  axes: ReadonlyMap<string, RangeAxis>,
  traceCount: number,
  measure: MeasureLine,
): Record<string, AxisExtremes> | undefined {
  if (traceCount === 0) return undefined;
  const out: Record<string, AxisExtremes> = {};
  for (const a of annotationsOf(fullLayout)) {
    if (a.visible === false) continue;
    let box: Box | undefined;
    for (const letter of ['x', 'y'] as const) {
      const ref = a[`${letter}ref`];
      const parsed = parseRef(ref);
      const axis = parsed?.kind === 'data' ? axes.get(parsed.axis) : undefined;
      if (axis?.letter !== letter) continue;
      box ??= textBox(a, measure);
      const acc = (out[axis.id] ??= { min: [], max: [] });
      // Screen px grow to the right and down; values grow to the right and up.
      const up = String(axis.full.autorange).includes('reversed') === (letter === 'x') ? -1 : 1;
      const shift = letter === 'x' ? a.xshift : -a.yshift;
      const add = (value: unknown, before: number, after: number): void => {
        const l = axis.scale.r2l(value);
        if (!Number.isFinite(l)) return;
        const lo = Math.max(0, before - shift);
        const hi = Math.max(0, after + shift);
        acc.min.push({ l, padPx: up > 0 ? lo : hi });
        acc.max.push({ l, padPx: up > 0 ? hi : lo });
      };

      const half = box.size[letter] / 2;
      const offset = box.offset[letter];
      const value = a[letter];
      if (!a.showarrow) {
        add(value, half - offset, half + offset);
        continue;
      }
      const head = 3 * a.arrowsize * a.arrowwidth;
      const start = 3 * a.startarrowsize * a.arrowwidth;
      const tail = a[`a${letter}`];
      if (a[`a${letter}ref`] === ref) {
        add(value, head, head);
        add(tail, Math.max(half - offset, start), Math.max(half + offset, start));
      } else {
        const d = Number(tail ?? (letter === 'x' ? -10 : -30)) || 0;
        add(
          value,
          Math.max(half - offset - d, head, start - d),
          Math.max(half + offset + d, head, start + d),
        );
      }
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}
