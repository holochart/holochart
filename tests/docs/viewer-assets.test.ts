import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, it } from 'vitest';
import {
  viewerAssets,
  viewerAssetSnapshot,
  viewerAssetSource,
} from '../../apps/docs/.vitepress/plugins/viewer-assets.ts';
import { SHARING_VIEWER_SCRIPTS } from '../../scripts/docs-pages-assets.ts';

it('hashes all renderer dependencies, and stages exactly the version built into the app', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holochart-viewer-assets-'));
  const dist = join(root, 'dist');
  const pub = join(root, 'pub');
  const output = join(root, 'output');
  const font = 'fonts/texgyreheros-regular.otf';
  const put = async (base: string, name: string, bytes: string) => {
    const path = join(base, name);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, bytes);
  };
  try {
    await Promise.all([
      put(pub, 'viewer-assets/frame.js', 'frame'),
      put(pub, 'viewer-assets/plotly-frame.js', 'plotly frame'),
      put(root, 'plotly.js', 'plotly'),
      ...[
        ...SHARING_VIEWER_SCRIPTS.filter((file) => file.startsWith('holochart')),
        'holochart-3d.iife.min.js',
        'holochart-geo.iife.min.js',
        'holochart-stats.iife.min.js',
        'holochart-sci.iife.min.js',
        'holochart-carpet.iife.min.js',
        'holochart-contourcarpet.iife.min.js',
        'holochart-smith.iife.min.js',
        'holochart-hier.iife.min.js',
        'holochart-finance.iife.min.js',
        'holochart-geo-base-50m.json',
        'holochart-geo-extras-50m.json',
        font,
      ].map((file) => put(dist, file, file)),
    ]);
    const sourceOf = viewerAssetSource(dist, pub, () => join(root, 'plotly.js'));
    const plugin = viewerAssets(dist, pub, '/holochart/', sourceOf);
    const first = await viewerAssetSnapshot(dist, sourceOf);
    const configured = await plugin.plugin.config({}, { command: 'build' });
    expect(configured.define.__HOLOCHART_VIEWER_ASSET_DIR__).toBe(
      JSON.stringify('/' + first.directory),
    );

    // A rebuild finds new bytes; an in-flight build still stages the old bytes at the old URL.
    await put(dist, font, 'updated metrics');
    const next = await viewerAssetSnapshot(dist, sourceOf);
    expect(next.version).not.toBe(first.version);
    expect(next.version).toBe((await viewerAssetSnapshot(dist, sourceOf)).version);

    await plugin.stage(output);
    expect(JSON.parse(await readFile(join(output, 'viewer-assets/version.json'), 'utf8'))).toEqual({
      version: first.version,
    });
    expect(await readFile(join(output, first.directory, font), 'utf8')).toBe(font);
    expect(await readFile(join(output, first.directory, 'frame.js'), 'utf8')).toBe('frame');
    expect(await readFile(join(output, first.directory, 'plotly-strict.min.js'), 'utf8')).toBe(
      'plotly',
    );
    expect((await plugin.plugin.config({}, { command: 'serve' })).define).toEqual({
      __HOLOCHART_VIEWER_ASSET_DIR__: '"/viewer-assets/"',
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
