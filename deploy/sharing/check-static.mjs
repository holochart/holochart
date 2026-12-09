/** Smoke check for a Pages-only rollout. It never sends a figure or a token. */
import assert from 'node:assert/strict';
import { argv, env } from 'node:process';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { SHARING_PAGES, SHARING_VIEWER_SCRIPTS } from '../../scripts/docs-pages-assets.mjs';
import { VERSIONED_VIEWER_ASSETS, VIEWER_ASSET_VERSION } from '../../scripts/viewer-asset-path.mjs';
import { originArgument } from './edge-origin.ts';

const javascript = /^(?:application|text)\/(?:java|ecma)script(?:;|$)/i;

export async function checkStaticSharing(base, { preview = false, fetchImpl = fetch } = {}) {
  const root = new URL(base);
  assert.equal(root.href, `${root.origin}/holochart/`, 'Use the site’s /holochart/ URL');
  originArgument(root.origin); // HTTPS, except when rehearsing the Pages artifact on loopback.
  const request = (path, method = 'GET') =>
    fetchImpl(new URL(path, root), {
      method,
      redirect: 'manual',
      signal: AbortSignal.timeout(15_000),
    });

  for (const path of SHARING_PAGES) {
    const response = await request(path);
    assert.equal(response.status, 200, `${path} must return 200`);
    assert.match(response.headers.get('content-type') ?? '', /^text\/html(?:;|$)/i, path);
    if (preview) {
      assert.match(
        response.headers.get('x-robots-tag') ?? '',
        /\bnoindex\b/i,
        `${path} is missing noindex`,
      );
    }
    const html = await response.text();
    if (path === 'v/') {
      assert.match(html, /<meta property="og:title" content="Shared Holochart"\s*\/?>/);
    } else {
      assert.match(html, /<title>[^<]*playground[^<]*<\/title>/i);
    }
  }

  const pointer = await request('viewer-assets/version.json');
  assert.equal(pointer.status, 200, 'Missing viewer version');
  assert.doesNotMatch(
    pointer.headers.get('cache-control') ?? '',
    /\bimmutable\b/,
    'version pointer',
  );
  const { version } = await pointer.json();
  assert.match(version ?? '', VIEWER_ASSET_VERSION, 'Invalid viewer version');
  for (const file of SHARING_VIEWER_SCRIPTS) {
    const response = await request(`${VERSIONED_VIEWER_ASSETS}/${version}/${file}`, 'HEAD');
    assert.equal(response.status, 200, `${file} must return 200`);
    assert.match(response.headers.get('content-type') ?? '', javascript, file);
    assert.equal(response.headers.get('access-control-allow-origin'), '*', `CORS on ${file}`);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff', `nosniff on ${file}`);
    assert.match(response.headers.get('cache-control') ?? '', /\bimmutable\b/, `cache on ${file}`);
  }

  // No content type and no body: even an enabled Node service cannot create a record.
  const reject = await request('api/shares', 'POST');
  await reject.body?.cancel();
  assert.ok([404, 405].includes(reject.status), `Static upload route returned ${reject.status}`);
}

if (argv[1] && import.meta.url === pathToFileURL(argv[1]).href) {
  const { values } = parseArgs({
    args: argv.slice(2),
    options: { base: { type: 'string' }, preview: { type: 'boolean' } },
  });
  const base = values.base ?? env.SHARE_CHECK_BASE;
  assert.ok(base, 'Pass --base https://your-site/holochart/ or set SHARE_CHECK_BASE');
  await checkStaticSharing(base, { preview: values.preview });
  console.log(
    `${new URL(base).origin}: viewer metadata, playground, assets and upload refusal passed`,
  );
}
