import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  IDENTITY_TRANSFORM,
  triangulateFills,
  type ArcData,
  type FillData,
  type LineData,
  type RectData,
} from '@mk7s/holochart-render';
import { encodeBase64 } from './binary.ts';
import { SvgEmitter, SvgFonts, background, svgFontStyles, xml } from './svg-primitives.ts';

const color = [1, 0, 0, 1] as const;
function sink(): SvgEmitter {
  return new SvgEmitter(10, 100, 1, new SvgFonts('https://chart.example/'));
}

afterEach(() => vi.unstubAllGlobals());

describe('SVG drawing primitives', () => {
  it('uses clamped and reversed lookup colors, alpha and missing values for vector markers', () => {
    const emitter = sink();
    expect(
      emitter.markers({
        count: 4,
        positions: Float32Array.of(0, 0, 0, 5, 0, 0, 10, 0, 0, 15, 0, 0),
        size: Float32Array.of(4, 4, 4, 4),
        style: Float32Array.of(0, 0, 0.5, 0, 0, 0, 0.5, 0, 0, 0, 0.5, 0, 0, 0, 0.5, 0),
        fill: new Uint8Array(),
        stroke: new Uint8Array(16),
        transform: IDENTITY_TRANSFORM,
        colorscale: [
          Float32Array.of(-10, 0.25, 10, 1e38),
          {
            uColorscale: {
              value: { image: { data: Uint8Array.of(255, 0, 0, 255, 0, 0, 255, 0) } },
            },
            uCRange: { value: { x: 0, y: 1 } },
            uReverse: { value: 1 },
            uNanColor: { value: { x: 0, y: 1, z: 0, w: 1 } },
          },
        ],
      }),
    ).toBe(true);
    expect(emitter.parts.filter((part) => part.startsWith('<circle'))).toEqual([
      '<circle r="2" fill="none" stroke="none"/>',
      '<circle r="2" fill="rgb(64,0,191)" fill-opacity="0.125" stroke="none"/>',
      '<circle r="2" fill="rgb(255,0,0)" fill-opacity="0.5" stroke="none"/>',
      '<circle r="2" fill="rgb(0,255,0)" fill-opacity="0.5" stroke="none"/>',
    ]);
  });

  it('writes marker gradients over the box of the symbol, with the marker color last', () => {
    const emitter = sink();
    emitter.markers({
      count: 3,
      positions: Float32Array.of(0, 0, 0, 5, 0, 0, 10, 0, 0),
      size: Float32Array.of(10, 10, 10),
      style: Float32Array.of(0, 0, 0.5, 0, 0, 1, 1, 0, 0, 1, 1, 0),
      fill: Uint8Array.of(255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255),
      stroke: new Uint8Array(12),
      gradient: (i, fill) => {
        const stops = [[0, [0, 0, 1, 1]] as const, [1, fill] as const];
        if (i === 0) return ['radialGradient', '', stops];
        return i === 1 ? ['linearGradient', 'x2="0" y1="1"', stops] : undefined;
      },
      transform: IDENTITY_TRANSFORM,
    });
    const svg = emitter.parts.join('');
    expect(svg).toContain('<radialGradient');
    expect(svg).toContain(
      '<stop offset="0" stop-color="rgb(0,0,255)" stop-opacity="0.5"/><stop offset="1" stop-color="rgb(255,0,0)" stop-opacity="0.5"/>',
    );
    expect(svg).toContain('x2="0" y1="1"');
    // A marker without a gradient keeps its color.
    expect(svg.match(/fill="url\(/g)).toHaveLength(2);
    expect(svg).toContain('fill="rgb(255,0,0)"');
  });

  it('breaks on gaps unless the GPU line connects them, and flips y about the viewport', () => {
    const line: LineData = {
      x: [0, 1, NaN, 2, 3],
      y: [0, 3, 2, 4, 5],
      color,
      width: 1,
      dash: 'dash',
      join: 'miter',
      cap: 'round',
      miterLimit: 4,
      opacity: 0.5,
    };
    const emitter = sink();
    expect(emitter.line(line, IDENTITY_TRANSFORM, [3, 2])).toBe(true);
    expect(emitter.parts).toHaveLength(2);
    expect(emitter.parts[0]).toContain('d="M10 100L11 97"');
    expect(emitter.parts[1]).toContain('d="M12 96L13 95"');
    expect(emitter.parts[0]).toContain('stroke-opacity="0.5"');
    expect(emitter.parts[0]).toContain('stroke-dasharray="3 2"');

    const connected = sink();
    expect(connected.line({ ...line, connectGaps: true }, IDENTITY_TRANSFORM, [])).toBe(true);
    expect(connected.parts).toHaveLength(1);
    expect(connected.parts[0]).toContain('d="M10 100L11 97L12 96L13 95"');
  });

  it('keeps uniform subpaths as strokes and uses gradients for varying vertex colors', () => {
    const line: LineData = {
      x: [0, 1, 2, 3],
      y: [0, 1, 1, 2],
      starts: [2],
      color: new Float32Array([1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1]),
      width: new Float32Array([1, 1, 2, 2]),
      dash: 'solid',
      join: 'miter',
      cap: 'round',
      miterLimit: 4,
      opacity: 1,
    };
    const emitter = sink();
    expect(emitter.line(line, IDENTITY_TRANSFORM, [])).toBe(true);
    expect(emitter.parts[0]).toContain('stroke="rgb(255,0,0)" stroke-width="1"');
    expect(emitter.parts[1]).toContain('stroke="rgb(0,255,0)" stroke-width="2"');
    const varying = sink();
    expect(varying.line({ ...line, starts: [] }, IDENTITY_TRANSFORM, [])).toBe(true);
    expect(varying.parts).toHaveLength(3);
    expect(varying.parts[1]).toContain('<linearGradient id="hc-line-1"');
    expect(varying.parts[1]).toContain('stop-color="rgb(255,0,0)"');
    expect(varying.parts[1]).toContain('stop-color="rgb(0,255,0)"');
    expect(varying.parts[1]).toContain('fill="url(#hc-line-1)"');
  });

  it('writes inside borders as rings so that translucent fills do not sit atop the border', () => {
    const emitter = sink();
    const rectangle: RectData = {
      x0: [0],
      x1: [20],
      y0: [0],
      y1: [10],
      fill: [1, 0, 0, 0.5],
      borderColor: [0, 1, 0, 1],
      cornerRadius: 0,
      borderWidth: 1,
      borderAlign: 'inside',
      snap: false,
      pattern: null,
      depth: 0,
      opacity: 1,
    };
    expect(emitter.rect(rectangle, IDENTITY_TRANSFORM)).toBe(true);
    expect(emitter.parts[0]).toContain('d="M10 90H30V100H10ZM11 91H29V99H11Z" fill-rule="evenodd"');
    expect(emitter.parts[1]).toContain(
      'd="M11 91H29V99H11Z" fill="rgb(255,0,0)" fill-opacity="0.5"',
    );
    expect(background(0, 0, 10, 10, null)).toBe('');
  });

  it('culls collapsed rectangles before writing centered borders', () => {
    const emitter = sink();
    const rectangles: RectData = {
      x0: [0, 4, 8, 12],
      x1: [0, 4.00001, 10, 18],
      y0: [0, 0, 0, 0],
      y1: [4, 4, 0, 4],
      fill: color,
      borderColor: [0, 1, 0, 1],
      cornerRadius: 0,
      borderWidth: 1,
      borderAlign: 'center',
      snap: false,
      depth: 0,
      opacity: 1,
      pattern: null,
    };
    expect(emitter.rect(rectangles, IDENTITY_TRANSFORM)).toBe(true);
    expect(emitter.parts).toHaveLength(2);
    expect(emitter.parts[0]).toContain('d="M21.5 95.5H28.5V100.5H21.5Z');
    expect(emitter.parts[1]).toContain('fill="rgb(255,0,0)"');

    const snapped = sink();
    expect(snapped.rect({ ...rectangles, snap: true }, IDENTITY_TRANSFORM)).toBe(true);
    expect(snapped.parts).toHaveLength(3);
  });

  it('snaps rectangle edges in viewport coordinates before flipping the vertical axis', () => {
    const emitter = new SvgEmitter(10.25, 100.25, 1, new SvgFonts('https://chart.example/'));
    const rectangle: RectData = {
      x0: [0.5],
      x1: [12.5],
      y0: [75.5],
      y1: [87.5],
      fill: color,
      borderColor: [0, 0, 0, 0],
      borderWidth: 0,
      borderAlign: 'inside',
      cornerRadius: 0,
      depth: 0,
      opacity: 1,
      pattern: null,
      snap: true,
    };

    expect(emitter.rect(rectangle, IDENTITY_TRANSFORM)).toBe(true);
    expect(emitter.parts).toEqual([
      '<rect x="11.25" y="12.25" width="12" height="12" rx="0" fill="rgb(255,0,0)"/>',
    ]);
  });

  it('keeps reversed gradient endpoints and ordered hard stops with opacity', () => {
    const emitter = sink();
    const fill: FillData = {
      x: [0, 4, 4, 0],
      y: [0, 0, 2, 2],
      color,
      opacity: 0.5,
      paint: {
        kind: 'gradient',
        direction: 'vertical',
        start: 2,
        stop: 1,
        colorscale: [
          [0.5, [0, 0, 1, 0.6]],
          [0, color],
          [0.5, [0, 1, 0, 0]],
          [1, color],
        ],
      },
    };
    expect(emitter.fill(fill, IDENTITY_TRANSFORM, triangulateFills(fill))).toBe(true);
    const [definition, path] = emitter.parts;
    expect(definition).toContain('gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="98" y2="99"');
    expect(definition).toContain(
      '<stop offset="0.5" stop-color="rgb(0,0,255)" stop-opacity="0.3"/>' +
        '<stop offset="0.5" stop-color="rgb(0,255,0)" stop-opacity="0"/>',
    );
    expect(path).toContain('fill="url(#hc-gradient-0)"');
  });

  it('shares one radial gradient across a batch and skips degenerate rings in its bounds', () => {
    const emitter = sink();
    const fill: FillData = {
      x: [0, 4, 4, 0, 8, 12, 12, 8, 900],
      y: [0, 0, 2, 2, 1, 1, 3, 3, -900],
      rings: [0, 4, 8],
      color,
      paint: {
        kind: 'gradient',
        direction: 'radial',
        colorscale: [
          [0, color],
          [1, [0, 0, 1, 1]],
        ],
      },
    };
    expect(emitter.fill(fill, { ...IDENTITY_TRANSFORM, scaleX: -2 }, triangulateFills(fill))).toBe(
      true,
    );
    const [definition, ...paths] = emitter.parts;
    expect(definition).toContain('gradientTransform="matrix(-24 0 0 3 10 97)"');
    expect(paths).toHaveLength(2);
    expect(paths.every((path) => path.includes('fill="url(#hc-gradient-0)"'))).toBe(true);
  });

  it('uses the first gradient color for a zero span and the normal fill for an empty scale', () => {
    const polygon = { x: [0, 4, 4, 0], y: [0, 0, 2, 2], color, opacity: 0.5 };
    const flat = sink();
    expect(
      flat.fill(
        {
          ...polygon,
          paint: {
            kind: 'gradient',
            direction: 'horizontal',
            start: 1,
            stop: 1,
            colorscale: [
              [0, [0, 1, 0, 0.5]],
              [1, color],
            ],
          },
        },
        IDENTITY_TRANSFORM,
        triangulateFills(polygon),
      ),
    ).toBe(true);
    expect(flat.parts).toHaveLength(1);
    expect(flat.parts[0]).toContain('fill="rgb(0,255,0)" fill-opacity="0.25"');

    const empty = sink();
    expect(
      empty.fill(
        {
          ...polygon,
          paint: { kind: 'gradient', direction: 'horizontal', colorscale: [] },
        },
        IDENTITY_TRANSFORM,
      ),
    ).toBe(true);
    expect(empty.parts).toHaveLength(1);
    expect(empty.parts[0]).toContain('fill="rgb(255,0,0)" fill-opacity="0.5"');
  });

  it('draws the inner fill and border band of a full donut with closed circles', () => {
    const emitter = sink();
    const arc: ArcData = {
      x: [0],
      y: [0],
      startAngle: 0,
      endAngle: 2 * Math.PI,
      innerRadius: 2,
      outerRadius: 5,
      cornerRadius: 0,
      padAngle: 0,
      padRadius: 0,
      borderWidth: 1,
      borderColor: color,
      fill: color,
      opacity: 1,
      pattern: null,
    };
    expect(emitter.arc(arc, IDENTITY_TRANSFORM)).toBe(true);
    expect(emitter.parts[0]).toContain(
      'M5 100A5 5 0 0 0 15 100A5 5 0 0 0 5 100ZM8 100A2 2 0 0 1 12 100A2 2 0 0 1 8 100Z',
    );
    expect(emitter.parts).toHaveLength(2);
    expect(emitter.parts[0]).toContain('fill-rule="evenodd"');
    const inset =
      'M6 100A4 4 0 0 0 14 100A4 4 0 0 0 6 100ZM7 100A3 3 0 0 1 13 100A3 3 0 0 1 7 100Z';
    expect(emitter.parts[0]).toContain(inset);
    expect(emitter.parts[1]).toContain(`d="${inset}"`);
  });
});

describe('SVG text serialization', () => {
  it('escapes markup and preserves non-ASCII text through base64', () => {
    const input = 'Café 🧪 <tag> & "quote" \u0001';
    const encoded = encodeBase64(new TextEncoder().encode(xml(input)));
    const decoded = new TextDecoder().decode(
      Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)),
    );
    expect(decoded).toBe('Café 🧪 &lt;tag&gt; &amp; &quot;quote&quot; \ufffd');
  });

  it('deduplicates fonts, embeds readable files, and falls back to absolute references', async () => {
    const fonts = new SvgFonts('https://chart.example/dashboard/');
    expect(fonts.use('file:///private/font.otf')).toBe('sans-serif');
    expect(fonts.use('./bold.otf')).toBe('hc-export-font-0');
    expect(fonts.use('./bold.otf')).toBe('hc-export-font-0');
    expect(fonts.use('/italic.otf')).toBe('hc-export-font-1');
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.endsWith('italic.otf')) return Promise.reject(new Error('not readable'));
        return Promise.resolve(new Response('OTTO'));
      }),
    );
    const css = svgFontStyles(await fonts.resolve());
    expect(css.match(/@font-face/g)).toHaveLength(2);
    expect(css).toContain('data:font/otf;base64,T1RUTw==');
    expect(css).toContain('https://chart.example/italic.otf');
  });

  it('embeds the renderer’s same-origin blob fonts without serializing stale blob references', async () => {
    const fonts = new SvgFonts('https://chart.example/dashboard/');
    expect(fonts.use('blob:https://another.example/unreadable')).toBe('sans-serif');
    expect(fonts.use('blob:https://chart.example/regular')).toBe('hc-export-font-0');
    expect(fonts.use('blob:https://chart.example/failed')).toBe('hc-export-font-1');
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        Promise.resolve(
          url.endsWith('/regular') ? new Response('OTTO') : new Response('', { status: 404 }),
        ),
      ),
    );
    const css = svgFontStyles(await fonts.resolve());
    expect(css).toContain('data:font/otf;base64,T1RUTw==');
    expect(css).not.toContain('blob:');
  });
});
