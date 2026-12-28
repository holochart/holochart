/**
 * `carpet` renderer (CHART-11), following plotly.js `traces/carpet/plot.js` and `orient_text.js`:
 * up to four line primitives per axis (minor and major grid lines, the first and the last line)
 * and one batch of text for the labels and titles. Labels keep their distance from the grid in px
 * and turn with its lines, so a zoom places them again; a pan only moves them.
 */
import { richTextLabel, toRGBA, type FullTrace } from '@mk7s/holochart-core';
import {
  createTextPrimitive,
  LinePrimitive,
  measureText,
  textFontFrom,
  type LineData,
  type RGBA,
  type TextLabel,
  type TextPrimitive,
} from '@mk7s/holochart-render';
import type {
  TracePlotContext,
  TraceRenderer,
  TraceUpdatePlan,
  TraceView,
} from '@mk7s/holochart-runtime';
import type { CarpetCalc, CarpetLabel, CarpetLines } from './calc.ts';

type Container = Record<string, unknown>;
type Letter = 'a' | 'b';

/** Plotly's line height, and how far a label's middle is above its baseline, in font sizes. */
const LINE_SPACING = 1.3;
const MIDDLE = 0.35;

/**
 * Draw order: `zorder`, then above bars and below boxes and lines (Plotly's layers). The numbers
 * match `traces-basic/src/shared/render-order.ts`, which this package can't import more of.
 */
const renderOrder = (trace: FullTrace, index: number): number =>
  Number(trace['zorder'] ?? 0) * 1e6 + 7e4 + index;

/** Signed px per linear unit (y up). */
interface Scales {
  readonly scaleX: number;
  readonly scaleY: number;
}

const colorOf = (v: unknown): RGBA => (toRGBA(String(v)) ?? [0, 0, 0, 1]) as RGBA;

/** The lines of a carpet from the bottom up, each with its style. */
export function carpetStrokes(calc: CarpetCalc, trace: FullTrace): (Partial<LineData> | null)[] {
  const opacity = Number(trace['opacity'] ?? 1);
  const stroke = (axis: Container, part: string, lines: CarpetLines, shown: unknown) =>
    shown && lines.x.length > 0
      ? {
          ...lines,
          color: colorOf(axis[`${part}color`]),
          width: Number(axis[`${part}width`] ?? 1),
          dash: (axis[`${part}dash`] ?? 'solid') as LineData['dash'],
          opacity,
        }
      : null;
  const axes = (['a', 'b'] as const).map((k) => [trace[`${k}axis`] as Container, calc[k]] as const);
  return [
    ...axes.map(([axis, { minor }]) => stroke(axis, 'minorgrid', minor, axis['showgrid'])),
    ...axes.map(([axis, { major }]) => stroke(axis, 'grid', major, axis['showgrid'])),
    ...axes.flatMap(([axis, { start, end }]) => [
      stroke(axis, 'startline', start, axis['startline']),
      stroke(axis, 'endline', end, axis['endline']),
    ]),
  ];
}

/** The clockwise angle, in degrees, of a direction in linear coordinates. */
const angleOf = (dx: number, dy: number, { scaleX, scaleY }: Scales): number =>
  (Math.atan2(-dy * scaleY, dx * scaleX) * 180) / Math.PI;

/** An angle turned by half a turn if text at that angle would be upside down. */
const upright = (angle: number): number =>
  angle < -90 ? angle + 180 : angle > 90 ? angle - 180 : angle;

/** Text at `along` px in its own direction and `down` px below its place. */
function placed(
  text: string,
  fontIn: unknown,
  [x, y]: readonly [number, number],
  angle: number,
  along: number,
  down: number,
  anchorX: TextLabel['anchorX'],
  opacity: number,
): TextLabel {
  const container = fontIn as Container;
  const font = textFontFrom((field) => container[field]);
  const rich = richTextLabel(text, font, { newlines: 'break' });
  const turn = (angle * Math.PI) / 180;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const [r, g, b, alpha] = colorOf(container['color']);
  return {
    text: rich?.text ?? text,
    ...(rich?.runs ? { runs: rich.runs } : {}),
    font: rich?.font ?? font,
    color: [r, g, b, alpha * opacity],
    x,
    y,
    angle,
    anchorX: anchorX!,
    anchorY: 'baseline',
    offset: [along * cos - down * sin, along * sin + down * cos],
  };
}

