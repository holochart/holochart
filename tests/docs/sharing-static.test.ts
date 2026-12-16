import { describe, expect, it } from 'vitest';
import { checkStaticSharing } from '../../deploy/sharing/check-static.mjs';

const base = 'https://charts.example/holochart/';
const viewer = '<meta property="og:title" content="Shared Holochart">';
const playground = '<title>Playground | Holochart</title>';
const html = { 'content-type': 'text/html', 'x-robots-tag': 'noindex' };
const asset = {
  'content-type': 'application/javascript',
  'access-control-allow-origin': '*',
  'x-content-type-options': 'nosniff',
};

function fixture(change?: (path: string) => Response | undefined) {
  const calls: { path: string; method?: string; body?: BodyInit | null }[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const path = url.pathname.replace('/holochart/', '');
    calls.push({ path, method: init?.method, body: init?.body });
    const response = change?.(path);
    if (response) return response;
    if (path === 'v/' || path === 'playground/') {
      return new Response(path === 'v/' ? viewer : playground, { headers: html });
    }
    if (path.startsWith('viewer-assets/')) return new Response(null, { headers: asset });
    return new Response(null, { status: 405 });
  };
  return { calls, fetchImpl };
}

describe('static sharing smoke check', () => {
  it('checks both pages, verifies assets without downloading them and cannot submit a chart', async () => {
    const { calls, fetchImpl } = fixture();
    await checkStaticSharing(base, { preview: true, fetchImpl });
    expect(calls).toEqual([
      { path: 'v/', method: 'GET', body: undefined },
      { path: 'playground/', method: 'GET', body: undefined },
      { path: 'viewer-assets/frame.js', method: 'HEAD', body: undefined },
      { path: 'viewer-assets/plotly-frame.js', method: 'HEAD', body: undefined },
      { path: 'viewer-assets/plotly-strict.min.js', method: 'HEAD', body: undefined },
      { path: 'viewer-assets/holochart.iife.min.js', method: 'HEAD', body: undefined },
      { path: 'viewer-assets/holochart-a11y.iife.min.js', method: 'HEAD', body: undefined },
      { path: 'viewer-assets/holochart-keyboard.iife.min.js', method: 'HEAD', body: undefined },
      { path: 'viewer-assets/holochart-table.iife.min.js', method: 'HEAD', body: undefined },
      { path: 'viewer-assets/holochart-sankey.iife.min.js', method: 'HEAD', body: undefined },
      { path: 'viewer-assets/holochart-presentation.iife.min.js', method: 'HEAD', body: undefined },
      { path: 'viewer-assets/holochart-raster.iife.min.js', method: 'HEAD', body: undefined },
      { path: 'viewer-assets/holochart-selection.iife.min.js', method: 'HEAD', body: undefined },
      { path: 'viewer-assets/holochart-colorbar.iife.min.js', method: 'HEAD', body: undefined },
      { path: 'viewer-assets/holochart-legend.iife.min.js', method: 'HEAD', body: undefined },
      { path: 'viewer-assets/holochart-objects.iife.min.js', method: 'HEAD', body: undefined },
      { path: 'viewer-assets/holochart-svg-export.js', method: 'HEAD', body: undefined },
      { path: 'viewer-assets/holochart-pptx-export.js', method: 'HEAD', body: undefined },
      { path: 'api/shares', method: 'POST', body: undefined },
    ]);
  });

  it('fails when the preview can be indexed', async () => {
    const { fetchImpl } = fixture((path) =>
      path === 'v/'
        ? new Response(viewer, { headers: { 'content-type': 'text/html' } })
        : undefined,
    );
    await expect(checkStaticSharing(base, { preview: true, fetchImpl })).rejects.toThrow(/noindex/);
  });

  it('fails when the opaque renderer cannot load its scripts', async () => {
    const { fetchImpl } = fixture((path) =>
      path === 'viewer-assets/frame.js'
        ? new Response(null, { headers: { ...asset, 'access-control-allow-origin': 'null' } })
        : undefined,
    );
    await expect(checkStaticSharing(base, { fetchImpl })).rejects.toThrow(/CORS on frame\.js/);
  });

  it('fails if a route looks like a running publication service', async () => {
    const { fetchImpl } = fixture((path) =>
      path === 'api/shares' ? new Response(null, { status: 415 }) : undefined,
    );
    await expect(checkStaticSharing(base, { fetchImpl })).rejects.toThrow(
      /upload route returned 415/,
    );
  });

  it('fails if a deployment omits the on-demand PowerPoint exporter', async () => {
    const { fetchImpl } = fixture((path) =>
      path === 'viewer-assets/holochart-pptx-export.js'
        ? new Response(null, { status: 404 })
        : undefined,
    );
    await expect(checkStaticSharing(base, { fetchImpl })).rejects.toThrow(
      /holochart-pptx-export\.js must return 200/,
    );
  });
});
