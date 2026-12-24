import { describe, expect, it } from 'vitest';
import { createSharePayload, decodeSharePayload } from '../../packages/core/src/serialize/share.ts';
import {
  prepareSharedFigure,
  sharedFrameDocument,
  supportsSharedElement,
  usesSharedGeo,
} from '../../apps/docs/.vitepress/theme/viewer.ts';

const options = { holochart: '0.1.0-alpha.0' };

describe('the private-view renderer boundary', () => {
  it('keeps data and the saved view but takes viewport and runtime config from the viewer', () => {
    const x = Float32Array.of(1, 2, 3);
    const figure = prepareSharedFigure(
      createSharePayload(
        {
          data: [{ x, y: [1, 5, 3] }],
          layout: { width: 200000, height: 90, xaxis: { range: [1, 2] }, template: 'plotly_white' },
          config: { responsive: false, topojsonURL: 'https://outside.invalid/' },
        },
        options,
      ),
    );
    expect(figure.data).toEqual([{ x, y: [1, 5, 3] }]);
    expect(figure.layout).toMatchObject({
      width: undefined,
      height: undefined,
      autosize: true,
      xaxis: { range: [1, 2] },
      template: 'plotly_white',
    });
    expect(figure.config).toEqual({
      responsive: true,
      scrollZoom: true,
      displayModeBar: 'hover',
      untrusted: true,
      allowedOrigins: [],
      pixelRatio: 1,
    });
  });

  it('rejects unsupported properties and bounds counts and binary shapes before rendering', () => {
    const input = decodeSharePayload(
      '{"v":1,"holochart":"0.1.0","figure":{"data":[{"y":[1]}],"layout":{"__proto__":{}}}}',
    );
    expect(() => prepareSharedFigure(input)).toThrow('unsupported property');
    expect(() =>
      prepareSharedFigure(
        createSharePayload({ data: Array.from({ length: 97 }, () => ({ y: [1] })) }, options),
      ),
    ).toThrow('too many traces');
    expect(() =>
      prepareSharedFigure(
        createSharePayload(
          { data: [{ x: { dtype: 'f8', bdata: '', shape: '1000,1000,0' } }] },
          options,
        ),
      ),
    ).toThrow('too many values in one dimension');
  });

  it('accepts embedded raster images but not external images or embedded SVG', () => {
    const payload = (source: string) =>
      createSharePayload({ data: [{ y: [1, 2] }], layout: { images: [{ source }] } }, options);
    expect(prepareSharedFigure(payload('data:image/png;base64,AAAA')).layout?.['images']).toEqual([
      { source: 'data:image/png;base64,AAAA' },
    ]);
    expect(() => prepareSharedFigure(payload('/outside-viewer/assets.png'))).toThrow(
      'embedded PNG',
    );
    expect(() => prepareSharedFigure(payload('data:image/svg+xml;base64,AAAA'))).toThrow(
      'embedded PNG',
    );
  });

  it('creates a static frame restricted to its own assets and works under a custom base', () => {
    const html = sharedFrameDocument(new URL('https://example.test/docs/v4/viewer-assets/'));
    expect(html).toContain("default-src 'none'");
    expect(html).toContain('script-src https://example.test/docs/v4/viewer-assets/');
    expect(html).toContain('img-src data: blob:');
    expect(html.match(/<script /g)).toHaveLength(2);
    const versioned = 'https://example.test/docs/v4/viewer-assets/v/' + 'a'.repeat(64) + '/';
    const versionedHtml = sharedFrameDocument(new URL(versioned));
    expect(versionedHtml).toContain('script-src ' + versioned);
    expect(versionedHtml).toContain('src="' + versioned + 'frame.js"');
    expect(() => sharedFrameDocument(new URL(versioned.replace(/a{64}/, 'anything')))).toThrow(
      'Invalid viewer assets path',
    );
    expect(sharedFrameDocument(new URL('https://example.test/viewer-assets/'), true)).toContain(
      'holochart-3d.iife',
    );
    expect(
      sharedFrameDocument(new URL('https://example.test/viewer-assets/'), false, true),
    ).toContain('holochart-geo.iife');
    expect(() =>
      sharedFrameDocument(new URL('https://example.test/viewer-assets/?path=other')),
    ).toThrow('Invalid viewer assets path');
  });

  it('also selects the map add-on when only a saved animation frame uses it', () => {
    expect(usesSharedGeo({ data: [{ type: 'scatter' }] })).toBe(false);
    expect(usesSharedGeo({ frames: [{ data: [{ type: 'choropleth' }] }] })).toBe(true);
  });

  it('checks unsupported traces across all the web component’s saved frames', () => {
    const hasBuiltin = (type: string) => type === 'scatter';
    const payload = (type: 'choropleth' | 'chord') =>
      createSharePayload({ data: [{ y: [1, 2] }], frames: [{ data: [{ type }] }] }, options);
    expect(supportsSharedElement(payload('choropleth').figure, hasBuiltin)).toBe(true);
    expect(supportsSharedElement(payload('chord').figure, hasBuiltin)).toBe(false);
  });
});
