/**
 * What a Smith chart's axes draw (CHART-11), following plotly.js `Polar.updateRadialAxis` and
 * `updateAngularAxis` for Smith charts: the circles of constant resistance and the arcs of constant
 * reactance, the axis across the middle and the outline, their ticks and labels. Pure, in geometric
 * px (the center at the origin, y up).
 */
import { angleDelta, arcPoints, gridLinePoints, regionRings, TAU } from '../polar/geometry.ts';
import {
  color,
  label,
  num,
  polyline,
  ringLabel,
  segment,
  strokes,
  type AxisLayer,
  type PolarScene,
  type Strokes,
} from '../polar/axes.ts';
import { AXES, type Part, type SmithSubplot } from './subplot.ts';

type Container = Record<string, unknown>;

/** Plotly's `MID_SHIFT`: a label's vertical middle, as a fraction of the font size. */
const MID_SHIFT = 0.35;

const sizeOf = (axis: Container): number =>
  num((axis['tickfont'] as Container | undefined)?.['size'], 12);

/** An arc of the circle around `(cx, cy)`, appended to `s`. */
function arc(s: Strokes, cx: number, cy: number, r: number, a0: number, a1: number): void {
  const line = { x: [] as number[], y: [] as number[] };
  arcPoints(r, a0, a1, line);
  polyline(s, { x: line.x.map((x) => x + cx), y: line.y.map((y) => y + cy) });
}

/** The arc of constant reactance `v`, from the outline to the right end. */
function reactance(s: Strokes, sp: SmithSubplot, v: number): void {
  const { radius } = sp;
  if (v === 0) return segment(s, -radius, 0, radius, 0);
  // Its circle touches the right end from above or below.
  const cy = radius / v;
  const [x, y] = sp.at(0, v);
  const end = (-Math.sign(v) * TAU) / 4;
  const start = Math.atan2(y - cy, x - radius);
  arc(s, radius, cy, Math.abs(cy), end + angleDelta(end, start), end);
}

/** The labels of the real axis, turned around a point half their size above the baseline. */
function realLabels(sp: SmithSubplot, axis: Container, layer: AxisLayer): void {
  const top = axis['side'] !== 'bottom';
  const size = sizeOf(axis);
  const angle = num(axis['tickangle'], 0);
  const sign = top ? -1 : 1;
  const ticklen = axis['ticks'] === axis['side'] ? num(axis['ticklen'], 5) : 0;
  const standoff =
    ticklen + (axis['showline'] === true ? 0.2 * size : 0) + (num(axis['linewidth'], 1) || 1) / 2;
  // Plotly's `makeLabelFns` of a horizontal axis.
  const upright = Math.abs(angle) !== 90;
  const down = upright
    ? top
      ? -0.2
      : 1
    : angle < 0 && !top
      ? 0.7
      : angle > 0 && top
        ? MID_SHIFT
        : 0.5;
  const dx = upright ? 0 : (MID_SHIFT / 2) * (angle / 90) * size;
  const dy = standoff * sign + (down - 0.5) * size;
  const a = (angle * Math.PI) / 180;
  const anchor =
    angle === 0 || Math.abs(angle) === 180 ? 'center' : angle * sign < 0 ? 'right' : 'left';
  for (const { v, text } of sp.ticks('real')) {
    if (text === '') continue;
    const x = sp.at(v, 0)[0] + dx - (Math.sin(a) * size) / 2;
    const y = -dy - (Math.cos(a) * size) / 2;
    layer.labels.push(label(text, x, y, axis['tickfont'], anchor, 'baseline', angle));
  }
}

/** The scene of one Smith chart. `smith` is its defaulted container in the current layout. */
export function buildSmithScene(sp: SmithSubplot, smith: Container): PolarScene {
  const { radius } = sp;
  const below: AxisLayer = { strokes: [], labels: [] };
  const above: AxisLayer = { strokes: [], labels: [] };
  const grid: Strokes[] = [];
  const axisOf = (part: Part): [Container, AxisLayer] => {
    const axis = (smith[AXES[part]] ?? {}) as Container;
    return [axis, axis['layer'] === 'below traces' ? below : above];
  };

  // ---- Imaginary axis ---------------------------------------------------------------------------
  const [imaginary, outer] = axisOf('imag');
  const around = sp.ticks('imag');
  if (imaginary['showgrid'] === true) {
    const g = strokes(imaginary['gridcolor'], imaginary['gridwidth'], imaginary['griddash']);
    for (const { v } of around) reactance(g, sp, v);
    grid.push(g);
  }
  if (imaginary['showline'] === true) {
    const l = strokes(imaginary['linecolor'], imaginary['linewidth'], 'solid');
    const ring = { x: [] as number[], y: [] as number[] };
    gridLinePoints(sp.region, radius, ring);
    polyline(l, ring);
    outer.strokes.push(l);
  }
  const ends = [{ v: Infinity, text: '∞' }, ...around].map((t) => {
    const [x, y] = sp.at(0, t.v);
    return { ...t, at: Math.atan2(y, x) };
  });
  const direction = { outside: 1, inside: -1 }[String(imaginary['ticks'])];
  if (direction !== undefined) {
    const t = strokes(imaginary['tickcolor'], imaginary['tickwidth'], 'solid');
    const r0 = radius + (direction * (num(imaginary['linewidth'], 1) || 1)) / 2;
    const r1 = r0 + direction * num(imaginary['ticklen'], 5);
    for (const { at } of ends) {
      const c = Math.cos(at);
      const s = Math.sin(at);
      segment(t, r0 * c, r0 * s, r1 * c, r1 * s);
    }
    outer.strokes.push(t);
  }
  if (imaginary['showticklabels'] === true) {
    for (const t of ends) {
      if (t.text === '') continue;
      outer.labels.push(
        ringLabel({ ...t, fontScale: t.v === Infinity ? 1.75 : 1 }, radius, imaginary),
      );
    }
  }

  // ---- Real axis --------------------------------------------------------------------------------
  const [real, across] = axisOf('real');
  const along = sp.ticks('real');
  if (real['showgrid'] === true) {
    const g = strokes(real['gridcolor'], real['gridwidth'], real['griddash']);
    for (const { v } of along) {
      const r = radius / (v + 1);
      arc(g, radius - r, 0, r, 0, TAU);
    }
    grid.push(g);
  }
  if (real['showline'] === true) {
    const l = strokes(real['linecolor'], real['linewidth'], 'solid');
    segment(l, -radius, 0, radius, 0);
    across.strokes.push(l);
  }
  const up = { top: 1, bottom: -1 }[String(real['ticks'])];
  if (up !== undefined) {
    const t = strokes(real['tickcolor'], real['tickwidth'], 'solid');
    const y0 = (up * (num(real['linewidth'], 1) || 1)) / 2;
    for (const { v } of along) {
      const [x] = sp.at(v, 0);
      segment(t, x, y0, x, y0 + up * num(real['ticklen'], 5));
    }
    across.strokes.push(t);
  }
  if (real['showticklabels'] === true) realLabels(sp, real, across);

  return {
    background: { ...regionRings(sp.region), color: color(smith['bgcolor']) },
    grid,
    below,
    above,
  };
}
