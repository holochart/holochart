import { expect, it } from 'vitest';
import { cloudflareHeaders } from '../../apps/docs/.vitepress/plugins/cloudflare-headers.ts';

it('only gives immutable caching to content-addressed docs and renderer assets', () => {
  const base = '/holochart/';
  const production = cloudflareHeaders(base);
  const preview = cloudflareHeaders(base, { preview: true });
  expect(preview).toBe(production + '/*\n  X-Robots-Tag: noindex\n');
  expect(production).toContain(
    '/holochart/assets/*\n  ! Cache-Control\n  Cache-Control: public, max-age=31536000, immutable\n',
  );
  expect(production).toContain(
    '/holochart/*\n  Cache-Control: public, max-age=0, must-revalidate\n',
  );
  expect(production).toContain('/holochart/viewer-assets/*\n  Access-Control-Allow-Origin: *\n');
  expect(production).toContain(
    '/holochart/viewer-assets/v/*\n  ! Cache-Control\n  Cache-Control: public, max-age=31536000, immutable\n',
  );
  expect(production.match(/\bimmutable\b/g)).toHaveLength(2);
});
