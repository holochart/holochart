import { describe, expect, it } from 'vitest';
import { base64ToBytes, bytesToBase64 } from './typed-array.ts';
import {
  createShareLink,
  createSharePayload,
  decodeShareFragment,
  decodeSharePayload,
  encodeShareFragment,
  shareFigure,
} from './share.ts';

const options = { holochart: '0.1.0-alpha.0' };
const fixture = {
  v: 1,
  ...options,
  figure: { data: [{ y: [2, 3] }] },
  view: { frame: 'march' },
  theme: { mode: 'fixed', template: 'plotly_white' },
};

describe('fragment links', () => {
  it('puts all chart bytes in the fragment and keeps a 10k-point zoomed line under the browser budget', async () => {
    const x = Float32Array.from({ length: 10_000 }, (_, i) => i);
    const y = x.map((i) => Math.round((10 + Math.sin(i / 30)) * 100));
    const payload = createSharePayload(
      {
        data: [{ type: 'scatter', mode: 'lines', x, y }],
        layout: { xaxis: { range: [2_000, 2_800] }, title: { text: 'Private chart title' } },
      },
      options,
    );
    const viewer = 'https://mk7s.dev/holochart/v/';
    const result = await createShareLink(payload, viewer);
    expect(result.kind).toBe('link');
    if (result.kind !== 'link') throw new Error('expected a link');
    const url = new URL(result.url);
    expect(url.href.slice(0, url.href.indexOf('#'))).toBe(viewer);
    expect(result.bytes).toBe(url.href.length);
    expect(shareFigure(await decodeShareFragment(url.hash))).toMatchObject({
      data: [{ x, y }],
      layout: { xaxis: { range: [2_000, 2_800] } },
    });
    expect(await createShareLink(payload, viewer, result.bytes - 1)).toEqual({
      kind: 'too-large',
      bytes: result.bytes,
      limit: result.bytes - 1,
    });
    await expect(createShareLink(payload, 'javascript:alert(1)')).rejects.toThrow(
      'expected an HTTP(S)',
    );
  });
});

