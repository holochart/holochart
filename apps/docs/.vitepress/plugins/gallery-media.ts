import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import type { MarkdownOptions } from 'vitepress';
import { galleryMediaPath } from '../gallery-media-path.ts';

interface GalleryMedia {
  readonly version: string;
  readonly markdown: NonNullable<MarkdownOptions['config']>;
  stage(outDir: string): Promise<void>;
}

/**
 * Give the gallery one immutable namespace for the build. Keep the existing public URLs working
 * and avoid shipping a manifest lookup or hundreds of content hashes in the client.
 */
export function galleryMedia(publicDir: string, building: boolean, base: string): GalleryMedia {
  const root = join(publicDir, 'gallery');
  const files = new Map<string, Buffer>();
  if (building) {
    for (const group of ['thumbs', 'posters']) {
      const dir = join(root, group);
      let entries;
      try {
        entries = readdirSync(dir, { withFileTypes: true, recursive: true });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
        throw error;
      }
      for (const file of entries) {
        if (!file.isFile()) continue;
        const filename = join(file.parentPath, file.name);
        const name = '/gallery/' + relative(root, filename).split(sep).join('/');
        if (galleryMediaPath(name, 'test') === name) continue;
        files.set(name, readFileSync(filename));
      }
    }
  }
  const hash = createHash('sha256');
  const paths = [...files.keys()].sort();
  for (const path of paths)
    hash.update(path + '\n').update(createHash('sha256').update(files.get(path)!).digest());
  const version = building ? hash.digest('hex').slice(0, 32) : '';

  const markdown: NonNullable<MarkdownOptions['config']> = (md) => {
    if (!version) return;
    const previous = md.renderer.rules.image;
    if (!previous) return;
    md.renderer.rules.image = (tokens, index, options, env, renderer) => {
      const token = tokens[index];
      const src = token?.attrGet('src');
      if (token && src && files.has(src)) {
        // The file is staged at buildEnd, so it is a runtime URL, not a Vite asset import.
        token.attrs?.splice(token.attrIndex('src'), 1);
        token.attrSet(':src', JSON.stringify(base + galleryMediaPath(src, version).slice(1)));
      }
      return previous(tokens, index, options, env, renderer);
    };
  };

  return {
    version,
    markdown,
    async stage(outDir: string) {
      for (const path of paths) {
        const target = join(outDir, galleryMediaPath(path, version).slice(1));
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, files.get(path)!);
      }
    },
  };
}