/** The labels and the title of one axis, for one zoom level. */
export function carpetAxisLabels(
  calc: CarpetCalc,
  trace: FullTrace,
  letter: Letter,
  scales: Scales,
): TextLabel[] {
  const { grid } = calc;
  const axis = trace[`${letter}axis`] as Container & {
    title?: { text?: string; font?: { size: number }; offset?: number };
  };
  const opacity = Number(trace['opacity'] ?? 1);
  const padding = Number(axis['labelpadding']);
  const { size } = axis['tickfont'] as { size: number };
  let extent = 0;
  const labels = calc[letter].labels.map((label: CarpetLabel): TextLabel => {
    const line = angleOf(label.dx, label.dy, scales);
    const { tickangle } = axis;
    const angle = upright(typeof tickangle === 'number' ? tickangle : line);
    // Away from the grid: along the line, or against it at its first point.
    const away = line - angle + (label.end === 'start' ? 180 : 0);
    const forward = Math.cos((away * Math.PI) / 180) > 0;
    const out = placed(
      label.text,
      axis['tickfont'],
      [label.x, label.y],
      angle,
      forward ? padding : -padding,
      MIDDLE * size,
      forward ? 'left' : 'right',
      opacity,
    );
    if (axis['showticklabels'] !== 'end') {
      extent = Math.max(extent, measureText(out.text, out.font as never).width + padding);
    }
    return out;
  });

  const { text, font, offset } = axis.title ?? {};
  if (!text || !font || !grid) return labels;
  // Halfway along the edge where the axis' lines begin.
  const [own, other] = letter === 'a' ? [grid.a, grid.b] : [grid.b, grid.a];
  const [from, to] = [own[0]!, own.at(-1)!];
  const at = (p: number, q: number): [number, number] =>
    letter === 'a' ? grid.point(p, q) : grid.point(q, p);
  const middle = (from + to) / 2;
  const place = at(middle, other[0]!);
  const [x0, y0] = at(middle - (to - from) / 10, other[0]!);
  const [x1, y1] = at(middle + (to - from) / 10, other[0]!);
  const [xi, yi] = at(middle, other[0]! + (other.at(-1)! - other[0]!) / 10);
  const angle = upright(angleOf(x1 - x0, y1 - y0, scales));
  const inward = angleOf(xi - place[0], yi - place[1], scales);
  const above = Math.sin(((inward - angle) * Math.PI) / 180) > 0;
  const distance = extent + font.size + (offset ?? 0);
  const lines = text.split(/<br\s*\/?>/i).length;
  const down = above ? (1.5 - lines) * LINE_SPACING * font.size - distance : distance;
  return [...labels, placed(text, font, place, angle, 0, down, 'center', opacity)];
}

class CarpetView implements TraceView<CarpetCalc> {
  readonly #lines: (LinePrimitive | undefined)[] = [];
  #text: TextPrimitive | undefined;
  #scale = '';

  constructor(ctx: TracePlotContext<CarpetCalc>) {
    this.update(ctx, { calc: true, plot: true, style: true, transform: true });
  }

  update(ctx: TracePlotContext<CarpetCalc>, plan: TraceUpdatePlan): void {
    const { trace, calc, transform } = ctx;
    const redraw = plan.calc || plan.plot || plan.style;
    const order = renderOrder(trace, ctx.index);
    if (redraw) {
      carpetStrokes(calc, trace).forEach((data, k) => {
        const line = this.#lines[k];
        if (!data) {
          if (line) ctx.remove(line);
          this.#lines[k] = undefined;
        } else if (line) line.update(data);
        else {
          const added = new LinePrimitive(ctx.primitives, data);
          ctx.add(added);
          this.#lines[k] = added;
        }
      });
    }
    this.#lines.forEach((line, k) => {
      if (!line) return;
      line.setTransform(transform);
      line.object.renderOrder = order + k / 20;
    });
    const scale = `${transform.scaleX} ${transform.scaleY}`;
    if (redraw || scale !== this.#scale) {
      this.#scale = scale;
      const labels = (['a', 'b'] as const).flatMap((k) =>
        carpetAxisLabels(calc, trace, k, transform),
      );
      if (labels.length > 0 && !this.#text) {
        this.#text = createTextPrimitive(ctx.primitives, { mode: 'fixed', sizing: 'screen' });
        ctx.add(this.#text);
      }
      this.#text?.update({ labels });
    }
    if (!this.#text) return;
    this.#text.setTransform(transform);
    this.#text.object.renderOrder = order + 0.5;
  }
}

export const carpetRenderer: TraceRenderer<CarpetCalc> = {
  create: (ctx) => new CarpetView(ctx),
};