describe('share payload v1', () => {
  it('decodes an independently produced v1 fixture after future codec changes', async () => {
    // Python stdlib: big-endian header length, JSON, <ff values, zlib then base64url.
    const wire =
      'hc1.eJwljsFOwzAQRP0paM5LlAIH5Av8RxShbbPGlhxsuZs2IfL_8hnI6XHePI3GGPO3I_MWE0-wO26wJ4JPMV08F4VF3526_plj9tz1ILjwvRRp7sTKsMOO9Ui6ZYGFewPh_Oh-lhgrYYMdXuh1rGMl3ILcm-8Kz82fuVw8KkG9NLBjTtMxFFaZQFCZc2RtKMekcfu6-6CCWgnnxTkp1-NFZvWww-MW9YQVI-EafgX2vY7VGPNhzNPnP6muTBY';
    const payload = await decodeShareFragment(wire);
    expect(payload.view?.frame).toBe('march');
    expect(shareFigure(payload)).toEqual({
      data: [{ x: Float32Array.of(0.5, 2.5), y: [2, 3] }],
      layout: { template: 'plotly_white' },
    });
  });

  it('reads the v1 JSON shape without adding or replaying figure state', () => {
    const payload = decodeSharePayload(JSON.stringify(fixture));
    expect(payload).toEqual(fixture);
    expect(shareFigure(payload)).toEqual({
      data: [{ y: [2, 3] }],
      layout: { template: 'plotly_white' },
    });
    expect(payload.figure?.layout).toBeUndefined();
  });

  it('carries a theme without a figure and uses normal serializer warnings for functions', async () => {
    const theme = createSharePayload(undefined, {
      ...options,
      theme: { mode: 'auto', template: { layout: { paper_bgcolor: '#ffffff' } } },
    });
    expect(await decodeShareFragment((await encodeShareFragment(theme)).fragment)).toEqual(theme);
    expect(shareFigure(theme)).toBeUndefined();
    const warnings: string[] = [];
    const payload = createSharePayload(
      { config: { renderHover: () => null } },
      {
        ...options,
        onWarning: (warning) => warnings.push(warning.path),
      },
    );
    expect(payload.figure).toEqual({ data: [], config: {} });
    expect(warnings).toEqual(['config.renderHover']);
  });

  it('deflates raw binary columns, preserving dtype, shape, offset and floating-point bits', async () => {
    const x = new Float64Array([17, -0, NaN, Infinity, 4]).subarray(1, 4);
    const matrix = [Int16Array.of(1, 2), Int16Array.of(3, 4)];
    const payload = createSharePayload({ data: [{ type: 'heatmap', x, z: matrix }] }, options);
    const { fragment, bytes } = await encodeShareFragment(payload);
    expect(fragment).toMatch(/^hc1\.[A-Za-z0-9_-]+$/);
    expect(bytes).toBe(fragment.length);
    const wire = new Blob([base64ToBytes(fragment.slice(4))])
      .stream()
      .pipeThrough(new DecompressionStream('deflate'));
    const buffer = await new Response(wire).arrayBuffer();
    const headerEnd = 4 + new DataView(buffer).getUint32(0);
    expect(new TextDecoder().decode(buffer.slice(4, headerEnd))).not.toContain('NaN');
    expect(buffer.byteLength - headerEnd).toBe(
      x.byteLength + matrix.length * matrix[0]!.byteLength,
    );
    const restored = shareFigure(await decodeShareFragment(`#${fragment}`))?.data?.[0];
    expect(restored).toEqual({ type: 'heatmap', x, z: matrix });
    expect(restored).not.toBe(payload.figure?.data);
  });

  it('rejects unknown versions, bad base64 and sizes, malformed buffers and deceptive zero shapes', async () => {
    expect(() => decodeSharePayload({ ...fixture, v: 99 })).toThrow('unsupported payload version');
    expect(() => decodeSharePayload({ ...fixture, view: { frame: 3 } })).toThrow('invalid view');
    await expect(decodeShareFragment('hc1.a+')).rejects.toThrow('invalid fragment encoding');
    await expect(decodeShareFragment(`hc1.${'a'.repeat(1024 * 1024)}`)).rejects.toThrow(
      'fragment is too large',
    );
    function makeWire(header: unknown, tailBytes = 0) {
      const json = new TextEncoder().encode(JSON.stringify(header));
      const body = new Uint8Array(4 + json.length + tailBytes);
      new DataView(body.buffer).setUint32(0, json.length);
      body.set(json, 4);
      return body;
    }
    async function fragment(body: Uint8Array<ArrayBuffer>) {
      const zip = new Blob([body]).stream().pipeThrough(new CompressionStream('deflate'));
      return (
        'hc1.' +
        bytesToBase64(new Uint8Array(await new Response(zip).arrayBuffer()))
          .replace(/\+/g, '-')
          .replace(/\//g, '_')
          .replace(/=+$/, '')
      );
    }
    const badPath = makeWire({ payload: fixture, buffers: [{ path: ['__proto__'], size: 0 }] });
    await expect(decodeShareFragment(await fragment(badPath))).rejects.toThrow('path not found');
    const trailing = makeWire({ payload: fixture, buffers: [] }, 1);
    await expect(decodeShareFragment(await fragment(trailing))).rejects.toThrow('trailing');
    const oversized = makeWire({ payload: fixture, buffers: [] }, 16 * 1024 * 1024);
    await expect(decodeShareFragment(await fragment(oversized))).rejects.toThrow('size limit');
    const badShape = createSharePayload(
      { data: [{ y: { dtype: 'f8', bdata: '', shape: '100000000,0' } }] },
      options,
    );
    expect(() => shareFigure(badShape)).toThrow('invalid share array shape');
  });
});
