import {
  colorAt,
  dashPeriod,
  scalarAt,
  type LineCap,
  type LineData,
  type SegmentFrame,
} from '@mk7s/holochart-render';
import { computeSegmentFrame, dashDistance } from '@mk7s/holochart-render/line-geometry';
import { lineProject, svgLineShape, type LineProject } from './svg-line-shape.ts';
import { n, paint, rgb, unit } from './svg-paint.ts';

export interface SvgLinePoint {
  xy: [number, number];
  index: number;
}

/** PDFKit rejects zero dash lengths, including round dots defined by a zero-length mark. */
export function pdfLineDashes(dash: readonly number[]): readonly number[] {
  if (!dash.includes(0)) return dash;
  const period = dashPeriod(dash);
  const minimum = Math.min(0.0001, period / (2 * dash.length));
  const lengths = dash.map((length) => Math.max(length, minimum));
  const scale = period / dashPeriod(lengths);
  return lengths.map((length) => length * scale);
}

/** Emit per-segment strips only for subpaths whose style cannot be expressed by one SVG stroke. */
export function svgStyledLine(
  points: readonly SvgLinePoint[],
  data: Readonly<LineData>,
  dash: readonly number[],
  pixelRatio: number,
  target: 'svg' | 'pdf',
  parts: string[],
  nextId: () => number,
): boolean {
  const period = dashPeriod(dash);
  const aa = 1 / pixelRatio;
  const from = [0, 0, 0, 0];
  const to = [0, 0, 0, 0];
  let phase = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const len = Math.hypot(b.xy[0] - a.xy[0], b.xy[1] - a.xy[1]);
    const at = phase;
    // Even a culled, zero-width segment advances the renderer's accumulated dash phase.
    if (period > 0) phase = (phase + len) % period;
    const width = scalarAt(data.width, a.index, 1);
    if (!(width > 0) || !Number.isFinite(width) || !Number.isFinite(len)) continue;
    const opacity = data.opacity * Math.min(width / aa, 1);
    colorAt(data.color, a.index, from);
    colorAt(data.color, b.index, to);
    if (!(opacity > 0) || (from[3]! <= 0 && to[3]! <= 0)) continue;

    const frame = computeSegmentFrame(
      points[i - 1]?.xy,
      a.xy,
      b.xy,
      points[i + 2]?.xy,
      Math.max(width, aa),
      data.join,
      data.cap,
      data.miterLimit,
    );
    // Page coordinates keep PDFKit's transparency pattern in the same space as the page.
    const project = lineProject(frame);
    const shape = svgLineShape(frame, aa, data.join, project);
    if (!shape) continue;
    const gradient = len > 0 && from.some((channel, i) => channel !== to[i]);
    // PDFKit's soft mask for an alpha gradient can repeat across the joins of a styled line.
    if (target === 'pdf' && gradient && Math.min(from[3]!, to[3]!) * opacity < 1) return false;
    const id = `hc-line-${nextId()}`;
    const color = linePaint(id, frame, from, to, opacity, gradient);
    const owned = shape.ownership ? clip(`${id}-join`, shape.ownership) : '';
    const contents =
      period > 0 && Number.isFinite(period)
        ? clip(`${id}-outline`, shape.path) +
          `<g clip-path="url(#${id}-outline)">${dashed(frame, shape, dash, period, at, data.cap, color.attribute, id, project)}</g>`
        : `<path d="${shape.path}" ${color.attribute('fill')}/>`;
    parts.push(
      color.definition +
        owned +
        (owned ? `<g clip-path="url(#${id}-join)">${contents}</g>` : contents),
    );
  }
  return true;
}

function linePaint(
  id: string,
  frame: SegmentFrame,
  a: number[],
  b: number[],
  opacity: number,
  gradient: boolean,
) {
  if (!gradient) {
    return { definition: '', attribute: (key: string) => paint(key, a, opacity) };
  }
  const stop = (offset: number, color: number[]): string =>
    `<stop offset="${offset}" stop-color="${rgb(color)}" stop-opacity="${n(unit(color[3]! * opacity))}"/>`;
  return {
    definition: `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${n(frame.a[0])}" y1="${n(frame.a[1])}" x2="${n(frame.b[0])}" y2="${n(frame.b[1])}">${stop(0, a)}${stop(1, b)}</linearGradient></defs>`,
    attribute: (key: string) => `${key}="url(#${id})"`,
  };
}

function clip(id: string, d: string): string {
  return `<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs>`;
}

function dashed(
  { len, halfWidth }: SegmentFrame,
  { left, right }: { left: number; right: number },
  dash: readonly number[],
  period: number,
  phase: number,
  cap: LineCap,
  attribute: (key: string) => string,
  id: string,
  project: LineProject,
): string {
  const band = (x: number, right: number, h: number): string =>
    `M${project(x, -h)}L${project(right, -h)}L${project(right, h)}L${project(x, h)}Z`;
  const rect = (x: number, right: number, h: number, attrs: string): string =>
    h > 0 && right > x ? `<path d="${band(x, right, h)}" ${attrs}/>` : '';
  // Beyond the segment axis the shader holds the dash state (and the color) at the vertex.
  const reach = (x: number): number => {
    const distance = dashDistance(phase + x, dash);
    switch (cap) {
      case 'round':
        return Math.sqrt(Math.max(0, halfWidth ** 2 - Math.max(0, distance) ** 2));
      case 'square':
        return distance <= halfWidth ? halfWidth : 0;
      default:
        return distance <= 0 ? halfWidth : 0;
    }
  };
  const fill = attribute('fill');
  const ends = rect(left, 0, reach(0), fill) + rect(len, right, reach(len), fill);
  if (!(len > 0)) return ends;

  // Start sufficiently far back to leave the caps of neighbouring dashes intact. Clip off that
  // extension so the two endpoint rectangles and this repeating stroke never blend over each other.
  const extension = period + halfWidth;
  const bandId = `${id}-band`;
  return (
    clip(bandId, band(0, len, halfWidth)) +
    `<path d="M${project(-extension, 0)}L${project(len + extension, 0)}" fill="none" ${attribute('stroke')} stroke-width="${2 * halfWidth}" stroke-linecap="${cap}" stroke-dasharray="${dash.join(' ')}" stroke-dashoffset="${(phase - extension) % period}" clip-path="url(#${bandId})"/>` +
    ends
  );
}
