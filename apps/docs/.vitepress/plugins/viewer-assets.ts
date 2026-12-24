import { createReadStream } from 'node:fs';
import { copyFile, mkdir, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { PLOTLY_STRICT, plotlyScript } from '../../../../tools/mock-runner/reference.ts';

const REQUIRED = [
  'holochart.iife.min.js',
  'holochart-3d.iife.min.js',
  'holochart-geo.iife.min.js',
  'holochart-stats.iife.min.js',
  'holochart-sci.iife.min.js',
  'holochart-hier.iife.min.js',
  'holochart-finance.iife.min.js',
  'holochart-geo-base-50m.json',
  'holochart-geo-extras-50m.json',
  'holochart-a11y.iife.min.js',
  'holochart-colorbar.iife.min.js',
  'holochart-legend.iife.min.js',
  'holochart-keyboard.iife.min.js',
  'holochart-sankey.iife.min.js',
  'holochart-presentation.iife.min.js',
  'holochart-svg-export.js',
  'holochart-pptx-export.js',
];
const PREFIX = 'viewer-assets/';
const PLOTLY_SCRIPT = PLOTLY_STRICT.file;
const PUBLIC_SCRIPTS = ['frame.js', 'embed.js', 'plotly-frame.js'];

function contentType(file: string): string | undefined {
  if (
    /^holochart[\w.-]*\.js$/.test(file) ||
    PUBLIC_SCRIPTS.includes(file) ||
    file === PLOTLY_SCRIPT
  )
    return 'text/javascript; charset=utf-8';
  if (/^holochart-geo-(?:base|extras)-50m\.json$/.test(file)) return 'application/json';
  if (/^fonts\/[\w.-]+\.otf$/.test(file)) return 'font/otf';
  if (/^fonts\/(?:GUST-FONT-LICENSE|MANIFEST-holochart-latin)\.txt$/.test(file))
    return 'text/plain; charset=utf-8';
  return undefined;
}

/** The opaque renderer's only network namespace: scripts and fonts from the matching build. */
export function viewerAssets(dist: string, publicDir: string, base: string) {
  const serve = (req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    const url = (req.url ?? '').split('?')[0] ?? '';
    const prefix = `${base}${PREFIX}`;
    if (!url.startsWith(prefix)) return next();
    const file = url.slice(prefix.length);
    const mime = contentType(file);
    if (!mime || (req.method !== 'GET' && req.method !== 'HEAD')) {
      res.statusCode = 404;
      res.end();
      return;
    }
    void Promise.resolve()
      .then(() =>
        file === PLOTLY_SCRIPT
          ? plotlyScript(PLOTLY_STRICT)
          : PUBLIC_SCRIPTS.includes(file)
            ? join(publicDir, PREFIX, file)
            : join(dist, file),
      )
      .then(async (source) => [source, await stat(source)] as const)
      .then(([source, info]) => {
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
      configureServer(server: { middlewares: { use(handler: typeof serve): void } }) {
        server.middlewares.use(serve);
      },
      configurePreviewServer(server: { middlewares: { use(handler: typeof serve): void } }) {
        // Set CORS on the built assets served by Vite's preview, too.
        server.middlewares.use((req, res, next) => {
          const prefix = `${base}${PREFIX}`;
          const url = (req.url ?? '').split('?')[0] ?? '';
          if (url.startsWith(prefix) && contentType(url.slice(prefix.length)))
            res.setHeader('Access-Control-Allow-Origin', '*');
          next();
        });
      },
    },
    async stage(outDir: string) {
      for (const file of REQUIRED)
        await stat(join(dist, file)).catch(() => {
          throw new Error(
            `Missing ${file} for shared charts. Run pnpm build:packages before building the docs.`,
          );
        });
      const assets = join(outDir, PREFIX);
      await mkdir(join(assets, 'fonts'), { recursive: true });
      const files = [
        ...(await readdir(dist)),
        ...(await readdir(join(dist, 'fonts'))).map((file) => `fonts/${file}`),
      ].filter((file) => file !== 'holochart-all.iife.min.js' && contentType(file));
      await Promise.all(files.map((file) => copyFile(join(dist, file), join(assets, file))));
      await copyFile(plotlyScript(PLOTLY_STRICT), join(assets, PLOTLY_SCRIPT));
    },
  };
}
