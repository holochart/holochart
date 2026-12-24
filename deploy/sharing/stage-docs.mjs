/** Build and preview only the sharing pages in production mode for the two-origin smoke test. */
import { spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { VERSIONED_VIEWER_ASSETS } from '../../scripts/viewer-asset-path.ts';

const repo = fileURLToPath(new URL('../..', import.meta.url));
const doc = join(repo, 'apps/docs');
const fixture = await mkdtemp(join(tmpdir(), 'holochart-sharing-pages-'));
const port = String(Number(process.env.SHARE_STAGE_DOCS_PORT || 5197));
const vitepress = join(doc, 'node_modules/.bin/vitepress');
const show = (s) => JSON.stringify(s);
const Q = join(fixture, '.vitepress');
const { values } = parseArgs({ options: { 'pages-output': { type: 'string' } } });

function command(action, args = []) {
  return spawn(vitepress, [action, fixture, ...args], { cwd: repo, stdio: 'inherit' });
}

try {
  for (const dir of [
    'v',
    'playground',
    'gallery',
    'guides',
    'open',
    '.vitepress/theme',
    'public/viewer-assets',
  ])
    await mkdir(join(fixture, dir), { recursive: true });
  await symlink(join(doc, 'node_modules'), join(fixture, 'node_modules'));
  for (const page of ['v/index.md', 'playground/index.md', 'guides/sharing-stats.md'])
    await cp(join(doc, page), join(fixture, page));
  for (const asset of ['frame.js', 'plotly-frame.js'])
    await cp(
      join(doc, 'public/viewer-assets', asset),
      join(fixture, 'public/viewer-assets', asset),
    );
  await cp(join(doc, 'public/logo.svg'), join(fixture, 'public/logo.svg'));
  for (const part of ['components', 'viewer.ts', 'playground-transfer.ts'])
    await symlink(join(doc, '.vitepress/theme', part), join(Q, 'theme', part));
  await writeFile(join(Q, 'theme/index.ts'), "export { default } from 'vitepress/theme';\n");
  await writeFile(join(fixture, 'index.md'), '# Sharing stage only\n');
  await writeFile(
    join(fixture, 'gallery/index.md'),
    '# Gallery not included in this staging fixture\n',
  );
  await writeFile(
    join(fixture, 'open/index.md'),
    '# Data browser not included in this staging fixture\n',
  );
  await writeFile(
    join(Q, 'config.mts'),
    `
import { viewerAssets } from ${show(join(doc, '.vitepress/plugins/viewer-assets.ts'))};
import { siteChrome } from ${show(join(doc, '.vitepress/plugins/site-chrome.ts'))};
const base = '/holochart/';
const chrome = siteChrome(${show(join(fixture, 'public'))}, base);
const viewer = viewerAssets(${show(join(repo, 'packages/holochart/dist'))}, ${show(join(fixture, 'public'))}, base);
export default {
  base,
  title: 'Holochart sharing stage',
  cleanUrls: true,
  themeConfig: { logo: chrome.logo },
  vite: {
    plugins: [viewer.plugin, chrome.plugin],
    resolve: { conditions: ['source'] },
    ssr: { resolve: { conditions: ['source'], externalConditions: ['source'] } },
  },
  async buildEnd(config) { await viewer.stage(config.outDir); await chrome.stage(config.outDir); },
};`,
  );
  const built = await new Promise((resolve, reject) => {
    const build = command('build');
    build.once('error', reject);
    build.once('exit', resolve);
  });
  if (built !== 0) throw new Error(`The sharing staging build exited with ${built}.`);
  if (values['pages-output']) {
    const output = resolve(values['pages-output']);
    await mkdir(output);
    await cp(join(Q, 'dist'), join(output, 'holochart'), { recursive: true });
    await writeFile(
      join(output, '_headers'),
      [
        '/*',
        '  X-Robots-Tag: noindex',
        '  X-Content-Type-Options: nosniff',
        '/holochart/viewer-assets/*',
        '  Access-Control-Allow-Origin: *',
        `/holochart/${VERSIONED_VIEWER_ASSETS}/*`,
        '  Cache-Control: public, max-age=31536000, immutable',
        '',
      ].join('\n'),
    );
    await writeFile(join(output, '_redirects'), '/ /holochart/ 302\n');
    console.log(`Static sharing preview staged in ${output}.`);
  } else {
    const preview = command('preview', ['--host', '127.0.0.1', '--port', port]);
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => preview.kill(signal));
    const exit = await new Promise((resolve, reject) => {
      preview.once('error', reject);
      preview.once('exit', (code, signal) => resolve({ code, signal }));
    });
    if (exit.code !== 0 && exit.signal !== 'SIGINT' && exit.signal !== 'SIGTERM')
      throw new Error(`The sharing preview exited with ${exit.code ?? exit.signal}.`);
  }
} finally {
  await rm(fixture, { recursive: true, force: true });
}
