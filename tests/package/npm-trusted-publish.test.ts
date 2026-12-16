import { afterEach, expect, it, vi } from 'vitest';
import { checkTrustedPublishNames } from '../../.github/scripts/npm-trusted-publish.ts';

afterEach(() => vi.unstubAllGlobals());

it('accepts existing names without requesting the same package twice', async () => {
  const request = vi.fn(async () => new Response(null, { status: 200 }));
  vi.stubGlobal('fetch', request);
  await expect(
    checkTrustedPublishNames(['@mk7s/holochart', '@mk7s/holochart']),
  ).resolves.toBeUndefined();
  expect(request).toHaveBeenCalledExactlyOnceWith(
    'https://registry.npmjs.org/%40mk7s%2Fholochart',
    expect.objectContaining({ redirect: 'error' }),
  );
});

it('reports every first-publish name before starting an OIDC release', async () => {
  vi.stubGlobal('fetch', async (url: string) => {
    return new Response(null, { status: url.endsWith('holochart') ? 200 : 404 });
  });
  await expect(
    checkTrustedPublishNames(['@mk7s/holochart', '@mk7s/holochart-export', '@mk7s/holochart-mcp']),
  ).rejects.toThrow(
    /Bootstrap these before enabling OIDC: @mk7s\/holochart-export, @mk7s\/holochart-mcp/,
  );
});

it('distinguishes a registry failure from a missing name', async () => {
  vi.stubGlobal('fetch', async () => new Response(null, { status: 503 }));
  await expect(checkTrustedPublishNames(['@mk7s/holochart'])).rejects.toThrow(
    'Could not check @mk7s/holochart on npm (HTTP 503).',
  );
});
