import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';

const digest = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex').slice(0, 32);

/** VitePress serves the logo and generated icon CSS at stable URLs by default. */
export function siteChrome(publicDir: string, base: string) {
  const logo = readFileSync(join(publicDir, 'logo.svg'));
  const logoAsset = 'assets/logo.' + digest(logo) + '.svg';
  const serve = (req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    if (req.url?.split('?')[0] !== base + logoAsset) return next();
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.statusCode = 405;
      res.end();
      return;
    }
    res.setHeader('Content-Type', 'image/svg+xml');
    res.end(req.method === 'HEAD' ? undefined : logo);
  };
  return {
    logo: '/' + logoAsset,
    plugin: {
      name: 'holochart-site-chrome',
      configureServer(server: { middlewares: { use(handler: typeof serve): void } }) {
        server.middlewares.use(serve);
      },
    },
    async stage(outDir: string) {
      await mkdir(join(outDir, 'assets'), { recursive: true });
      await writeFile(join(outDir, logoAsset), logo);
      // VitePress only knows the contents of this sheet after rendering all pages.
      const css = await readFile(join(outDir, 'vp-icons.css'));
      const iconAsset = 'assets/vp-icons.' + digest(css) + '.css';
      await writeFile(join(outDir, iconAsset), css);
      const before = 'href="' + base + 'vp-icons.css" as="style"';
      const after = 'href="' + base + iconAsset + '" as="style"';
      for (const file of await readdir(outDir, { recursive: true, withFileTypes: true })) {
        if (!file.isFile() || !file.name.endsWith('.html')) continue;
        const path = join(file.parentPath, file.name);
        const html = await readFile(path, 'utf8');
        if (html.includes(before)) await writeFile(path, html.replace(before, after));
      }
    },
  };
}
