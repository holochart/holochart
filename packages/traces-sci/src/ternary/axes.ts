/**
 * What a ternary subplot's axes draw (CHART-3), following plotly.js `Ternary.drawAx` and
 * `drawAxes`: the grid, the three sides, their ticks and labels, and a title at each corner. Pure,
 * in geometric px (the triangle's centroid at the origin, y up).
 *
 * Plotly draws `aaxis` and `caxis` as vertical axes turned by ±30°. The positions of ticks and
 * labels below are those of its turned groups.
 */
import type { FullLayout, RGBAColor } from '@mk7s/holochart-core';
import type { MarginPush } from '@mk7s/holochart-runtime';
import { regionRings } from '../polar/geometry.ts';
import {
  color,
  label,
  num,
  segment,
  strokes,
  type AxisLayer,
  type PolarLabel,
  type PolarScene,
  type Strokes,
} from '../polar/axes.ts';
import { COMPONENTS, type Component, type TernarySubplot } from './subplot.ts';

type Container = Record<string, unknown>;

const COS = Math.cos(Math.PI / 6);
const SIN = 0.5;
/** Plotly's `MID_SHIFT`: a label's vertical middle, as a fraction of the font size. */
const MID_SHIFT = 0.35;

interface Side {
  /** The sides' ends, as fractions `[a, c]` of the span: at the axis' minimum and maximum. */
  readonly line: readonly [readonly [number, number], readonly [number, number]];
  /** The far end of the grid line at fraction `f`. */
  readonly grid: (f: number) => readonly [number, number];
  /** Outward normal of the side. */
  readonly normal: readonly [number, number];
  /** Direction of outside ticks (along the grid lines). */
  readonly tick: readonly [number, number];
  /** Turn of the axis (clockwise, as a sine): 30°, 0 or -30°. */
  readonly turn: number;
  readonly anchorX: PolarLabel['anchorX'];
}

const SIDES: Readonly<Record<Component, Side>> = {
  // prettier-ignore
  a: { line: [[0, 0], [1, 0]], grid: (f) => [f, 1 - f], normal: [-COS, SIN], tick: [-1, 0], turn: SIN, anchorX: 'right' },
  // prettier-ignore
  b: { line: [[0, 1], [0, 0]], grid: (f) => [1 - f, 0], normal: [0, -1], tick: [SIN, -COS], turn: 0, anchorX: 'center' },
  // prettier-ignore
  c: { line: [[1, 0], [0, 1]], grid: (f) => [0, f], normal: [COS, SIN], tick: [SIN, COS], turn: -SIN, anchorX: 'left' },
};

/** Where a tick label goes from its tick, before the axis is turned (Plotly's `makeLabelFns`). */
function labelOffset(k: Component, axis: Container, size: number): [number, number] {
  const outside = axis['ticks'] === 'outside';
  const length = outside ? num(axis['ticklen'], 5) : 0;
  const width = num(axis['linewidth'], 1) || 1;
  const standoff =
    (outside ? length * COS + 1 : 0) +
    (outside || axis['showline'] === true ? 0.2 * size : 0) +
    width / 2;
  const shift = length * SIN;
  if (k === 'b') return [shift, standoff + size];
  return k === 'a' ? [-standoff, shift + MID_SHIFT * size] : [standoff, MID_SHIFT * size - shift];
}

