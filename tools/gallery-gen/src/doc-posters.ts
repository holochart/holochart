/** Docs-only posters, separate from the gallery's browsable example manifest. */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { PUBLIC_DIR, REPO_ROOT, thumbnailPath } from './manifest.ts';

const docs = path.join(REPO_ROOT, 'apps/docs');
export const DOC_POSTERS = path.join(docs, '.vitepress/theme/doc-posters.json');
export const DOC_POSTER_DIR = 'gallery/posters';

export interface DocPoster {
  readonly alt: string;
  readonly height: number;
}

const EXAMPLE = /<Example(?=\s)[^>]*?\sid=["']([\w-]+(?:\/[\w-]+)+)["'][^>]*>/g;

/** Literal live examples in docs, ignoring code samples, templates and generated assets. */
export function docExampleIds(root = docs): string[] {
  const ids = new Set<string>();
  function scan(dir: string): void {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || entry.name.startsWith('_')) continue;
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== 'public' && entry.name !== 'node_modules') scan(file);
      } else if (entry.isFile() && entry.name.endsWith('.md')) {
        const content = readFileSync(file, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
        let fence: string | undefined;
        const prose = [];
        for (const line of content.split('\n')) {
          const marker = /^\s{0,3}(`{3,}|~{3,})(.*)$/.exec(line);
          if (!fence && marker) fence = marker[1];
          else if (fence && marker?.[1]?.startsWith(fence) && !marker[2]?.trim()) fence = undefined;
          else if (!fence) prose.push(line);
        }
        for (const match of prose.join('\n').matchAll(EXAMPLE)) if (match[1]) ids.add(match[1]);
      }
    }
  }
  scan(root);
  return [...ids].sort();
}

export function docPosterIds(): string[] {
  return docExampleIds().filter((id) => !existsSync(path.join(PUBLIC_DIR, thumbnailPath(id))));
}

export function checkDocPosters(): string[] {
  const recorded = JSON.parse(readFileSync(DOC_POSTERS, 'utf8')) as Record<string, DocPoster>;
  const supplemental = new Set(docPosterIds());
  const problems = [...supplemental].flatMap((id) => {
    const meta = recorded[id];
    return meta?.alt &&
      meta.height > 0 &&
      existsSync(path.join(PUBLIC_DIR, DOC_POSTER_DIR, id + '.webp'))
      ? []
      : [`${id}: no build-time docs poster. Run pnpm gallery:posters.`];
  });
  for (const id of Object.keys(recorded))
    if (!supplemental.has(id)) problems.push(`${id}: supplemental poster is no longer needed.`);
  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problems = checkDocPosters();
  if (problems.length) {
    console.error(problems.join('\n'));
    process.exitCode = 1;
  } else console.log('Build-time posters cover every literal live example in docs.');
}
