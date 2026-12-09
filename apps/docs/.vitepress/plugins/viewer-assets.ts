import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { SHARING_VIEWER_SCRIPTS } from '../../../../scripts/docs-pages-assets.mjs';
import { VIEWER_ASSETS, VERSIONED_VIEWER_ASSETS } from '../../../../scripts/viewer-asset-path.mjs';

const REQUIRED = [
  ...SHARING_VIEWER_SCRIPTS,
  'holochart-3d.iife.min.js',
  'holochart-geo.iife.min.js',
  'holochart-stats.iife.min.js',
  'holochart-sci.iife.min.js',
  'holochart-hier.iife.min.js',
  'holochart-finance.iife.min.js',
  'holochart-geo-base-50m.json',
  'holochart-geo-extras-50m.json',
];
const PREFIX = VIEWER_ASSETS + '/';
// Keep the old unversioned bridge while the independently deployed sharing service migrates.
const LEGACY_EMBED = fileURLToPath(
  new URL('../../../../deploy/sharing/embed-client.js', import.meta.url),
);

function contentType(file: string): string | undefined {
  if (/^(?:holochart[\w.-]*|frame|embed)\.js$/.test(file)) return 'text/javascript; charset=utf-8';
  if (/^holochart-geo-(?:base|extras)-50m\.json$/.test(file)) return 'application/json';
  if (/^fonts\/[\w.-]+\.otf$/.test(file)) return 'font/otf';
  if (/^fonts\/(?:GUST-FONT-LICENSE|MANIFEST-holochart-latin)\.txt$/.test(file))
    return 'text/plain; charset=utf-8';
  return undefined;
}

export async function viewerAssetSnapshot(dist: string, publicDir: string) {
  const paths = [
    'frame.js',
    ...(await readdir(dist)).filter(
      (file) => file !== 'holochart-all.iife.min.js' && file !== 'frame.js' && file !== 'embed.js',
    ),
    ...(await readdir(join(dist, 'fonts'))).map((file) => 'fonts/' + file),
  ]
    .filter((file) => contentType(file))
    .sort();
  for (const required of REQUIRED)
    if (!paths.includes(required))
      throw new Error(`Missing ${required} for shared charts. Run pnpm build:packages first.`);
  const files = await Promise.all(
    paths.map(async (file) => {
      const source = file === 'frame.js' ? join(publicDir, PREFIX, file) : join(dist, file);
      return [file, await readFile(source)] as const;
    }),
  );
  const hash = createHash('sha256');
  for (const [file, bytes] of files)
    hash.update(file + '\n').update(createHash('sha256').update(bytes).digest());
  const version = hash.digest('hex');
  return { version, directory: VERSIONED_VIEWER_ASSETS + '/' + version + '/', files };
}

/** Keep the opaque renderer and its relative scripts, fonts and data on a single build version. */
export function viewerAssets(dist: string, publicDir: string, base: string) {
  let snapshot: ReturnType<typeof viewerAssetSnapshot> | undefined;
  const build = () => (snapshot ??= viewerAssetSnapshot(dist, publicDir));
  const serve = (req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    const url = (req.url ?? '').split('?')[0] ?? '';
    const prefix = base + PREFIX;
    if (!url.startsWith(prefix)) return next();
    const file = url.slice(prefix.length);
    const mime = contentType(file);
    if (!mime || (req.method !== 'GET' && req.method !== 'HEAD')) {
      res.statusCode = 404;
      res.end();
      return;
    }
    const source =
      file === 'embed.js'
        ? LEGACY_EMBED
        : file === 'frame.js'
          ? join(publicDir, PREFIX, file)
          : join(dist, file);
    void stat(source)
      .then((info) => {
        if (!info.isFile()) throw new Error('missing viewer asset');
        res.setHeader('Content-Type', mime);
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        if (req.method === 'HEAD') res.end();
        else
          createReadStream(source)
            .on('error', () => res.destroy())
            .pipe(res);
      })
      .catch(() => {
        res.statusCode = 404;
        res.end('Viewer runtime is not built. Run pnpm build:packages.');
      });
  };

  return {
    plugin: {
      name: 'holochart-viewer-assets',
      async config(_config: unknown, { command }: { command: 'build' | 'serve' }) {
        const directory = command === 'build' ? (await build()).directory : PREFIX;
        return { define: { __HOLOCHART_VIEWER_ASSET_DIR__: JSON.stringify('/' + directory) } };
      },
      configureServer(server: { middlewares: { use(handler: typeof serve): void } }) {
        server.middlewares.use(serve);
      },
      configurePreviewServer(server: { middlewares: { use(handler: typeof serve): void } }) {
        server.middlewares.use((req, res, next) => {
          const url = (req.url ?? '').split('?')[0] ?? '';
          if (url.startsWith(base + PREFIX)) {
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.setHeader('X-Content-Type-Options', 'nosniff');
          }
          next();
        });
      },
    },
    async stage(outDir: string) {
      const { directory, version, files } = await build();
      await Promise.all(
        files.map(async ([file, bytes]) => {
          const target = join(outDir, directory, file);
          await mkdir(dirname(target), { recursive: true });
          await writeFile(target, bytes);
        }),
      );
      await writeFile(join(outDir, PREFIX, 'embed.js'), await readFile(LEGACY_EMBED));
      // This pointer is for deployment smoke tests, not part of the browser's launch sequence.
      await writeFile(join(outDir, PREFIX, 'version.json'), JSON.stringify({ version }) + '\n');
    },
  };
}
