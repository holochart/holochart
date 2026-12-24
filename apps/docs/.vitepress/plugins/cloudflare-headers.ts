import { VERSIONED_VIEWER_ASSETS } from '../../../../scripts/viewer-asset-path.ts';

/**
 * Cloudflare Pages `_headers` for the deployed site. The deploy step places the build output under
 * a `holochart/` folder, so this file must be moved to the root of the uploaded directory (see
 * README). Rules are prefixed with `base` so they match the proxied, path-preserving URLs. Only
 * content-addressed assets are immutable; everything else (HTML, plot-schema.json) revalidates.
 */
export function cloudflareHeaders(base: string): string {
  return [
    `${base}*`,
    '  Cache-Control: public, max-age=0, must-revalidate',
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    `${base}assets/*`,
    '  ! Cache-Control',
    '  Cache-Control: public, max-age=31536000, immutable',
    `${base}viewer-assets/*`,
    '  Access-Control-Allow-Origin: *',
    `${base}${VERSIONED_VIEWER_ASSETS}/*`,
    '  ! Cache-Control',
    '  Cache-Control: public, max-age=31536000, immutable',
    '',
  ].join('\n');
}