/** The scene of one subplot. `ternary` is its defaulted container in the current layout. */
export function buildTernaryScene(sp: TernarySubplot, ternary: Container): PolarScene {
  const below: AxisLayer = { strokes: [], labels: [] };
  const above: AxisLayer = { strokes: [], labels: [] };
  const grid: Strokes[] = [];
  const axes = COMPONENTS.map((k) => (ternary[`${k}axis`] ?? {}) as Container);
  COMPONENTS.forEach((k, i) => {
    const axis = axes[i]!;
    const side = SIDES[k];
    const layer = axis['layer'] === 'below traces' ? below : above;
    const [p0, p1] = side.line.map(([a, c]) => sp.at(a, c)) as [[number, number], [number, number]];
    const ticks = sp.ticks(k).map((t) => ({
      ...t,
      x: p0[0] + (p1[0] - p0[0]) * t.at,
      y: p0[1] + (p1[1] - p0[1]) * t.at,
    }));
    if (axis['showgrid'] === true) {
      const g = strokes(axis['gridcolor'], axis['gridwidth'], axis['griddash']);
      // At its minimum the grid line lies on the next side: that side's line covers it.
      const covered = axes[(i + 1) % 3]!['showline'] === true;
      for (const t of ticks) {
        if (covered && t.at < 1e-6) continue;
        segment(g, t.x, t.y, ...sp.at(...side.grid(t.at)));
      }
      grid.push(g);
    }
    if (axis['showline'] === true) {
      const l = strokes(axis['linecolor'], axis['linewidth'], 'solid');
      segment(l, ...p0, ...p1);
      layer.strokes.push(l);
    }
    const sign = axis['ticks'] === 'outside' ? 1 : axis['ticks'] === 'inside' ? -1 : 0;
    if (sign !== 0) {
      const l = strokes(axis['tickcolor'], axis['tickwidth'], 'solid');
      const pad = (sign * (num(axis['linewidth'], 1) || 1)) / 2;
      const length = sign * num(axis['ticklen'], 5);
      for (const t of ticks) {
        const x = t.x + side.normal[0] * pad;
        const y = t.y + side.normal[1] * pad;
        segment(l, x, y, x + side.tick[0] * length, y + side.tick[1] * length);
      }
      layer.strokes.push(l);
    }
    if (axis['showticklabels'] === true) {
      const size = num((axis['tickfont'] as Container | undefined)?.['size'], 12);
      const angle = num(axis['tickangle'], 0);
      const [dx, dy] = labelOffset(k, axis, size);
      // The label turns around a point half its size above the baseline.
      const cos = side.turn === 0 ? 1 : COS;
      const px = dx * cos - (dy - size / 2) * side.turn;
      const py = dx * side.turn + (dy - size / 2) * cos;
      const a = (angle * Math.PI) / 180;
      const x = px - (Math.sin(a) * size) / 2;
      const y = py + (Math.cos(a) * size) / 2;
      const anchorX =
        k !== 'b' || angle === 0
          ? side.anchorX
          : angle < 0
            ? ('right' as const)
            : ('left' as const);
      for (const t of ticks) {
        if (t.text === '') continue;
        layer.labels.push(
          label(t.text, t.x + x, t.y - y, axis['tickfont'], anchorX, 'baseline', angle),
        );
      }
    }
  });
  titles(sp, axes, above);
  const bgcolor: RGBAColor = color(ternary['bgcolor']);
  return { background: { ...regionRings(sp.region), color: bgcolor }, grid, below, above };
}

/** The room between the top corner and its title, and around the titles at the base. */
function titlePads([a, b, c]: readonly Container[]): readonly [top: number, base: number] {
  const tick = (axis: Container): number =>
    axis['showticklabels'] === true
      ? num((axis['tickfont'] as Container | undefined)?.['size'], 12)
      : 0;
  const length = (axis: Container): number =>
    axis['ticks'] === 'outside' ? num(axis['ticklen'], 5) : 0;
  return [Math.max(tick(a!) / 2, tick(c!) * 0.75 + length(c!) * 0.87), tick(b!) + length(b!) + 3];
}

function titleOf(axis: Container): { text: string; font: Container | undefined; size: number } {
  const { text, font } = (axis['title'] ?? {}) as { text?: unknown; font?: Container };
  return { text: typeof text === 'string' ? text : '', font, size: num(font?.['size'], 14) };
}

/** The corner titles, clear of the tick labels next to them. */
function titles(sp: TernarySubplot, axes: readonly Container[], layer: AxisLayer): void {
  const [top, base] = titlePads(axes);
  const corners = [sp.at(1, 0), sp.at(0, 0), sp.at(0, 1)];
  corners.forEach(([x, y], i) => {
    const { text, font, size } = titleOf(axes[i]!);
    if (text === '') return;
    const dy = i === 0 ? top + size / 3 : -base - size * 0.83;
    const dx = [0, -base, base][i]!;
    layer.labels.push(label(text, x + dx, y + dy, font, 'center', 'baseline', 0));
  });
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
