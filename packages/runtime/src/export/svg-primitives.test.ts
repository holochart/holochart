import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  IDENTITY_TRANSFORM,
  type ArcData,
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

  it('supports packed line styles that are uniform within each path, not vertex gradients', () => {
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
    expect(sink().line({ ...line, starts: [] }, IDENTITY_TRANSFORM, [])).toBe(false);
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

  it('draws both sides of a full donut with two arcs per circle', () => {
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
    expect(emitter.parts[0]).toContain('clip-rule="evenodd"');
  });
});

describe('SVG text serialization', () => {
  it('requests subpixel text rendering while keeping the real vector text and baseline', () => {
    const emitter = sink();
    expect(
      emitter.text([
        {
          text: 'Revenue',
          color,
          font: 'https://chart.example/font.otf',
          fontSize: 14,
          lineHeight: 1,
          maxWidth: Infinity,
          anchorX: 'left',
          textAlign: 'left',
          outline: null,
          decoration: null,
          rotation: 0,
          x: 2.25,
          y: 3.5,
          baseline: 4.25,
          blockWidth: 15,
          blockHeight: 14,
        },
      ]),
    ).toBe(true);
    expect(emitter.parts[0]).toContain('translate(12.25 96.5)');
    expect(emitter.parts[0]).toContain('text-rendering="geometricPrecision"');
    expect(emitter.parts[0]).toContain('<tspan x="0" y="-4.25">Revenue</tspan>');
  });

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
