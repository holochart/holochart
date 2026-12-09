import { VERSIONED_VIEWER_ASSETS } from '../../../../scripts/viewer-asset-path.mjs';

/**
 * Cloudflare Pages reads these rules at the root of the staged upload. Paths retain the docs
 * base after proxying. Only content-addressed assets may be cached as immutable.
 */
export function cloudflareHeaders(base: string, { preview = false } = {}): string {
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
    ...(preview ? ['/*', '  X-Robots-Tag: noindex'] : []),
    '',
  ].join('\n');
}
