import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { galleryMediaPath } from '../../apps/docs/.vitepress/gallery-media-path.ts';
import { galleryMedia } from '../../apps/docs/.vitepress/plugins/gallery-media.ts';

it('gives gallery paths a production version without changing unrelated URLs', () => {
  expect(galleryMediaPath('gallery/thumbs/line/basic.webp', 'd')).toBe(
    '/assets/gallery.d/thumbs/line/basic.webp',
  );
  expect(galleryMediaPath('/gallery/posters/demos/foo.webp', 'd')).toBe(
    '/assets/gallery.d/posters/demos/foo.webp',
  );
  expect(galleryMediaPath('gallery/thumbs/line/basic.webp', '')).toBe(
    '/gallery/thumbs/line/basic.webp',
  );
  for (const path of [
    '/hero-chart.svg',
    '/gallery/manifest.json',
    '/gallery/thumbs/../private.webp',
    'https://old.example/gallery/thumbs/line/basic.webp',
  ])
    expect(galleryMediaPath(path, 'd')).toBe(path);
});

it('versions Markdown and component images together and stages the bytes used to compute the version', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holochart-docs-gallery-'));
  const image = '/gallery/thumbs/line/basic.webp';
  const poster = '/gallery/posters/demos/summary.webp';
  try {
    await mkdir(join(root, 'gallery/thumbs/line'), { recursive: true });
    await mkdir(join(root, 'gallery/posters/demos'), { recursive: true });
    await writeFile(join(root, image.slice(1)), 'first thumbnail');
    await writeFile(join(root, poster.slice(1)), 'first poster');
    const snapshot = galleryMedia(root, true, '/custom/');
    expect(snapshot.version).toMatch(/^[a-f0-9]{32}$/);
    const docsRequire = createRequire(new URL('../../apps/docs/package.json', import.meta.url));
    const { createMarkdownRenderer } = await import(
      pathToFileURL(docsRequire.resolve('vitepress')).href
    );
    const md = await createMarkdownRenderer(
      root,
      { config: snapshot.markdown, highlight: () => '' },
      '/custom/',
    );
    const markup = md.render(
      '![Chart](' + image + ') ![Placeholder](/gallery/thumbs/missing.webp) ![Regular](/logo.svg)',
    );
    expect(markup).toContain(
      ':src="&quot;/custom' + galleryMediaPath(image, snapshot.version) + '&quot;"',
    );
    expect(markup).toContain('src="/gallery/thumbs/missing.webp"');
    expect(markup).toContain('src="/logo.svg"');

    await writeFile(join(root, image.slice(1)), 'new thumbnail');
    const next = galleryMedia(root, true, '/custom/');
    expect(next.version).not.toBe(snapshot.version);
    expect(galleryMedia(root, true, '/custom/').version).toBe(next.version);
    const out = join(root, 'dist');
    await snapshot.stage(out);
    expect(
      await readFile(join(out, galleryMediaPath(image, snapshot.version).slice(1)), 'utf8'),
    ).toBe('first thumbnail');
    expect(
      await readFile(join(out, galleryMediaPath(poster, snapshot.version).slice(1)), 'utf8'),
    ).toBe('first poster');
    expect(galleryMedia(root, false, '/custom/').version).toBe('');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
