import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { siteChrome } from '../../apps/docs/.vitepress/plugins/site-chrome.ts';

it('versions the rendered icon CSS and the navigation logo under a custom base', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holochart-site-chrome-'));
  try {
    const logo = '<svg xmlns="http://www.w3.org/2000/svg"/>';
    const icons = '.vpi-social-github{--icon:url(icon)}';
    await writeFile(join(root, 'logo.svg'), logo);
    await writeFile(join(root, 'vp-icons.css'), icons);
    const page = join(root, 'guide/index.html');
    await mkdir(join(root, 'guide'));
    await writeFile(page, '<link rel="preload stylesheet" href="/custom/vp-icons.css" as="style">');
    const chrome = siteChrome(root, '/custom/');
    await chrome.stage(root);
    expect(chrome.logo).toMatch(/^\/assets\/logo\.[a-f0-9]{32}\.svg$/);
    expect(await readFile(join(root, chrome.logo.slice(1)), 'utf8')).toBe(logo);
    const output = await readFile(page, 'utf8');
    const css = /href="\/custom\/(assets\/vp-icons\.[a-f0-9]{32}\.css)" as="style"/.exec(
      output,
    )?.[1];
    expect(css).toBeDefined();
    expect(await readFile(join(root, css!), 'utf8')).toBe(icons);
    expect(await readFile(join(root, 'vp-icons.css'), 'utf8')).toBe(icons);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
