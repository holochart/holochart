import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';

import {
  VERSIONED_VIEWER_ASSETS,
  VIEWER_ASSET_VERSION,
} from '../../../../scripts/viewer-asset-path.mjs';

const BASE = '/holochart/';
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.otf': 'font/otf',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};

/** Serve the production artifact with its docs base and clean URL routing. */
export async function startDocs(dir: string) {
  await stat(path.join(dir, 'index.html'));
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url ?? '/', 'http://127.0.0.1');
      if (!url.pathname.startsWith(BASE) || !['GET', 'HEAD'].includes(request.method ?? '')) {
        response.writeHead(404).end();
        return;
      }
      const relative = decodeURIComponent(url.pathname.slice(BASE.length));
      const resolved = path.resolve(dir, relative);
      if (resolved !== dir && !resolved.startsWith(dir + path.sep)) {
        response.writeHead(404).end();
        return;
      }
      const candidates = [resolved, resolved + '.html', path.join(resolved, 'index.html')];
      for (const file of candidates) {
        if (!(await stat(file).catch(() => undefined))?.isFile()) continue;
        const body = await readFile(file);
        const assetPath = path.relative(dir, file).split(path.sep).join('/');
        const viewerVersion = assetPath.startsWith(VERSIONED_VIEWER_ASSETS + '/')
          ? (assetPath.slice(VERSIONED_VIEWER_ASSETS.length + 1).split('/')[0] ?? '')
          : '';
        const viewerAsset = file.startsWith(path.join(dir, 'viewer-assets') + path.sep);
        response
          .writeHead(200, {
            'content-type': MIME[path.extname(file)] ?? 'application/octet-stream',
            'content-length': body.byteLength,
            // Match the production docs edge: the sandboxed viewer has an opaque origin.
            ...(viewerAsset && {
              'access-control-allow-origin': '*',
              'x-content-type-options': 'nosniff',
            }),
            'cache-control':
              assetPath.startsWith('assets/') || VIEWER_ASSET_VERSION.test(viewerVersion)
                ? 'public, max-age=31536000, immutable'
                : 'public, max-age=0, must-revalidate',
          })
          .end(request.method === 'HEAD' ? undefined : body);
        return;
      }
      response.writeHead(404).end();
    } catch {
      response.writeHead(400).end();
    }
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No docs server address.');
  return {
    base: `http://127.0.0.1:${address.port}${BASE}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
