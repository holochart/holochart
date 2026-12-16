import { withPatterns, type PatternFill, type PatternModule } from '@mk7s/holochart-render';
import { n, paint, unit } from './svg-paint.ts';

type ResolvedPattern = ReturnType<PatternModule['resolvePattern']>;

interface PatternPainter {
  fill(index: number, x: number, y: number, opacity: number): string | undefined;
}

/** Pattern fills use the renderer's resolved arrays once the offscreen chart has settled. */
export function svgPatterns(
  fill: PatternFill | null,
  count: number,
  definitions: string[],
  nextId: () => number,
): PatternPainter | null | undefined {
  if (!fill) return null;
  let painter: PatternPainter | undefined;
  withPatterns((pattern) => {
    painter = patternPainter(pattern.resolvePattern(fill, count), pattern, definitions, nextId);
  });
  return painter;
}

function patternPainter(
  { style, fg, bg }: ResolvedPattern,
  math: Pick<PatternModule, 'patternLineWidth' | 'patternDotRadius'>,
  definitions: string[],
  nextId: () => number,
): PatternPainter {
  const byTile = new Map<string, string>();
  return {
    fill(index, x, y, opacity) {
      const i = index * 4;
      const shape = style[i]!;
      if (!shape) return undefined;
      const size = style[i + 1]!;
      const solidity = unit(style[i + 2]!);
      const scale = unit(opacity);
      if (scale === 0) return 'fill="none"';

      const foreground = paint('fill', fg.subarray(i, i + 4));
      const background = bg.subarray(i, i + 4);
      if (!(size > 0) || !Number.isFinite(size) || solidity === 0 || foreground === 'fill="none"')
        return paint('fill', background, scale);

      const diagonal = shape <= 3;
      const period = diagonal ? size * Math.SQRT2 : size;
      const tile = `patternUnits="userSpaceOnUse" x="${n(x)}" y="${n(y)}" width="${period}" height="${period}" viewBox="0 0 ${period} ${period}"`;
      const backgroundPaint = paint('fill', background);
      const base =
        backgroundPaint === 'fill="none"'
          ? ''
          : `<rect width="${period}" height="${period}" ${backgroundPaint}/>`;
      const geometry =
        shape === 7
          ? `<circle cx="${size / 2}" cy="${size / 2}" r="${math.patternDotRadius(size, solidity)}" ${foreground}/>`
          : hatch(shape, period, math.patternLineWidth(shape, size, solidity), foreground);
      const key = tile + '>' + base + geometry;
      let id = byTile.get(key);
      if (id === undefined) {
        id = `hc-pattern-${nextId()}`;
        byTile.set(key, id);
        definitions.push(`<defs><pattern id="${id}" ${key}</pattern></defs>`);
      }
      // The shader applies the primitive opacity after compositing the foreground over the base.
      return `fill="url(#${id})"${scale < 1 ? ` fill-opacity="${n(scale)}"` : ''}`;
    },
  };
}

function hatch(shape: number, size: number, width: number, foreground: string): string {
  if (shape <= 3) {
    // A square diagonal tile contains one full stripe and the adjacent stripes at its corners.
    // Use polygons with the same winding so a cross hatch composites its foreground only once.
    const padding = width * Math.SQRT1_2;
    const stripe = (slope: number, y: number): string => {
      const start = y - size * slope;
      const end = y + 2 * size * slope;
      return `M${-size} ${start - padding}L${2 * size} ${end - padding}V${end + padding}L${-size} ${start + padding}Z`;
    };
    const up = shape === 2 ? '' : [0, size, size * 2].map((y) => stripe(-1, y)).join('');
    const down = shape === 1 ? '' : [-size, 0, size].map((y) => stripe(1, y)).join('');
    return `<path d="${up}${down}" ${foreground}/>`;
  }
  const low = (size - width) / 2;
  if (shape === 5) return `<rect x="${low}" width="${width}" height="${size}" ${foreground}/>`;
  if (shape === 4) return `<rect y="${low}" width="${size}" height="${width}" ${foreground}/>`;
  const high = size - low;
  // One plus-shaped outline keeps the crossing at the same opacity as each stripe.
  return `<path d="M${low} 0H${high}V${low}H${size}V${high}H${high}V${size}H${low}V${high}H0V${low}H${low}Z" ${foreground}/>`;
}
